import React, { memo, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated, Image } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { useTime } from '../../ui/Mission';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT, L, getLang } from '../../i18n';
import { iGa } from '../../utils/josa';
import { useRaf } from '../minigames/common';
import { useArrowHold } from '../../utils/useTapKey';
import { steer, placeOnPath, hitWall, hitSelf, touches, spawnPick, cutAt, speedFor, MAX_TURN, TOOLS, R_BODY, GAP, WALL } from '../../utils/euljaSnake';
import { lineSides, RIGHT } from '../../utils/faceSide';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-30 을자진 새 놀이 「상쇠 따라 줄 잇기」 — 장주영 확인: 을자진은 상쇠가 맨 앞에서 줄을 이끌고 치배들이 뒤를 따라 구불구불 돈다.
// 풍물은 상쇠의 신호와 연주자들의 호흡에 따라 흐름이 달라진다(풍물 개요). 진풀이는 공연 중 여러 대형을 보여 주는 군무.
// 놀이: 내가 상쇠가 되어 마당을 돌며 치배(징·장구·북·소고)에 닿으면 줄 뒤에 붙는다. 줄이 길어질수록 내 줄·마당 끝을 피해 구불구불 돌아야 한다.
// 재미 장치(자료 근거): 몇 초 만에 알 수 있게 · 손가락 하나로 방향만 · 사람이 붙는 「착」 · 줄 길이가 곧 난이도 · 부딪혀도 끊긴 자리부터 바로 이어서 · 별과 내 최고 기록.

const CHANCES = 3;
const PASS = 6;
const STARS = [6, 12, 20];
const PLAY_SEC = 80; // 「시간 제한」을 고른 경우만
const SAFE_MS = 1200; // 부딪힌 뒤 잠깐 무적
const IDLE_TURN = 0.95; // 손을 뗐을 때 도는 빠르기(초당 라디안) — 반지름 약 0.25의 큰 원
const BEST_KEY = 'jinbeop.euljaSnake';
const TOOL_COLOR = { 징: '#c9a227', 장구: '#c2563a', 북: '#5b7fb0', 소고: '#6b9a58' };
// 2026-12-31: 동그라미 대신 그림. 크기는 이 숫자 하나로 바꾼다 — 그림만 커지고 부딪힘 판정(euljaSnake.js)은 그대로
const SPRITE_PX = 44;
const WRAP_GAP = 8;
const LIFT = 0.6; // 그림을 중심에서 위로 올리는 비율 — 발(그림 맨 아래)이 판정 중심 근처에 온다
const SPRITE = {
  상쇠: require('../../../assets/sprites/pung_sangsoe.png'),
  징: require('../../../assets/sprites/pung_jing.png'),
  장구: require('../../../assets/sprites/pung_janggu.png'),
  북: require('../../../assets/sprites/pung_buk.png'),
  소고: require('../../../assets/sprites/pung_sogo.png'),
};

const TOOL_ID = { 징: 'jing', 장구: 'janggu', 북: 'buk', 소고: 'sogo' };
// 지금 언어의 이름. 악기는 언어팩의 tool에서 찾는다(「북」이 방위 북쪽으로 번역되지 않게)
const nameOf = (who) => (TOOL_ID[who] ? L('tool', TOOL_ID[who], who) : i18nT(who));

// 풍물패 한 사람. 원본은 오른쪽으로 가는 모습 — 돌리지 않고, 왼쪽으로 갈 때만 좌우로 뒤집는다
const Person = memo(({ who, side = RIGHT }) => (
  <Image source={SPRITE[who]} style={[styles.sprite, { transform: [{ scaleX: side }] }]} resizeMode="contain" accessibilityRole="image" accessibilityLabel={nameOf(who)} />
));

