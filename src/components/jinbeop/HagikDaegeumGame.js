import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { play, playLoop, stopLoop } from '../../utils/sound';
import { colors } from '../../theme';
import { useHoldKey } from '../../utils/useTapKey';
import { useRaf } from '../minigames/common';
import { t as i18nT } from '../../i18n';
import { spreadAt, breathOut, waveParams, judgeRelease, ZONE, NEED, BREATH_MS } from '../../utils/hagik';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-30 「학익진」 — 한산도대첩 그대로(한국민족문화대백과·조선왕조실록 사전):
// 좁은 견내량의 적선을 한산도 앞 넓은 바다로 끌어낸 뒤, 함대를 돌려 학의 날개처럼 펼쳐 에워쌌다.
// 게임: 대금 숨을 길게 불듯 꾹 누르고 있으면 날개가 벌어지고, 적선이 넓은 바다(점선 구역)에 들어왔을 때 떼면 날개를 접어 에워싼다.
// 너무 일찍 떼면 적이 아직 좁은 물길, 늦으면 지나쳐 버림, 날개가 덜 벌어졌으면 못 감쌈, 숨이 너무 길면 끊김.
// 판마다 적선이 빨라지고 많아진다. 실수 세 번이면 끝, 에워싼 적선 수가 내 기록. 소리는 장구가 아니라 대금.

const CHANCES = 3;
const PASS = 8;
const STARS = [8, 20, 36];
const BEST_KEY = 'jinbeop.hagik';
const W = 330;
const H = 270;
const TOP = 34;
const BOTTOM = 228;
const yToPx = (y) => TOP + y * (BOTTOM - TOP);

