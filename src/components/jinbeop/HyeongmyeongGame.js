import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, Image } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import { FLAGS, extend, checkTap, showMs } from '../../utils/hyeongmyeong';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-30 「형명(形名)」 — 옛 군대는 말 대신 깃발로 명령을 전했다. 『만기요람』 대기치: 주작기·청룡기·백호기·현무기는 지휘용.
// 깃발 색과 방위(한국민족문화대백과 「의장기」): 현무기 검정·북, 주작기 붉은색·남, 청룡기 푸른색·동, 백호기 흰색·서.
// 놀이: 장수가 깃발을 차례로 들면 그 순서를 기억했다가 똑같이 든다. 맞히면 신호가 하나씩 길어진다. 소리 없이 깃발만.
// 재미 장치(자료 근거): 몇 초 만에 알 수 있게 · 한 번씩 누르기 · 점점 길고 빨라짐 · 틀리면 같은 신호를 한 번 더 · 별과 내 최고 기록.

const CHANCES = 2;
const PASS = 5;
const STARS = [5, 8, 12];
const BEST_KEY = 'jinbeop.hyeongmyeong';
// 화면에 방위대로 — 위 북, 오른쪽 동, 아래 남, 왼쪽 서
// 2026-12-31: 가운데 장수 그림(84)과 「신호 n개」가 들어가도록 북·남 깃발 사이를 넓혔다
// 깃발 자리(그림 72 + 이름 한 줄) · 틈 · 장수(그림 84 + 글자 한 줄) · 틈 · 깃발 자리. 틈은 깃발이 1.22배로 커질 때 장수를 덮지 않을 만큼
const ART = 72;
const SPOT_W = 94;
const SPOT_H = 90;
const GENERAL_H = 100;
const SPACE = 16;
const BOARD_W = 290;
const BOARD_H = SPOT_H * 2 + GENERAL_H + SPACE * 2;
const MID_X = (BOARD_W - SPOT_W) / 2;
const MID_Y = (BOARD_H - SPOT_H) / 2;
const SPOT = { hyeonmu: { top: 0, left: MID_X }, cheongnyong: { top: MID_Y, left: BOARD_W - SPOT_W }, jujak: { top: BOARD_H - SPOT_H, left: MID_X }, baekho: { top: MID_Y, left: 0 } };
const DIM = 0.85; // 들지 않은 깃발 — 색이 바로 구분되게 조금만 흐리게. 든 깃발은 커지는 움직임과 그림자로 알린다
const GENERAL = require('../../../assets/sprites/hm_jangsu.png');
const FLAG_ART = {
  hyeonmu: require('../../../assets/sprites/hm_hyeonmu.png'),
  cheongnyong: require('../../../assets/sprites/hm_cheongnyong.png'),
  jujak: require('../../../assets/sprites/hm_jujak.png'),
  baekho: require('../../../assets/sprites/hm_baekho.png'),
};