export default function EuljaSnakeGame({ onSuccess, onFail }) {
  const { timed } = useTime();
  const [size, setSize] = useState(300);
  const [view, setView] = useState({ head: { x: 0.5, y: 0.7 }, ang: -Math.PI / 2, body: [], pick: null, pickTool: TOOLS[0] });
  const [len, setLen] = useState(0);
  const [bestRun, setBestRun] = useState(0);
  const [miss, setMiss] = useState(0);
  const [left, setLeft] = useState(PLAY_SEC);
  const [phase, setPhase] = useState('ready'); // ready | playing | over
  const [msg, setMsg] = useState('');
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const s = useRef(null);
  const pop = useRef(new Animated.Value(1)).current;
  const startedAt = useRef(0);
  const endTimer = useRef(null);

  const fresh = () => ({
    head: { x: 0.5, y: 0.75 },
    ang: -Math.PI / 2,
    target: null,
    hist: [{ x: 0.5, y: 0.75 }],
    tools: [],
    len: 0,
    bestRun: 0,
    miss: 0,
    safeUntil: 0,
    pick: null,
    pickTool: TOOLS[0],
    toolNo: 0,
    elapsed: 0,
    keyTurn: 0,
    sides: undefined, // 그림의 좌우(직전 방향을 기억해 깜빡이지 않게)
  });

  const start = () => {
    if (endTimer.current) clearTimeout(endTimer.current);
    const st = fresh();
    st.pick = spawnPick(Math.random, st.head, []);
    s.current = st;
    setLen(0);
    setBestRun(0);
    setMiss(0);
    setLeft(PLAY_SEC);
    setResult(null);
    setMsg(i18nT('손가락으로 가고 싶은 쪽을 누르면 상쇠가 그쪽으로 돌아요'));
    startedAt.current = Date.now();
    setPhase('playing');
  };

  useEffect(() => {
    start();
    return () => endTimer.current && clearTimeout(endTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const end = (why) => {
    setPhase('over');
    const run = s.current.bestRun;
    const stars = starsFor(run, STARS);
    const nb = nextBest(best, run);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ run, stars, isNew: nb.isNew, why });
    if (run >= PASS) {
      play('shine');
      const ms = Date.now() - startedAt.current;
      endTimer.current = setTimeout(() => onSuccess && onSuccess(ms), 1800);
    } else {
      play('fail');
      onFail && onFail(i18nT('크게 돌수록 줄이 덜 엉켜요. 마당 가장자리를 따라 넓게 돌아 봐요!'));
    }
  };

  const crash = (st, hitIndex, now) => {
    st.miss += 1;
    setMiss(st.miss);
    st.len = cutAt(st.len, hitIndex);
    st.tools = st.tools.slice(0, st.len);
    setLen(st.len);
    st.safeUntil = now + SAFE_MS;
    play('fail');
    setMsg(hitIndex < 0 ? i18nT('마당 끝에 닿았어요 — 안쪽으로 돌려요') : i18nT('줄이 엉켰어요 — 부딪힌 자리부터 끊겼어요'));
    // 벽이면 마당 가운데 쪽으로 돌려 세운다
    if (hitIndex < 0) {
      st.head = { x: Math.min(0.9, Math.max(0.1, st.head.x)), y: Math.min(0.9, Math.max(0.1, st.head.y)) };
      st.ang = Math.atan2(0.5 - st.head.y, 0.5 - st.head.x);
      st.target = null;
    }
    if (st.miss >= CHANCES) end('crash');
  };

  useRaf((dt) => {
    const st = s.current;
    if (!st || phase !== 'playing') return;
    const now = Date.now();
    st.elapsed += dt;
    if (timed) {
      const l = Math.max(0, Math.ceil(PLAY_SEC - st.elapsed));
      if (l !== left) setLeft(l);
      if (l <= 0) {
        end('time');
        return;
      }
    }
    // 방향 — 손가락이 누른 곳 쪽으로, 또는 화살표
    if (st.target) st.ang = steer(st.ang, Math.atan2(st.target.y - st.head.y, st.target.x - st.head.x), MAX_TURN * dt);
    if (st.keyTurn) st.ang += st.keyTurn * MAX_TURN * dt;
    // 손을 떼고 있으면 상쇠가 마당을 크게 한 바퀴 돌듯 천천히 돈다 — 처음 하는 사람이 바로 벽에 부딪히지 않게
    if (!st.target && !st.keyTurn) st.ang += IDLE_TURN * dt;
    st.keyTurn = 0;
    const v = speedFor(st.len);
    st.head = { x: st.head.x + Math.cos(st.ang) * v * dt, y: st.head.y + Math.sin(st.ang) * v * dt };
    st.hist.unshift(st.head);
    if (st.hist.length > 900) st.hist.length = 900;
    const body = placeOnPath(st.hist, st.len);
    if (now > st.safeUntil) {
      if (hitWall(st.head)) crash(st, -1, now);
      else {
        const h = hitSelf(st.head, body);
        if (h >= 0) crash(st, h, now);
      }
    } else if (hitWall(st.head)) {
      st.head = { x: Math.min(0.97, Math.max(0.03, st.head.x)), y: Math.min(0.97, Math.max(0.03, st.head.y)) };
      st.ang = Math.atan2(0.5 - st.head.y, 0.5 - st.head.x);
    }
    if (touches(st.head, st.pick)) {
      st.tools.push(st.pickTool);
      st.len += 1;
      st.bestRun = Math.max(st.bestRun, st.len);
      setLen(st.len);
      setBestRun(st.bestRun);
      play('tap');
      pop.setValue(1.5);
      Animated.spring(pop, { toValue: 1, useNativeDriver: false, speed: 24, bounciness: 12 }).start();
      const name = nameOf(st.pickTool);
      setMsg(i18nT('{p0} 줄에 붙었어요!', { p0: getLang() === 'ko' ? iGa(name) : name }));
      st.toolNo += 1;
      st.pickTool = TOOLS[st.toolNo % TOOLS.length];
      st.pick = spawnPick(Math.random, st.head, placeOnPath(st.hist, st.len));
    }
    const line = placeOnPath(st.hist, st.len);
    st.sides = lineSides(st.head, st.ang, line, GAP, st.sides);
    setView({ head: st.head, ang: st.ang, body: line, sides: st.sides, pick: st.pick, pickTool: st.pickTool, safe: now < st.safeUntil, tools: st.tools });
  }, phase === 'playing');

  useArrowHold(
    () => s.current && (s.current.keyTurn = -1, (s.current.target = null)),
    () => s.current && (s.current.keyTurn = 1, (s.current.target = null)),
    phase === 'playing',
  );

  const point = (e) => {
    const st = s.current;
    if (!st || phase !== 'playing') return;
    const { locationX, locationY } = e.nativeEvent;
    st.target = { x: locationX / size, y: locationY / size };
  };
  const release = () => {
    if (s.current) s.current.target = null;
  };

  const px = (p) => ({ left: p.x * size, top: p.y * size });
  const d = R_BODY * 2 * size + 6;
  const sides = view.sides || { head: RIGHT, body: [] };
  // 마당 맨 위에 서면 그림이 마당 밖으로 솟는다 — 자르지 않는 대신 위 글자를 가리지 않게 그만큼 비워 둔다
  const headroom = Math.max(0, Math.ceil(SPRITE_PX * (0.5 + LIFT) - WALL * size - WRAP_GAP));

  return (
    <View style={styles.wrap} onLayout={(e) => setSize(Math.max(240, Math.min(340, Math.floor(e.nativeEvent.layout.width) - 8)))}>
      <View style={styles.topRow}>
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <Text style={styles.big} testID="es-len">{i18nT('줄 {p0}명', { p0: len })}</Text>
        </Animated.View>
        <Text style={styles.small}>
          {i18nT('기회')} {'♥'.repeat(Math.max(0, CHANCES - miss))}{'♡'.repeat(Math.min(CHANCES, miss))} · {i18nT('이번 최고 {p0}명', { p0: bestRun })} · {i18nT('내 최고 {p0}명', { p0: best })}
          {timed && phase === 'playing' ? ` · ${left}${i18nT('초')}` : ''}
        </Text>
      </View>

      {phase !== 'over' ? (
        <View
          style={[styles.field, { width: size, height: size, marginTop: headroom }]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={point}
          onResponderMove={point}
          onResponderTerminationRequest={() => false}
          onResponderRelease={release}
          onResponderTerminate={release}
          testID="es-field"
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {view.pick ? (
              <>
                <View style={[styles.pick, px(view.pick), { width: d + 8, height: d + 8, marginLeft: -(d + 8) / 2, marginTop: -(d + 8) / 2, borderColor: TOOL_COLOR[view.pickTool] }]} />
                <View style={[styles.spot, px(view.pick)]}><Person who={view.pickTool} /></View>
              </>
            ) : null}
            {/* 겹칠 때 앞사람이 위에 오게 — 줄 맨 뒤부터 그리고 상쇠를 맨 나중에 */}
            {view.body.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => (
              <View key={i} style={[styles.spot, px(p)]}><Person who={(view.tools || [])[i] || TOOLS[0]} side={sides.body[i]} /></View>
            ))}
            <View style={[styles.spot, px(view.head), { opacity: view.safe ? 0.5 : 1 }]}><Person who="상쇠" side={sides.head} /></View>
          </View>
          <Text style={styles.hidden} testID="es-state">{JSON.stringify({ h: view.head, p: view.pick, a: view.ang })}</Text>
        </View>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="es-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('가장 길게 {p0}명을 이었어요', { p0: result.run })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <SealButton label={i18nT('한 판 더')} onPress={start} sound="drum" style={{ marginTop: 8, minWidth: 200 }} />
        </View>
      ) : null}

      <Text style={styles.msg} testID="es-msg">{phase === 'over' ? '' : msg}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', paddingTop: 4, gap: WRAP_GAP },
  topRow: { alignItems: 'center', gap: 2 },
  big: { fontSize: 30, fontWeight: '800', color: colors.ink },
  small: { fontSize: 12.5, color: colors.muted, fontWeight: '700', textAlign: 'center' },
  field: { maxWidth: 340, alignSelf: 'center', borderRadius: 26, backgroundColor: '#efe4cf', borderWidth: 3, borderColor: '#d9c7a4' },
  pick: { position: 'absolute', borderRadius: 999, borderWidth: 2.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.7)' },
  spot: { position: 'absolute', width: 0, height: 0 },
  sprite: { position: 'absolute', width: SPRITE_PX, height: SPRITE_PX, left: -SPRITE_PX / 2, top: -SPRITE_PX * (0.5 + LIFT) },
  hidden: { display: 'none' },
  result: { alignItems: 'center', gap: 2 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  msg: { fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20, paddingHorizontal: 8 },
});
