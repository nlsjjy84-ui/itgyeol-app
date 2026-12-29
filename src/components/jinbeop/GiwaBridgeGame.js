import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { useTime } from '../../ui/Mission';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { useTapKey } from '../../utils/useTapKey';
import { t as i18nT } from '../../i18n';
import { makeBridge, beat, sendFront } from '../../utils/giwa';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-29 「기와밟기(놋다리밟기)」 — 실제 놀이 그대로(한국민족문화대백과):
// 허리를 굽힌 사람들의 등을 공주가 밟고 지나가고, 공주가 지나간 사람은 일어나 맨 앞에 가서 다시 허리를 굽힌다 → 다리가 끝없이 이어진다.
// 게임: 공주는 장단 박마다 한 걸음씩 저절로 나아간다. 나는 「앞으로!」로 지나간 사람을 맨 앞에 보내 다리를 잇는다.
// 앞에 등이 없으면 공주가 휘청하고(제자리), 공주가 밟고 있는 사람을 보내면 휘청한다(실수). 실수 세 번이면 끝 — 걸음 수가 내 기록.
// 재미 장치(자료 근거): 한 손 한 번 누르기 · 점점 빨라짐 · 바로 다시 · 내 최고 기록과 별.

const N = 5; // 허리 굽힌 사람 수
const CHANCES = 3;
const PASS = 10; // 이만큼 걸으면 판 통과
const STARS = [10, 20, 35]; // 별 1·2·3개 걸음 수
const SLOT = 58;
const BEST_KEY = 'jinbeop.giwa';

