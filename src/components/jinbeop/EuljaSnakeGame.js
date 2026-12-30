import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { useTime } from '../../ui/Mission';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import { useRaf } from '../minigames/common';
import { useArrowHold } from '../../utils/useTapKey';
import { steer, placeOnPath, hitWall, hitSelf, touches, spawnPick, cutAt, speedFor, MAX_TURN, TOOLS, R_BODY } from '../../utils/euljaSnake';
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
      setMsg(i18nT('{p0}이(가) 줄에 붙었어요!', { p0: i18nT(st.pickTool) }));
      st.toolNo += 1;
      st.pickTool = TOOLS[st.toolNo % TOOLS.length];
      st.pick = spawnPick(Math.random, st.head, placeOnPath(st.hist, st.len));
    }
    setView({ head: st.head, ang: st.ang, body: placeOnPath(st.hist, st.len), pick: st.pick, pickTool: st.pickTool, safe: now < st.safeUntil, tools: st.tools });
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
          style={[styles.field, { width: size, height: size }]}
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
              <View style={[styles.pick, px(view.pick), { width: d + 8, height: d + 8, marginLeft: -(d + 8) / 2, marginTop: -(d + 8) / 2, borderColor: TOOL_COLOR[view.pickTool] }]}>
                <Text style={[styles.pickTxt, { color: TOOL_COLOR[view.pickTool] }]}>{i18nT(view.pickTool)}</Text>
              </View>
            ) : null}
            {view.body.map((p, i) => (
              <View key={i} style={[styles.dot, px(p), { width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, backgroundColor: TOOL_COLOR[(view.tools || [])[i]] || colors.accent }]}>
                <Text style={styles.dotTxt}>{i18nT((view.tools || [])[i] || '').slice(0, 1)}</Text>
              </View>
            ))}
            <View style={[styles.head, px(view.head), { width: d + 6, height: d + 6, marginLeft: -(d + 6) / 2, marginTop: -(d + 6) / 2, opacity: view.safe ? 0.5 : 1 }]}>
              <Text style={styles.headTxt}>{i18nT('쇠')}</Text>
            </View>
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
  wrap: { alignItems: 'center', width: '100%', paddingTop: 4, gap: 8 },
  topRow: { alignItems: 'center', gap: 2 },
  big: { fontSize: 30, fontWeight: '800', color: colors.ink },
  small: { fontSize: 12.5, color: colors.muted, fontWeight: '700', textAlign: 'center' },
  field: { maxWidth: 340, alignSelf: 'center', borderRadius: 26, backgroundColor: '#efe4cf', borderWidth: 3, borderColor: '#d9c7a4', overflow: 'hidden' },
  pick: { position: 'absolute', borderRadius: 999, borderWidth: 2.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.7)' },
  pickTxt: { fontSize: 11, fontWeight: '800' },
  dot: { position: 'absolute', borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#fff' },
  dotTxt: { fontSize: 10, color: '#fff', fontWeight: '800' },
  head: { position: 'absolute', borderRadius: 999, backgroundColor: '#d64545', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: '#fff' },
  headTxt: { fontSize: 12, color: '#fff', fontWeight: '800' },
  hidden: { display: 'none' },
  result: { alignItems: 'center', gap: 2 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  msg: { fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20, paddingHorizontal: 8 },
});
