import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { FacePiece } from '../../ui/Piece';
import { useTapKey } from '../../utils/useTapKey';
import { t as i18nT } from '../../i18n';
import { TEMPOS, tempoIndex, judgeAnswer } from '../../utils/gosariCall';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-29 「고사리꺾기」 — 메기고 받기(장구 박이 아니라 사람 노래로 굴러가는 강강술래 그대로).
// 앞소리꾼이 메기면(노랫말 말풍선 + 가야금), 메김이 끝난 뒤 내가 「강강술래!」로 받는다.
// 제때 받을 때마다 맨 앞사람이 다음 사람 팔 위를 넘어 줄이 고사리처럼 말려 든다.
// 진양 → 중모리 → 중중모리 → 자진모리로 점점 빨라진다. 실수 세 번이면 끝, 넘긴 사람 수가 내 기록.
// 메김소리 녹음이 아직 없어 가야금 소리로 대신한다(녹음이 생기면 소리만 바꾼다).

// 노랫말: 한국민족문화대백과 「강강술래」에 실린 사설(전래 민요)
const MEKIM = ['술래술래', '술래 좋다', '달떠 온다 달떠 온다', '동해 동창 달떠 온다', '팔월이라 한가윗날', '각시님네 놀음이라', '오동추야 달은 밝고', '강강 좋다 술래 돈다', '앞에 가는 군사들아', '발맞춰서 뛰어가세', '곁에 사람 보기 좋게', '먼데 사람 듣기 좋게'];
const LINE = 10; // 한 줄에 앉은 사람
const CHANCES = 3;
const PASS = 10;
const STARS = [10, 20, 30];
const BEST_KEY = 'jinbeop.gosari';
const FIELD_W = 330;
const FIELD_H = 200;

function spiralPos(k) {
  const th = k * 1.05;
  const r = 12 + k * 6.6;
  return { x: 82 + Math.cos(th) * r, y: 84 + Math.sin(th) * r };
}
function linePos(j) {
  return { x: 118 + j * 21, y: 168 };
}