function Flag({ k, lit, onPress, disabled }) {
  const f = FLAGS[k];
  const s = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.spring(s, { toValue: lit ? 1.22 : 1, useNativeDriver: false, speed: 30, bounciness: 10 }).start();
  }, [lit, s]);
  return (
    <Animated.View style={[styles.flagSpot, SPOT[k], { transform: [{ scale: s }] }]}>
      <Pressable onPress={onPress} disabled={disabled} testID={`hm-flag-${k}`} accessibilityRole="button" accessibilityLabel={i18nT(f.name)}
        style={[styles.flag, lit && styles.flagLit]}>
        <Image source={FLAG_ART[k]} style={[styles.flagArt, { opacity: lit ? 1 : DIM }]} resizeMode="contain" />
        <Text style={styles.flagName} numberOfLines={2}>{i18nT(f.name)} · {i18nT(f.dir)}</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function HyeongmyeongGame({ onSuccess, onFail }) {
  const [phase, setPhase] = useState('ready'); // ready | show | input | over
  const [lit, setLit] = useState(null);
  const [done, setDone] = useState(0); // 다 맞힌 가장 긴 신호
  const [miss, setMiss] = useState(0);
  const [seqLen, setSeqLen] = useState(0);
  const [msg, setMsg] = useState('');
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const st = useRef({ seq: [], idx: 0, done: 0, miss: 0, phase: 'ready' });
  const timers = useRef([]);
  const startedAt = useRef(0);
  const [seqText, setSeqText] = useState('');

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const setP = (p) => {
    st.current.phase = p;
    setPhase(p);
  };

  const end = () => {
    clear();
    setP('over');
    setLit(null);
    const d = st.current.done;
    const stars = starsFor(d, STARS);
    const nb = nextBest(best, d);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ done: d, stars, isNew: nb.isNew });
    if (d >= PASS) {
      play('shine');
      const ms = Date.now() - startedAt.current;
      later(() => onSuccess && onSuccess(ms), 1800);
    } else {
      play('fail');
      onFail && onFail(i18nT('깃발 순서를 놓쳤어요. 방위(북·동·남·서)와 함께 외우면 쉬워요!'));
    }
  };

  // 장수가 깃발을 차례로 든다
  const show = () => {
    const seq = st.current.seq;
    setP('show');
    setSeqLen(seq.length);
    setSeqText(seq.join(','));
    setMsg(i18nT('장수의 깃발을 잘 보세요'));
    const each = showMs(seq.length);
    seq.forEach((k, i) => {
      later(() => setLit(k), 500 + i * (each + 180));
      later(() => setLit(null), 500 + i * (each + 180) + each);
    });
    later(() => {
      st.current.idx = 0;
      setP('input');
      setMsg(i18nT('같은 순서로 깃발을 들어요'));
    }, 500 + seq.length * (each + 180));
  };

  const tap = (k) => {
    if (st.current.phase !== 'input') return;
    const r = checkTap(st.current.seq, st.current.idx, k);
    setLit(k);
    later(() => setLit((x) => (x === k ? null : x)), 180);
    if (r === 'wrong') {
      play('fail');
      st.current.miss += 1;
      setMiss(st.current.miss);
      if (st.current.miss >= CHANCES) {
        setMsg(i18nT('순서가 달라요'));
        later(end, 700);
        return;
      }
      setP('show');
      setMsg(i18nT('순서가 달라요 — 같은 신호를 한 번 더 보여 줄게요'));
      later(show, 1100);
      return;
    }
    play('tap');
    if (r === 'ok') {
      st.current.idx += 1;
      return;
    }
    // 이번 신호 다 맞힘 → 하나 더 길게
    st.current.done = st.current.seq.length;
    setDone(st.current.done);
    st.current.seq = extend(st.current.seq);
    setP('show');
    setMsg(i18nT('잘했어요! 신호가 하나 더 길어져요'));
    later(show, 800);
  };

  const start = () => {
    clear();
    st.current = { seq: extend(extend([])), idx: 0, done: 0, miss: 0, phase: 'show' };
    setDone(0);
    setMiss(0);
    setResult(null);
    setLit(null);
    startedAt.current = Date.now();
    show();
  };

  useEffect(() => {
    start();
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Text style={styles.big} testID="hm-done">{i18nT('{p0}개 기억', { p0: done })}</Text>
        <Text style={styles.small}>
          {i18nT('기회')} {'♥'.repeat(Math.max(0, CHANCES - miss))}{'♡'.repeat(Math.min(CHANCES, miss))} · {i18nT('내 최고 {p0}개', { p0: best })}
        </Text>
      </View>

      {phase !== 'over' ? (
        <View style={styles.field}>
          <View style={styles.board}>
            <View style={styles.general}>
              <Image source={GENERAL} style={styles.generalArt} resizeMode="contain" accessibilityRole="image" accessibilityLabel={i18nT('장수')} />
              <Text style={styles.generalSub}>{i18nT('신호 {p0}개', { p0: seqLen })}</Text>
            </View>
            {Object.keys(FLAGS).map((k) => (
              <Flag key={k} k={k} lit={lit === k} onPress={() => tap(k)} disabled={phase !== 'input'} />
            ))}
          </View>
          <Text style={styles.hidden} testID="hm-phase">{phase}</Text>
          <Text style={styles.hidden} testID="hm-seq">{seqText}</Text>
        </View>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="hm-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('깃발 {p0}개를 기억했어요', { p0: result.done })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <SealButton label={i18nT('한 판 더')} onPress={start} sound="drum" style={{ marginTop: 8, minWidth: 200 }} />
        </View>
      ) : null}

      <Text style={styles.msg}>{phase === 'over' ? '' : msg}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', paddingTop: 4, gap: 10 },
  topRow: { alignItems: 'center', gap: 2 },
  big: { fontSize: 30, fontWeight: '800', color: colors.ink },
  small: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  field: { width: '100%', maxWidth: 340, borderRadius: 22, backgroundColor: colors.paper, alignItems: 'center', paddingVertical: 16 },
  board: { width: BOARD_W, height: BOARD_H, position: 'relative' },
  general: { position: 'absolute', left: MID_X, top: SPOT_H + SPACE, width: SPOT_W, alignItems: 'center' },
  generalArt: { width: 84, height: 84 },
  generalSub: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: colors.ink },
  flagSpot: { position: 'absolute', width: SPOT_W, height: SPOT_H },
  flag: { flex: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  flagArt: { width: ART, height: ART },
  flagLit: { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  flagName: { fontSize: 12, lineHeight: 15, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  hidden: { display: 'none' },
  result: { alignItems: 'center', gap: 2 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  msg: { fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20 },
});
