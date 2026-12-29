import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, Platform } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import Madang from '../../ui/Madang';
import { FacePiece } from '../../ui/Piece';
import { useTime } from '../../ui/Mission';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import { stepAfter } from '../../utils/jangdan';
import { judgeShifted, learnOffset, loadOffset, saveOffset } from '../../utils/beatSync';

// 2026-12-29 「장단에 맞춰 대형 바꾸기」 — 진법이 전하려는 것은 "여럿이 한 몸처럼, 장단에 맞춰 움직이기".
// 장구 박이 울릴 때 「얼쑤!」를 누르면 풍물패 전체가 한 걸음씩 함께 움직여 대형이 만들어진다.
// 박을 놓치고 아무 때나 누르면(엇박) 줄이 한 걸음 흐트러진다. 엇박이 기회를 다 쓰면 다시.
// 한 장단 = 네 박. 두 장단(여덟 걸음)이면 대형 완성.
// 2026-12-29: 박은 장구가 친다 — 장구 구음 「덩·궁·따·궁」(장주영 확인. 「쿵」은 없는 구음, 꽹과리는 갱·갠·지·그랑)

const STEPS = 8;
// 2026-12-29 박 맞추기: 처음 네 박은 연습 박 — 눌러도 걸음·기회가 줄지 않고, 이 기기의 소리 늦음(블루투스 등)만 잰다.
const PRACTICE = 4;
const BEAT_NAMES = ['덩', '궁', '따', '궁']; // 장구 구음(장주영 확인: 덩·궁·따·궁)

function scatter(n) {
  // 마당 여기저기 흩어진 자리(가장자리에 너무 붙지 않게)
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.push({ x: 0.12 + Math.random() * 0.76, y: 0.12 + Math.random() * 0.76 });
  }
  return out;
}