export default function GosariCallGame({ color, onSuccess, onFail }) {
  const [rolled, setRolled] = useState(0); // 지금까지 넘긴 사람(기록)
  const [miss, setMiss] = useState(0);
  const [phase, setPhase] = useState('ready'); // ready | mekim | answer | over
  const [line, setLine] = useState(0); // 지금 메김 노랫말 번호
  const [msg, setMsg] = useState('');
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const r = useRef({ rolled: 0, miss: 0, phase: 'ready', t0: 0, round: 0 });
  const timers = useRef([]);
  const startedAt = useRef(0);
  const pos = useRef(Array.from({ length: LINE }, (_, i) => new Animated.ValueXY(linePos(i)))).current;
  const glow = useRef(new Animated.Value(0)).current;

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const layout = (coil) => {
    for (let i = 0; i < LINE; i += 1) {
      const p = i < coil ? spiralPos(i) : linePos(i - coil);
      Animated.spring(pos[i], { toValue: p, useNativeDriver: false, speed: 18, bounciness: 7 }).start();
    }
  };

  const setP = (p) => {
    r.current.phase = p;
    setPhase(p);
  };

  const end = () => {
    clear();
    setP('over');
    const steps = r.current.rolled;
    const stars = starsFor(steps, STARS);
    const nb = nextBest(best, steps);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ steps, stars, isNew: nb.isNew });
    if (steps >= PASS) {
      play('jing');
      const ms = Date.now() - startedAt.current;
      later(() => onSuccess && onSuccess(ms), 1800);
    } else {
      play('geomungo');
      onFail && onFail(i18nT('메김소리가 끝나면 바로 「강강술래!」로 받아요.'));
    }
  };

  const addMiss = (text) => {
    r.current.miss += 1;
    setMiss(r.current.miss);
    setMsg(text);
    play('fail');
    if (r.current.miss >= CHANCES) {
      end();
      return true;
    }
    return false;
  };

  const round = () => {
    if (r.current.phase === 'over') return;
    const tp = TEMPOS[tempoIndex(r.current.rolled)];
    r.current.round += 1;
    setLine(r.current.round % MEKIM.length);
    r.current.t0 = Date.now();
    setP('mekim');
    play('gayageum');
    glow.setValue(0);
    later(() => {
      if (r.current.phase !== 'mekim') return;
      setP('answer');
      Animated.timing(glow, { toValue: 1, duration: 160, useNativeDriver: false }).start();
      later(() => {
        if (r.current.phase !== 'answer') return;
        if (!addMiss(i18nT('받는소리를 놓쳤어요!'))) later(round, 500);
      }, tp.win + 40);
    }, tp.mekim);
  };

  const answer = useCallback(() => {
    const ph = r.current.phase;
    if (ph !== 'mekim' && ph !== 'answer') return;
    const tp = TEMPOS[tempoIndex(r.current.rolled)];
    const j = judgeAnswer(Date.now() - r.current.t0, tp.mekim, tp.win);
    if (j === 'ok') {
      clear();
      play('haegeum');
      r.current.rolled += 1;
      setRolled(r.current.rolled);
      const coil = r.current.rolled % LINE;
      if (coil === 0) {
        layout(LINE);
        setMsg(i18nT('한 줄을 다 말았어요! 다시 풀고 한 바퀴 더'));
        later(() => layout(0), 700);
        later(round, 1100);
      } else {
        layout(coil);
        setMsg(i18nT('잘 받았어요! 한 사람이 팔을 넘었어요'));
        later(round, 380);
      }
      setP('wait');
    } else {
      clear();
      if (!addMiss(j === 'early' ? i18nT('앞소리가 끝나기 전에 받았어요!') : i18nT('받는소리를 놓쳤어요!'))) later(round, 600);
      if (r.current.phase !== 'over') setP('wait');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = () => {
    clear();
    r.current = { rolled: 0, miss: 0, phase: 'wait', t0: 0, round: -1 };
    setRolled(0);
    setMiss(0);
    setMsg('');
    setResult(null);
    layout(0);
    startedAt.current = Date.now();
    setP('wait');
    play('daegeum');
    later(round, 900);
  };

  useTapKey(answer, phase === 'mekim' || phase === 'answer');
  useEffect(() => {
    start();
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tp = TEMPOS[tempoIndex(rolled)];
  const coil = rolled % LINE;
  const btnScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });

  return (
    <View style={styles.wrap}>
      <View style={{ alignItems: 'center' }}>
        <Text style={styles.big} testID="gosari-count">{i18nT('{p0}명', { p0: rolled })}</Text>
        <Text style={styles.small}>
          {i18nT(tp.name)} · {i18nT('기회')} {'♥'.repeat(Math.max(0, CHANCES - miss))}{'♡'.repeat(Math.min(CHANCES, miss))} · {i18nT('내 최고 {p0}명', { p0: best })}
        </Text>
      </View>

      {/* 앞소리꾼 말풍선 */}
      <View style={[styles.bubble, phase === 'answer' && styles.bubbleAnswer]} testID="gosari-bubble">
        <Text style={styles.bubbleWho}>{phase === 'answer' ? i18nT('이제 내 차례') : i18nT('앞소리')}</Text>
        <Text style={styles.bubbleTxt}>{phase === 'answer' ? i18nT('강강술래!') : phase === 'mekim' ? MEKIM[line] : '…'}</Text>
      </View>

      <View style={styles.field}>
        {Array.from({ length: LINE }, (_, i) => {
          const leader = i === coil && phase !== 'over';
          return (
            <Animated.View key={i} style={[styles.person, { left: pos[i].x, top: pos[i].y }]}>
              <FacePiece size={leader ? 28 : 23} label={String(i + 1)} selected={leader} />
            </Animated.View>
          );
        })}
        <Text style={styles.fieldNote}>{i18nT('맨 앞사람이 팔을 넘어 안으로 말려 들어요')}</Text>
      </View>

      {phase !== 'over' ? (
        <Animated.View style={{ transform: [{ scale: btnScale }] }}>
          <Pressable onPressIn={answer} style={[styles.btn, phase === 'answer' && { backgroundColor: color || colors.accent }]} accessibilityRole="button" testID="gosari-answer">
            <Text style={styles.btnTxt}>{i18nT('강강술래!')}</Text>
            <Text style={styles.btnSub}>{i18nT('앞소리가 끝나면 받아요 (스페이스바)')}</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="gosari-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('{p0}명을 넘겼어요', { p0: result.steps })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <SealButton label={i18nT('한 판 더')} onPress={start} sound="drum" style={{ marginTop: 8, minWidth: 200 }} />
        </View>
      ) : null}
      <Text style={styles.msg}>{phase !== 'over' ? msg : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', gap: 10, paddingTop: 4 },
  big: { fontSize: 30, fontWeight: '800', color: colors.ink },
  small: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  bubble: { minWidth: 230, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.paper, alignItems: 'center', borderWidth: 1.5, borderColor: colors.border },
  bubbleAnswer: { backgroundColor: '#fff1f3', borderColor: colors.accent },
  bubbleWho: { fontSize: 11.5, color: colors.muted, fontWeight: '700' },
  bubbleTxt: { fontSize: 22, fontWeight: '800', color: colors.ink, marginTop: 2 },
  field: { width: FIELD_W, height: FIELD_H, borderRadius: 22, backgroundColor: colors.paper, position: 'relative', overflow: 'hidden' },
  person: { position: 'absolute', marginLeft: -12, marginTop: -12 },
  fieldNote: { position: 'absolute', top: 8, left: 0, right: 0, textAlign: 'center', fontSize: 11.5, color: colors.muted },
  btn: { width: 240, paddingVertical: 16, borderRadius: 26, backgroundColor: colors.muted, alignItems: 'center' },
  btnTxt: { color: '#fff', fontSize: 26, fontWeight: '800' },
  btnSub: { color: '#fff', fontSize: 12, marginTop: 2 },
  result: { alignItems: 'center', gap: 2 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  msg: { fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20 },
});