export default function GiwaBridgeGame({ color, streak = 0, onSuccess, onFail }) {
  const { timed } = useTime();
  const base = timed ? Math.max(700, 1050 - streak * 40) : 1250; // 첫 박 사이 시간
  const [st, setSt] = useState(() => makeBridge(N));
  const [order, setOrder] = useState(() => Array.from({ length: N }, (_, i) => i)); // 맨 뒤 → 맨 앞 사람 번호
  const [phase, setPhase] = useState('ready'); // ready | playing | over
  const [msg, setMsg] = useState('');
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null); // { steps, stars, isNew }
  const stRef = useRef(st);
  const orderRef = useRef(order);
  const phaseRef = useRef('ready');
  const timer = useRef(null);
  const startedAt = useRef(0);
  const xs = useRef(Array.from({ length: N }, (_, i) => new Animated.Value(i * SLOT))).current; // 사람마다 가로 자리
  const hop = useRef(Array.from({ length: N }, () => new Animated.Value(0))).current; // 앞으로 뛰어갈 때 위로
  const px = useRef(new Animated.Value(0)).current; // 공주 가로 자리
  const shake = useRef(new Animated.Value(0)).current;

  const set = (s) => {
    stRef.current = s;
    setSt(s);
    Animated.spring(px, { toValue: s.r * SLOT, useNativeDriver: false, speed: 30, bounciness: 8 }).start();
  };
  const setOrd = (o) => {
    orderRef.current = o;
    setOrder(o);
    o.forEach((id, i) => Animated.timing(xs[id], { toValue: i * SLOT, duration: 220, useNativeDriver: false }).start());
  };
  const wobble = () => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: false }),
      Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: false }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: false }),
    ]).start();
  };

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const end = (s) => {
    stop();
    phaseRef.current = 'over';
    setPhase('over');
    const stars = starsFor(s.steps, STARS);
    const nb = nextBest(best, s.steps);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ steps: s.steps, stars, isNew: nb.isNew });
    if (s.steps >= PASS) {
      play('jing');
      // 별·내 기록을 먼저 보여 준 뒤 판 결과(보따리) 창을 연다
      const ms = Date.now() - startedAt.current;
      timer.current = setTimeout(() => onSuccess && onSuccess(ms), 1800);
    } else {
      play('geomungo');
      onFail && onFail(i18nT('다리가 끊겼어요. 지나간 사람을 얼른 앞으로 보내 봐요!'));
    }
  };

  const tick = () => {
    if (phaseRef.current !== 'playing') return;
    const r = beat(stRef.current);
    set(r.s);
    if (r.event === 'step') {
      play('tap');
      setMsg('');
    } else {
      play('fail');
      wobble();
      setMsg(i18nT('앞에 등이 없어 공주가 휘청했어요!'));
    }
    if (r.s.miss >= CHANCES) {
      end(r.s);
      return;
    }
    // 걸을수록 빨라진다(너무 갑자기 어려워지지 않게 조금씩)
    const ms = Math.max(420, base - r.s.steps * 18);
    timer.current = setTimeout(tick, ms);
  };

  const start = () => {
    stop();
    const s0 = makeBridge(N);
    set(s0);
    setOrd(Array.from({ length: N }, (_, i) => i));
    setMsg('');
    setResult(null);
    startedAt.current = Date.now();
    phaseRef.current = 'playing';
    setPhase('playing');
    play('daegeum');
    timer.current = setTimeout(tick, 900);
  };

  const send = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const r = sendFront(stRef.current);
    if (r.event === 'sent') {
      const o = orderRef.current;
      const runner = o[0];
      hop[runner].setValue(0);
      Animated.sequence([
        Animated.timing(hop[runner], { toValue: 1, duration: 110, useNativeDriver: false }),
        Animated.timing(hop[runner], { toValue: 0, duration: 130, useNativeDriver: false }),
      ]).start();
      setOrd([...o.slice(1), runner]);
      set(r.s);
      play('clankWood');
    } else {
      set(r.s);
      play('fail');
      wobble();
      setMsg(i18nT('공주가 밟고 있는 사람은 못 일어나요!'));
      if (r.s.miss >= CHANCES) end(r.s);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useTapKey(send, phase === 'playing');

  useEffect(() => {
    start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ahead = st.n - 1 - st.r; // 공주 앞에 남은 등
  const danger = phase === 'playing' && ahead === 0;
  const shakeX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] });

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Text style={styles.big} testID="giwa-steps">{i18nT('{p0}걸음', { p0: st.steps })}</Text>
        <Text style={styles.small}>
          {i18nT('기회')} {'♥'.repeat(Math.max(0, CHANCES - st.miss))}{'♡'.repeat(Math.min(CHANCES, st.miss))} · {i18nT('내 최고 {p0}걸음', { p0: best })}
        </Text>
      </View>

      <Animated.View style={[styles.field, { transform: [{ translateX: shakeX }] }]}>
        <Text style={styles.dir}>{i18nT('← 맨 뒤')}</Text>
        <Text style={[styles.dir, { right: 10, left: undefined }]}>{i18nT('맨 앞 →')}</Text>
        <View style={styles.track}>
          {/* 공주 */}
          <Animated.View style={[styles.princess, { left: px, backgroundColor: color || colors.accent }]}>
            <Text style={styles.princessTxt}>{i18nT('공주')}</Text>
          </Animated.View>
          {/* 허리 굽힌 사람들(등) — 맨 뒤 사람을 눌러도 앞으로 보낸다 */}
          {Array.from({ length: N }, (_, id) => {
            const idx = order.indexOf(id);
            const rear = idx === 0;
            const under = idx === st.r;
            const lift = hop[id].interpolate({ inputRange: [0, 1], outputRange: [0, -34] });
            return (
              <Animated.View key={id} style={[styles.person, { left: xs[id], transform: [{ translateY: lift }] }]}>
                <Pressable onPress={rear ? send : undefined} disabled={!rear} accessibilityLabel={rear ? i18nT('맨 뒤 사람 앞으로 보내기') : undefined}>
                  <View style={[styles.back, under && styles.backUnder, rear && idx < st.r && styles.backReady]} />
                  <View style={styles.head} />
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
        <Text style={[styles.ahead, danger && { color: colors.accentDeep }]}>
          {danger ? i18nT('앞에 등이 없어요! 지금 보내요!') : i18nT('공주 앞에 남은 등 {p0}', { p0: ahead })}
        </Text>
      </Animated.View>

      {phase === 'playing' ? (
        <Pressable onPressIn={send} style={[styles.btn, danger && styles.btnDanger]} accessibilityRole="button" testID="giwa-send">
          <Text style={styles.btnTxt}>{i18nT('앞으로!')}</Text>
          <Text style={styles.btnSub}>{i18nT('지나간 사람을 맨 앞으로 (스페이스바)')}</Text>
        </Pressable>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="giwa-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('{p0}걸음 이었어요', { p0: result.steps })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <SealButton label={i18nT('한 판 더')} onPress={start} sound="drum" style={{ marginTop: 8, minWidth: 200 }} />
        </View>
      ) : null}

      <Text style={styles.msg}>{phase === 'playing' ? msg || i18nT('공주가 지나간 사람을 맨 앞으로 보내 다리를 이어요') : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', paddingTop: 4, gap: 10 },
  topRow: { alignItems: 'center', gap: 2 },
  big: { fontSize: 30, fontWeight: '800', color: colors.ink },
  small: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  field: { width: '100%', maxWidth: 340, height: 190, borderRadius: 22, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dir: { position: 'absolute', top: 10, left: 10, fontSize: 11.5, color: colors.muted, fontWeight: '700' },
  track: { width: SLOT * N, height: 96, position: 'relative', marginTop: 16 },
  person: { position: 'absolute', bottom: 0, width: SLOT, alignItems: 'center' },
  back: { width: 50, height: 30, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.hwang },
  backUnder: { backgroundColor: colors.accentSoft },
  backReady: { borderWidth: 2.5, borderColor: colors.accent },
  head: { position: 'absolute', right: -2, bottom: 6, width: 16, height: 16, borderRadius: 8, backgroundColor: '#f3d2b5' },
  princess: { position: 'absolute', bottom: 34, width: SLOT, height: 44, marginLeft: 0, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  princessTxt: { color: '#fff', fontWeight: '800', fontSize: 14 },
  ahead: { marginTop: 10, fontSize: 13, fontWeight: '800', color: colors.ink },
  btn: { width: 230, paddingVertical: 16, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center' },
  btnDanger: { backgroundColor: colors.accentDeep, transform: [{ scale: 1.05 }] },
  btnTxt: { color: '#fff', fontSize: 26, fontWeight: '800' },
  btnSub: { color: '#fff', fontSize: 12, marginTop: 2 },
  result: { alignItems: 'center', gap: 2 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  msg: { fontSize: 13.5, color: colors.muted, textAlign: 'center', minHeight: 20 },
});
