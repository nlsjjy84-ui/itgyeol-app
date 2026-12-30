import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, Easing } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { useTime } from '../../ui/Mission';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import { OHANG } from '../../data/formations';
import { JIN, JIN_KEYS, WHY, counterOf, judgePick, nextEnemy, limitMs } from '../../utils/ohaengjin';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-30 「오행진」 — 조선 오위진법의 다섯 진(직진·예진·방진·원진·곡진)은 오행에서 모양을 따왔고,
// 진을 바꿀 때는 상극(수>화>금>목>토>수)을 따랐다(조선왕조실록 주석·국가유산진흥원). 『진설문답』: 예진으로 오면 곡진 — 물로 불을 이긴다.
// 놀이: 적이 어떤 진으로 오는지 보고, 그 진을 이기는 내 진을 고른다. 박자·노래·악기 없이 보고 고르는 순발력 놀이.
// 재미 장치(자료 근거): 몇 초 만에 알 수 있게(처음엔 「불을 이기는 건?」 힌트) · 한 번 누르기 · 점점 빨라짐 · 틀려도 정답과 까닭을 바로 보여 주고 이어서 · 별과 내 최고 기록.

const CHANCES = 3;
const PASS = 8;
const STARS = [8, 15, 25];
const HINT_UNTIL = 6; // 이만큼 이기면 「○을 이기는 건?」 힌트를 떼고 모양만 보고 고른다
const BEST_KEY = 'jinbeop.ohaengjin';
const colorOf = (k) => (OHANG.find((o) => o.key === JIN[k].ohang) || {}).color || colors.accent;

// 진 모양 — 점으로 그린다(직진 일자·예진 쐐기·방진 네모·원진 동그라미·곡진 굽은 줄)
function dotsOf(k) {
  switch (k) {
    case 'jik':
      return [0, 1, 2, 3, 4].map((i) => [0.1 + i * 0.2, 0.5]);
    case 'ye':
      return [[0.5, 0.15], [0.35, 0.4], [0.65, 0.4], [0.2, 0.65], [0.8, 0.65], [0.05, 0.9], [0.95, 0.9]];
    case 'bang':
      return [[0.15, 0.15], [0.5, 0.15], [0.85, 0.15], [0.85, 0.5], [0.85, 0.85], [0.5, 0.85], [0.15, 0.85], [0.15, 0.5]];
    case 'won':
      return Array.from({ length: 8 }, (_, i) => [0.5 + 0.38 * Math.cos((i / 8) * 2 * Math.PI), 0.5 + 0.38 * Math.sin((i / 8) * 2 * Math.PI)]);
    case 'gok':
      return [0, 1, 2, 3, 4, 5].map((i) => [0.08 + i * 0.168, 0.5 - 0.3 * Math.sin((i / 5) * Math.PI)]);
    default:
      return [];
  }
}
function JinShape({ k, size, color }) {
  const d = Math.max(5, size * 0.13);
  return (
    <View style={{ width: size, height: size }}>
      {dotsOf(k).map(([x, y], i) => (
        <View key={i} style={{ position: 'absolute', left: x * size - d / 2, top: y * size - d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: color }} />
      ))}
    </View>
  );
}