export default function JangdanMarchGame({ positions, color, streak = 0, onSuccess, onFail }) {
  const { timed } = useTime();
  const n = positions.length;
  const beatMs = timed ? Math.max(520, 760 - streak * 40) : 900; // 박 사이 시간
  const windowMs = Math.round(beatMs * 0.3); // 이만큼 안에 누르면 박에 맞은 것
  const chances = 3;
  const maxBeats = timed ? PRACTICE + STEPS * 3 + 4 : Infinity; // 이 안에 완성하지 못하면 다시

  const [starts, setStarts] = useState(() => scatter(n));
  const [progress, setProgress] = useState(0);
  const [miss, setMiss] = useState(0);
  const [beatIdx, setBeatIdx] = useState(-1);
  const [phase, setPhase] = useState('ready'); // ready | playing | done
  const [msg, setMsg] = useState('');
  const prog = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const lastBeatAt = useRef(0);
  const usedBeat = useRef(-1);
  const beatCount = useRef(0);
  const timer = useRef(null);
  const startedAt = useRef(0);
  const progRef = useRef(0);
  const missRef = useRef(0);
  const phaseRef = useRef('ready');
  const offsetRef = useRef(loadOffset()); // 이 기기의 소리 늦음(ms) — 지난 놀이에서 잰 값부터 쓴다
  const samplesRef = useRef([]);
  const [practicing, setPracticing] = useState(true);
  const [offsetShown, setOffsetShown] = useState(offsetRef.current);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const setProg = (v) => {
    progRef.current = v;
    setProgress(v);
    Animated.timing(prog, { toValue: v / STEPS, duration: Math.min(260, beatMs * 0.45), useNativeDriver: false }).start();
  };

  const finish = (ok, text) => {
    stop();
    phaseRef.current = ok ? 'done' : 'ready';
    setPhase(phaseRef.current);
    setMsg(text);
    if (ok) onSuccess && onSuccess(Date.now() - startedAt.current);
    else onFail && onFail(text);
  };

  const start = () => {
    stop();
    setStarts(scatter(n));
    prog.setValue(0);
    progRef.current = 0;
    setProgress(0);
    missRef.current = 0;
    setMiss(0);
    setMsg('');
    beatCount.current = 0;
    usedBeat.current = -1;
    setPracticing(true);
    startedAt.current = Date.now();
    phaseRef.current = 'playing';
    setPhase('playing');
    play('daegeum');
    let k = 0;
    const tick = () => {
      if (phaseRef.current !== 'playing') return;
      lastBeatAt.current = Date.now();
      const b = k % 4;
      setBeatIdx(b);
      play(b === 0 ? 'drum' : 'tap'); // 덩=큰 소리, 나머지=작은 소리
      pulse.setValue(1);
      Animated.timing(pulse, { toValue: 0, duration: beatMs * 0.8, useNativeDriver: false }).start();
      k += 1;
      beatCount.current = k;
      if (k === PRACTICE + 1) {
        setPracticing(false);
        const o = offsetRef.current;
        setMsg(o >= 60 ? i18nT('박 맞춤 끝! 이 기기는 소리가 {p0}초 늦게 나와서 그만큼 맞춰 드렸어요. 이제 진짜 시작!', { p0: (o / 1000).toFixed(2) }) : i18nT('박 맞춤 끝! 이제 진짜 시작 — 다 같이 걸어요'));
      }
      if (k > maxBeats) finish(false, i18nT('장단이 끝났어요. 장구 박을 들으며 다시 맞춰 볼까요?'));
    };
    setTimeout(() => {
      tick();
      timer.current = setInterval(tick, beatMs);
    }, 600);
  };

  const hit = () => {
    if (phaseRef.current !== 'playing') return;
    const now = Date.now();
    const j = judgeShifted(now - lastBeatAt.current, beatMs, windowMs, offsetRef.current);
    // 누를 때마다 소리 늦음을 다시 배운다(놀이 중에 이어폰을 바꿔도 따라간다)
    const learned = learnOffset(samplesRef.current, offsetRef.current, j.err, beatMs);
    samplesRef.current = learned.samples;
    if (learned.offset !== offsetRef.current) {
      offsetRef.current = learned.offset;
      setOffsetShown(learned.offset);
      saveOffset(learned.offset);
    }
    const beatId = beatCount.current + j.rel;
    const onBeat = j.onBeat;
    if (beatId <= PRACTICE) {
      setMsg(onBeat ? i18nT('좋아요! 연습 박이에요 — 박 맞추는 중') : i18nT('연습 박이에요. 불빛이 커질 때 눌러 봐요 — 박 맞추는 중'));
      return;
    }
    if (onBeat && usedBeat.current !== beatId) {
      usedBeat.current = beatId;
      const next = stepAfter(progRef.current, true, STEPS);
      setProg(next);
      setMsg(i18nT('얼쑤! 다 같이 한 걸음'));
      if (next >= STEPS) {
        play('jing');
        finish(true, i18nT('대형 완성! 모두 한 몸처럼 움직였어요'));
      }
      return;
    }
    // 엇박 — 줄이 한 걸음 흐트러진다
    play('fail');
    const m = missRef.current + 1;
    missRef.current = m;
    setMiss(m);
    setProg(stepAfter(progRef.current, false, STEPS));
    setMsg(i18nT('엇박이에요! 장구 소리에 맞춰 눌러요'));
    if (m >= chances) finish(false, i18nT('엇박이 세 번 났어요. 장단을 다시 들어 볼까요?'));
  };

  // 키보드: 스페이스바·Enter
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        hit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beatMs]);

  // 미션 카드에서 이미 「시작하기」를 눌렀으므로 바로 시작
  useEffect(() => {
    start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const lampScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.12] });
  const lampOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] });

  return (
    <View style={styles.wrap}>
      <Text style={styles.round}>
        {i18nT('걸음 {p0} / {p1}', { p0: progress, p1: STEPS })} · {i18nT('기회')} {'♥'.repeat(Math.max(0, chances - miss))}{'♡'.repeat(Math.min(chances, miss))}
      </Text>

      <View style={styles.field}>
        <Madang variant="court" seed={52} />
        {positions.map((p, i) => {
          const s = starts[i] || p;
          const left = prog.interpolate({ inputRange: [0, 1], outputRange: [`${s.x * 100}%`, `${p.x * 100}%`] });
          const top = prog.interpolate({ inputRange: [0, 1], outputRange: [`${s.y * 100}%`, `${p.y * 100}%`] });
          return (
            <Animated.View key={i} style={[styles.piece, { left, top }]}>
              <FacePiece size={44} label={i + 1} ring={color} />
            </Animated.View>
          );
        })}
        {phase === 'done' ? <Text style={styles.done}>{msg}</Text> : null}
      </View>

      {/* 박 불빛: 소리(블루투스는 늦게 들림) 대신 이 불빛을 보고 눌러도 된다 — 화면 불빛은 늦지 않는다 */}
      {phase === 'playing' ? (
        <View style={styles.lampRow} testID="beat-lamp">
          <Animated.View style={[styles.lamp, { backgroundColor: beatIdx === 0 ? colors.accent : colors.hwang, opacity: lampOpacity, transform: [{ scale: lampScale }] }]}>
            <Text style={styles.lampTxt}>{beatIdx >= 0 ? i18nT(BEAT_NAMES[beatIdx]) : ''}</Text>
          </Animated.View>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.lampHead}>{practicing ? i18nT('연습 네 박 · 박 맞추는 중') : i18nT('진짜 장단')}</Text>
            <Text style={styles.lampSub}>{i18nT('소리가 늦게 들리면 불빛이 커질 때 눌러요')}</Text>
            {offsetShown >= 60 ? <Text style={styles.lampSub}>{i18nT('소리 늦음 {p0}초 맞춤', { p0: (offsetShown / 1000).toFixed(2) })}</Text> : null}
          </View>
        </View>
      ) : null}

      {/* 장단 칸: 네 박 — 지금 박에 불이 들어온다 */}
      <View style={styles.beats}>
        {BEAT_NAMES.map((b, i) => (
          <View key={i} style={[styles.beat, beatIdx === i && phase === 'playing' && { backgroundColor: i === 0 ? colors.accent : colors.hwang, borderColor: 'transparent' }]}>
            <Text style={[styles.beatTxt, beatIdx === i && phase === 'playing' && { color: '#fff' }]}>{i18nT(b)}</Text>
          </View>
        ))}
      </View>

      {phase === 'playing' ? (
        <Pressable onPressIn={hit} accessibilityRole="button" accessibilityLabel={i18nT('얼쑤! 누르기')} style={styles.hitWrap}>
          <Animated.View style={[styles.hit, { backgroundColor: color || colors.accent, transform: [{ scale: ringScale }] }]}>
            <Text style={styles.hitTxt}>{i18nT('얼쑤!')}</Text>
          </Animated.View>
        </Pressable>
      ) : (
        <SealButton label={phase === 'done' ? i18nT('다시 놀기') : i18nT('다시 장단 맞추기')} onPress={start} sound="drum" style={{ marginTop: 6, minWidth: 200 }} />
      )}
      <Text style={styles.msg}>{phase === 'playing' ? msg || i18nT('장구 박이 울리는 순간 「얼쑤!」를 눌러요 (스페이스바)') : phase === 'ready' ? msg : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', paddingTop: 6 },
  round: { fontSize: 14, fontWeight: '800', color: colors.ink, marginBottom: 8, backgroundColor: colors.accentSoft, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  field: { overflow: 'hidden', width: '100%', maxWidth: 340, height: 300, position: 'relative', backgroundColor: colors.paper, borderRadius: 22, marginBottom: 12 },
  piece: { position: 'absolute', marginLeft: -22, marginTop: -22 },
  done: { position: 'absolute', left: 0, right: 0, bottom: 12, textAlign: 'center', fontSize: 17, fontWeight: '800', color: colors.green },
  beats: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  beat: { width: 52, height: 40, borderRadius: 999, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  beatTxt: { fontSize: 16, fontWeight: '800', color: colors.ink },
  hitWrap: { padding: 6 },
  hit: { width: 150, height: 150, borderRadius: 75, alignItems: 'center', justifyContent: 'center' },
  hitTxt: { color: '#fff', fontSize: 30, fontWeight: '800' },
  lampRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12, maxWidth: 340, width: '100%' },
  lamp: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  lampTxt: { color: '#fff', fontSize: 30, fontWeight: '800' },
  lampHead: { fontSize: 15, fontWeight: '800', color: colors.ink },
  lampSub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  msg: { marginTop: 10, fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20 },
});