export default function HagikDaegeumGame({ onSuccess, onFail }) {
  const [view, setView] = useState({ enemyY: 0, spread: 0, breath: 0 });
  const [phase, setPhase] = useState('ready'); // ready | sailing | over
  const [caught, setCaught] = useState(0);
  const [miss, setMiss] = useState(0);
  const [wave, setWave] = useState(0);
  const [msg, setMsg] = useState('');
  const [flash, setFlash] = useState(null); // 'ok' | 'miss'
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const g = useRef({ phase: 'ready', wave: 0, t0: 0, holdAt: 0, holding: false, caught: 0, miss: 0 });
  const timers = useRef([]);
  const startedAt = useRef(0);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const setP = (p) => {
    g.current.phase = p;
    setPhase(p);
  };

  const end = () => {
    clear();
    stopLoop('daegeumCalm');
    setP('over');
    const n = g.current.caught;
    const stars = starsFor(n, STARS);
    const nb = nextBest(best, n);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ n, stars, isNew: nb.isNew });
    if (n >= PASS) {
      play('jing');
      const ms = Date.now() - startedAt.current;
      later(() => onSuccess && onSuccess(ms), 1800);
    } else {
      play('geomungo');
      onFail && onFail(i18nT('적선이 넓은 바다에 들어왔을 때 숨을 놓아 날개를 접어요.'));
    }
  };

  const startWave = () => {
    g.current.t0 = Date.now();
    g.current.holding = false;
    g.current.holdAt = 0;
    setView({ enemyY: 0, spread: 0, breath: 0 });
    setFlash(null);
    setP('sailing');
  };

  const finishWave = (ok, text) => {
    stopLoop('daegeumCalm');
    g.current.holding = false;
    setP('wait');
    if (ok) {
      const { ships } = waveParams(g.current.wave);
      g.current.caught += ships;
      setCaught(g.current.caught);
      setFlash('ok');
      setMsg(i18nT('학익진 완성! 적선 {p0}척을 에워쌌어요', { p0: ships }));
      play('shine');
    } else {
      g.current.miss += 1;
      setMiss(g.current.miss);
      setFlash('miss');
      setMsg(text);
      play('fail');
      if (g.current.miss >= CHANCES) {
        later(end, 700);
        return;
      }
    }
    g.current.wave += 1;
    setWave(g.current.wave);
    later(startWave, 900);
  };

  useRaf(() => {
    if (g.current.phase !== 'sailing') return;
    const now = Date.now();
    const { travelMs } = waveParams(g.current.wave);
    const enemyY = Math.min(1.05, (now - g.current.t0) / travelMs);
    const holdMs = g.current.holding ? now - g.current.holdAt : 0;
    setView({ enemyY, spread: spreadAt(holdMs), breath: holdMs / BREATH_MS });
    if (g.current.holding && breathOut(holdMs)) {
      finishWave(false, i18nT('숨이 끊겼어요! 너무 오래 불었어요'));
      return;
    }
    if (enemyY > 1) finishWave(false, i18nT('적선이 지나쳐 버렸어요!'));
  }, phase === 'sailing');

  const down = useCallback(() => {
    if (g.current.phase !== 'sailing' || g.current.holding) return;
    g.current.holding = true;
    g.current.holdAt = Date.now();
    playLoop('daegeumCalm', 0.5);
  }, []);

  const up = useCallback(() => {
    if (g.current.phase !== 'sailing' || !g.current.holding) return;
    const now = Date.now();
    const { travelMs } = waveParams(g.current.wave);
    const enemyY = (now - g.current.t0) / travelMs;
    const j = judgeRelease(enemyY, spreadAt(now - g.current.holdAt));
    if (j === 'ok') finishWave(true);
    else
      finishWave(
        false,
        j === 'early' ? i18nT('너무 일찍 접었어요. 적이 아직 좁은 물길에 있어요') : j === 'late' ? i18nT('적선이 지나쳐 버렸어요!') : i18nT('날개가 덜 벌어졌어요. 숨을 더 길게!')
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useHoldKey(down, up, phase === 'sailing');

  const start = () => {
    clear();
    stopLoop('daegeumCalm');
    g.current = { phase: 'wait', wave: 0, t0: 0, holdAt: 0, holding: false, caught: 0, miss: 0 };
    setCaught(0);
    setMiss(0);
    setWave(0);
    setMsg('');
    setResult(null);
    startedAt.current = Date.now();
    setP('wait');
    play('daegeum');
    later(startWave, 1000);
  };

  useEffect(() => {
    start();
    return () => {
      clear();
      stopLoop('daegeumCalm');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 그림: 가운데 아래 대장선에서 좌우로 날개(배 4척씩). 벌어질수록 날개 각도가 넓어진다.
  const ang = ((14 + view.spread * 58) * Math.PI) / 180;
  const ships = [];
  [-1, 1].forEach((side) => {
    for (let k = 1; k <= 4; k += 1) {
      const d = k * 34;
      ships.push({ key: `${side}${k}`, x: W / 2 + side * Math.sin(ang) * d, y: BOTTOM + 4 - Math.cos(ang) * d });
    }
  });
  const nEnemy = waveParams(wave).ships;
  const ey = yToPx(Math.min(1, view.enemyY));
  const inZone = view.enemyY >= ZONE[0] && view.enemyY <= ZONE[1];

  return (
    <View style={styles.wrap}>
      <View style={{ alignItems: 'center' }}>
        <Text style={styles.big} testID="hagik-count">{i18nT('{p0}척', { p0: caught })}</Text>
        <Text style={styles.small}>
          {i18nT('기회')} {'♥'.repeat(Math.max(0, CHANCES - miss))}{'♡'.repeat(Math.min(CHANCES, miss))} · {i18nT('내 최고 {p0}척', { p0: best })}
        </Text>
      </View>

      <View style={[styles.sea, flash === 'ok' && { borderColor: colors.hwang }, flash === 'miss' && { borderColor: colors.accentDeep }]} testID="hagik-sea">
        <Text style={[styles.place, { top: 6 }]}>{i18nT('견내량 (좁은 물길)')}</Text>
        <Text style={[styles.place, { bottom: 6 }]}>{i18nT('한산도 앞바다')}</Text>
        {/* 포위 구역(넓은 바다) */}
        <View style={[styles.zone, { top: yToPx(ZONE[0]), height: yToPx(ZONE[1]) - yToPx(ZONE[0]) }, inZone && phase === 'sailing' && styles.zoneOn]} />
        {/* 적선 */}
        {Array.from({ length: nEnemy }, (_, i) => (
          <View key={i} style={[styles.enemy, { left: W / 2 - 13 + (i - (nEnemy - 1) / 2) * 22, top: ey - 9 - (i % 2) * 8 }]} />
        ))}
        {/* 조선 수군: 대장선과 양 날개 */}
        <View style={[styles.flag, { left: W / 2 - 11, top: BOTTOM - 4 }]} />
        {ships.map((s) => (
          <View key={s.key} style={[styles.ship, { left: s.x - 9, top: s.y - 6 }, view.spread >= NEED && styles.shipReady]} />
        ))}
      </View>

      {/* 숨 막대 */}
      <View style={styles.breathBar}>
        <View style={[styles.breathFill, { width: `${Math.min(100, view.breath * 100)}%` }, view.breath > 0.8 && { backgroundColor: colors.accentDeep }]} />
      </View>

      {phase !== 'over' ? (
        <Pressable onPressIn={down} onPressOut={up} style={({ pressed }) => [styles.btn, pressed && styles.btnOn]} accessibilityRole="button" testID="hagik-hold">
          <Text style={styles.btnTxt}>{i18nT('대금 숨 — 꾹 누르기')}</Text>
          <Text style={styles.btnSub}>{i18nT('누르면 날개가 벌어지고, 떼면 접어요 (스페이스바)')}</Text>
        </Pressable>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="hagik-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('적선 {p0}척을 에워쌌어요', { p0: result.n })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <SealButton label={i18nT('한 판 더')} onPress={start} sound="drum" style={{ marginTop: 8, minWidth: 200 }} />
        </View>
      ) : null}
      <Text style={styles.msg}>{phase !== 'over' ? msg || i18nT('적선이 점선 구역에 들어오면 숨을 놓아요') : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', gap: 10, paddingTop: 4 },
  big: { fontSize: 30, fontWeight: '800', color: colors.ink },
  small: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  sea: { width: W, height: H, borderRadius: 22, backgroundColor: '#e6f1f6', borderWidth: 3, borderColor: 'transparent', overflow: 'hidden', position: 'relative' },
  place: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 11.5, fontWeight: '700', color: '#5d7f8f' },
  zone: { position: 'absolute', left: 14, right: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: '#8fb6c6', borderRadius: 14 },
  zoneOn: { backgroundColor: 'rgba(255,214,102,0.28)', borderColor: colors.hwang },
  enemy: { position: 'absolute', width: 26, height: 14, borderRadius: 7, backgroundColor: '#d9534f', borderWidth: 2, borderColor: '#fff' },
  flag: { position: 'absolute', width: 22, height: 16, borderRadius: 6, backgroundColor: colors.accent, borderWidth: 2, borderColor: '#fff' },
  ship: { position: 'absolute', width: 18, height: 12, borderRadius: 6, backgroundColor: '#3f6f86', borderWidth: 2, borderColor: '#fff' },
  shipReady: { backgroundColor: '#2f9a6a' },
  breathBar: { width: W, height: 10, borderRadius: 5, backgroundColor: colors.paper, overflow: 'hidden' },
  breathFill: { height: '100%', backgroundColor: colors.hwang },
  btn: { width: 260, paddingVertical: 16, borderRadius: 26, backgroundColor: '#3f6f86', alignItems: 'center' },
  btnOn: { backgroundColor: '#2f9a6a', transform: [{ scale: 0.97 }] },
  btnTxt: { color: '#fff', fontSize: 21, fontWeight: '800' },
  btnSub: { color: '#fff', fontSize: 12, marginTop: 2 },
  result: { alignItems: 'center', gap: 2 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  msg: { fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20 },
});