export default function OhaengjinGame({ onSuccess, onFail }) {
  const { timed } = useTime(); // 「시간 제한 없이」를 고르면 시간 막대 없이 천천히
  const [phase, setPhase] = useState('ready'); // ready | playing | over
  const [enemy, setEnemy] = useState(null);
  const [wins, setWins] = useState(0);
  const [miss, setMiss] = useState(0);
  const [fb, setFb] = useState(null); // { ok, pick, answer }
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const st = useRef({ enemy: null, wins: 0, miss: 0, lock: false, phase: 'ready' });
  const timer = useRef(null);
  const bar = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const startedAt = useRef(0);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    bar.stopAnimation();
  };

  const end = () => {
    stop();
    st.current.phase = 'over';
    setPhase('over');
    const w = st.current.wins;
    const stars = starsFor(w, STARS);
    const nb = nextBest(best, w);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ wins: w, stars, isNew: nb.isNew });
    if (w >= PASS) {
      play('shine');
      const ms = Date.now() - startedAt.current;
      timer.current = setTimeout(() => onSuccess && onSuccess(ms), 1800);
    } else {
      play('fail');
      onFail && onFail(i18nT('상극을 떠올려 봐요 — 물은 불을, 불은 쇠를, 쇠는 나무를, 나무는 흙을, 흙은 물을 이겨요.'));
    }
  };

  const card = () => {
    if (st.current.phase !== 'playing') return;
    const e = nextEnemy(st.current.enemy);
    st.current.enemy = e;
    st.current.lock = false;
    setEnemy(e);
    setFb(null);
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, useNativeDriver: false, speed: 22, bounciness: 10 }).start();
    if (timed) {
      const lim = limitMs(st.current.wins);
      bar.setValue(1);
      Animated.timing(bar, { toValue: 0, duration: lim, easing: Easing.linear, useNativeDriver: false }).start();
      timer.current = setTimeout(() => lose(null), lim);
    }
  };

  const lose = (pick) => {
    if (st.current.lock || st.current.phase !== 'playing') return;
    st.current.lock = true;
    stop();
    st.current.miss += 1;
    setMiss(st.current.miss);
    setFb({ ok: false, pick, answer: counterOf(st.current.enemy) });
    play('fail');
    if (st.current.miss >= CHANCES) {
      timer.current = setTimeout(end, 1300);
      return;
    }
    timer.current = setTimeout(card, 1500);
  };

  const pick = (k) => {
    if (st.current.lock || st.current.phase !== 'playing') return;
    if (!judgePick(st.current.enemy, k)) {
      lose(k);
      return;
    }
    st.current.lock = true;
    stop();
    st.current.wins += 1;
    setWins(st.current.wins);
    setFb({ ok: true, pick: k, answer: k });
    play('tap');
    timer.current = setTimeout(card, 550);
  };

  const start = () => {
    stop();
    st.current = { enemy: null, wins: 0, miss: 0, lock: false, phase: 'playing' };
    setWins(0);
    setMiss(0);
    setResult(null);
    setFb(null);
    startedAt.current = Date.now();
    setPhase('playing');
    timer.current = setTimeout(card, 500);
  };

  useEffect(() => {
    start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const e = enemy ? JIN[enemy] : null;
  const hint = wins < HINT_UNTIL;
  const barW = bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Text style={styles.big} testID="oh-wins">{i18nT('{p0}번 이김', { p0: wins })}</Text>
        <Text style={styles.small}>
          {i18nT('기회')} {'♥'.repeat(Math.max(0, CHANCES - miss))}{'♡'.repeat(Math.min(CHANCES, miss))} · {i18nT('내 최고 {p0}번', { p0: best })}
        </Text>
      </View>

      {phase === 'playing' && e ? (
        <Animated.View style={[styles.enemy, { transform: [{ scale: pop }] }]}>
          <Text style={styles.enemyKicker}>{i18nT('적이 이 진으로 와요')}</Text>
          <JinShape k={enemy} size={92} color={colorOf(enemy)} />
          <Text style={styles.enemyName}>{i18nT(e.name)} <Text style={styles.hanja}>{e.hanja}</Text></Text>
          <Text style={styles.enemyHint}>
            {hint ? i18nT('{p0}({p1})을 이기는 진은?', { p0: e.el, p1: i18nT(e.elWord) }) : i18nT('이기는 진은?')}
          </Text>
          <Text style={styles.hidden} testID="oh-enemy">{enemy}</Text>
          {timed ? (
            <View style={styles.barBox}>
              <Animated.View style={[styles.bar, { width: barW }]} />
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      {phase === 'playing' ? (
        <View style={styles.picks}>
          {JIN_KEYS.map((k) => {
            const j = JIN[k];
            const right = fb && fb.answer === k;
            const wrong = fb && !fb.ok && fb.pick === k;
            return (
              <Pressable key={k} onPress={() => pick(k)} testID={`oh-pick-${k}`} accessibilityRole="button" accessibilityLabel={i18nT(j.name)}
                style={[styles.pick, right && styles.pickRight, wrong && styles.pickWrong]}>
                <JinShape k={k} size={34} color={colorOf(k)} />
                <Text style={styles.pickName}>{i18nT(j.name)}</Text>
                <Text style={styles.pickEl}>{hint ? `${j.el}·${i18nT(j.elWord)}` : j.hanja}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="oh-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('{p0}번 이겼어요', { p0: result.wins })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <SealButton label={i18nT('한 판 더')} onPress={start} sound="drum" style={{ marginTop: 8, minWidth: 200 }} />
        </View>
      ) : null}

      <Text style={[styles.msg, fb && !fb.ok && { color: colors.accentDeep }]} testID="oh-msg">
        {phase !== 'playing' || !fb
          ? phase === 'playing' ? i18nT('적의 진을 이기는 진을 골라요') : ''
          : fb.ok
            ? i18nT('이겼어요! {p0}', { p0: i18nT(WHY[enemy]) })
            : i18nT('{p0}이(가) 이겨요 — {p1}', { p0: i18nT(JIN[fb.answer].name), p1: i18nT(WHY[enemy]) })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', paddingTop: 4, gap: 10 },
  topRow: { alignItems: 'center', gap: 2 },
  big: { fontSize: 30, fontWeight: '800', color: colors.ink },
  small: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  enemy: { width: '100%', maxWidth: 340, borderRadius: 22, backgroundColor: colors.paper, alignItems: 'center', paddingVertical: 14, gap: 6 },
  enemyKicker: { fontSize: 12.5, color: colors.muted, fontWeight: '800' },
  enemyName: { fontSize: 22, fontWeight: '800', color: colors.ink },
  hanja: { fontSize: 15, color: colors.muted, fontWeight: '700' },
  enemyHint: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  hidden: { display: 'none' },
  barBox: { width: '80%', height: 6, borderRadius: 3, backgroundColor: '#e8e1d4', overflow: 'hidden', marginTop: 4 },
  bar: { height: 6, backgroundColor: colors.accent },
  picks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, maxWidth: 360 },
  pick: { width: 64, paddingVertical: 8, borderRadius: 16, backgroundColor: colors.paper, alignItems: 'center', gap: 3, borderWidth: 2, borderColor: 'transparent' },
  pickRight: { borderColor: '#3f8f4f', backgroundColor: '#e8f4ea' },
  pickWrong: { borderColor: colors.accentDeep, backgroundColor: '#fbe9e4' },
  pickName: { fontSize: 13.5, fontWeight: '800', color: colors.ink },
  pickEl: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  result: { alignItems: 'center', gap: 2 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  msg: { fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20, paddingHorizontal: 8 },
});
