import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, useWindowDimensions } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { useTime } from '../../ui/Mission';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import { LINES, CHANCES, PASS, STARS, callAt, callSec, newGame, pick, miss, setLines } from '../../utils/typeCall';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-31 「창준이 부르면 활자 찾기」 — 조선 교서관에서 창준이 원고를 부르면 수장이 활자를 꺼내고 균자장이 판에 배열·고정했다.
// 근거: 한국민족문화대백과 「균자장」(E0067870), 오자의 벌은 「수장제원」(E0080116).
// 활자는 거울 글자다. 옛 책처럼 세로 한 줄로 꽂고, 한 줄이 차면 종이에 바로 찍힌 글자가 나온다.
// 소리는 국악기 말고 효과음(tap·shine·fail)만.

const BEST_KEY = 'print.typeCall';
const TICK_MS = 100;
const PAPER_SEC = 1.6; // 한 줄을 찍어 보여 주는 시간 — 이동안 시계는 멈춘다
const LOCK_SEC = 0.3; // 상자가 바뀐 직후 — 앞 활자를 두 번 누른 손가락이 새 활자를 누르지 않게
const FLASH_SEC = 1.1; // 「오자!」가 보이는 시간
const LOW_PX = 740;

const Mirror = ({ ch, size }) => (
  <Text style={{ fontSize: size, lineHeight: size * 1.25, fontWeight: '800', color: '#3a2a12', transform: [{ scaleX: -1 }] }}>{ch}</Text>
);

/** 찍힌 종이 — 세로 한 줄씩, 옛 책처럼 오른쪽 줄부터 */
function Paper({ lines, size }) {
  return (
    <View style={styles.paper} testID="tc-paper" accessibilityLabel={lines.join(' ')}>
      {lines.map((w) => (
        <View key={w} style={styles.paperCol}>
          {Array.from(w).map((ch, i) => <Text key={i} style={{ fontSize: size, lineHeight: size * 1.22, color: '#241c14', fontWeight: '800' }}>{ch}</Text>)}
        </View>
      ))}
    </View>
  );
}

const fresh = () => ({ game: newGame(), left: callSec(0), lock: 0, flash: 0, note: null, paper: 0 });

export default function TypeCallGame({ onDone, onReplay }) {
  const { timed } = useTime(); // 「시간 제한 없이」면 창준이 기다려 준다
  const low = useWindowDimensions().height < LOW_PX;
  const [, draw] = useState(0);
  const [phase, setPhase] = useState('playing'); // playing | over
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const [ready, setReady] = useState(false);
  const g = useRef(null);
  if (!g.current) g.current = fresh();
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const s = g.current;
  const { hits, chances } = s.game;

  // 부를 때마다 말풍선이 톡 튄다
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, useNativeDriver: false, speed: 20, bounciness: 14 }).start();
  }, [hits, chances, pop]);

  const end = () => {
    const n = g.current.game.hits;
    const nb = nextBest(best, n);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ hits: n, stars: starsFor(n, STARS), isNew: nb.isNew });
    setPhase('over');
    if (n >= PASS) {
      play('shine');
      // 별과 기록을 먼저 보여 준 뒤 완성 창으로 — 그 전에 「한 판 더」를 누르면 완성이 기록되지 않으므로 단추는 뒤에 나온다
      timer.current = setTimeout(() => {
        onDone({ mistakes: CHANCES - g.current.game.chances });
        setReady(true);
      }, 1800);
    } else {
      play('fail');
      setReady(true);
    }
  };

  const lost = (game, note) => {
    const st = g.current;
    st.game = game;
    st.note = note;
    st.flash = FLASH_SEC;
    st.left = callSec(game.hits);
    if (game.over) end();
    else play('fail');
  };

  const onTile = (ch) => {
    const st = g.current;
    if (phase !== 'playing' || st.lock > 0 || st.paper > 0) return;
    const r = pick(st.game, ch);
    if (!r.why) return;
    if (r.why === 'wrong') {
      lost(r.state, { kind: 'wrong', ch });
    } else {
      st.game = r.state;
      st.note = null;
      st.flash = 0;
      st.left = callSec(r.state.hits);
      st.lock = LOCK_SEC;
      if (r.why === 'line') {
        st.paper = PAPER_SEC;
        play('shine');
      } else {
        play('tap');
      }
    }
    draw((n) => n + 1);
  };

  const tick = useRef(null);
  tick.current = (dt) => {
    const st = g.current;
    st.lock = Math.max(0, st.lock - dt);
    st.flash = Math.max(0, st.flash - dt);
    if (st.paper > 0) {
      st.paper -= dt;
      if (st.paper <= 0 && st.game.over) { end(); return; }
    } else if (timed) {
      st.left -= dt;
      if (st.left <= 0) lost(miss(st.game), { kind: 'late' });
    }
    draw((n) => n + 1);
  };
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.5, (now - last) / 1000); // 다른 앱에 다녀온 동안은 시간이 흐르지 않게
      last = now;
      tick.current(dt);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [phase]);

  const replay = () => {
    clearTimeout(timer.current);
    g.current = fresh();
    setResult(null);
    setReady(false);
    setPhase('playing');
    onReplay && onReplay();
  };

  const printing = s.paper > 0;
  // 찍는 동안에는 방금 다 꽂은 줄을 그대로 보여 준다
  const call = callAt(printing ? hits - 1 : hits);
  const lines = setLines(hits);
  const word = call ? LINES[call.line] : '';
  const placed = call ? Array.from(lines[call.line] || '') : [];
  const slot = low ? 40 : 48;
  const tileH = low ? 52 : 62;
  const msg = printing ? i18nT('한 줄 완성! 종이에 찍으니 바로 읽혀요')
    : s.note && s.note.kind === 'wrong' ? i18nT('그건 「{p0}」 활자예요. 「{p1}」을(를) 다시 찾아요', { p0: s.note.ch, p1: call ? call.ch : '' })
      : s.note && s.note.kind === 'late' ? i18nT('놓쳤어요 — 창준이 한 번 더 불러요')
        : i18nT('거울처럼 뒤집힌 활자예요. 부르는 글자를 찾아 눌러요');

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Text style={styles.small}>{i18nT('기회')} <Text style={{ color: colors.accent }} testID="tc-chances">{'♥'.repeat(chances)}{'♡'.repeat(CHANCES - chances)}</Text></Text>
        <Text style={styles.small} testID="tc-score">{i18nT('꽂은 활자 {p0}개', { p0: hits })} · {i18nT('내 최고 {p0}개', { p0: best })}</Text>
      </View>

      {phase === 'playing' && call ? (
        <>
          <View style={styles.callRow}>
            <View style={styles.caller}><Text style={styles.callerTxt}>{i18nT('창준')}</Text></View>
            <Animated.View style={[styles.bubble, { transform: [{ scale: pop }] }]}>
              <Text style={styles.bubbleTxt} testID="tc-call">{printing ? i18nT('좋다!') : `${call.ch}!`}</Text>
            </Animated.View>
          </View>
          {timed ? (
            <View style={styles.barBox}>
              <View style={[styles.bar, { width: `${printing ? 100 : Math.max(0, (s.left / callSec(hits)) * 100)}%` }]} />
            </View>
          ) : null}

          <View style={[styles.table, { minHeight: tileH * 4 + 8 * 3 }]}>
            <View style={styles.plate} testID="tc-plate" accessibilityLabel={placed.join('')}>
              {Array.from(word).map((_, i) => (
                <View key={i} style={[styles.slot, { width: slot, height: slot }, placed[i] && styles.slotFull]}>
                  {placed[i] ? <Mirror ch={placed[i]} size={slot * 0.62} /> : null}
                </View>
              ))}
              <Text style={styles.plateTxt}>{i18nT('인판')}</Text>
            </View>
            {printing ? (
              <View style={styles.boxArea}><Paper lines={[word]} size={low ? 34 : 42} /></View>
            ) : (
              <View style={styles.boxArea}>
                <View style={styles.box}>
                  {s.game.box.map((ch) => {
                    const no = s.game.tried.includes(ch);
                    return (
                      <Pressable
                        key={`${hits}-${ch}`}
                        testID={`tc-tile-${ch}`}
                        accessibilityRole="button"
                        accessibilityLabel={ch}
                        disabled={no}
                        onPress={() => onTile(ch)}
                        style={({ pressed }) => [styles.tile, { height: tileH }, pressed && styles.tileDown, no && styles.tileNo]}
                      >
                        <Mirror ch={ch} size={low ? 28 : 34} />
                      </Pressable>
                    );
                  })}
                </View>
                {s.flash > 0 && s.note ? (
                  <View pointerEvents="none" style={styles.flash}>
                    <Text style={styles.flashTxt} testID="tc-flash">{s.note.kind === 'wrong' ? i18nT('오자!') : i18nT('놓쳤어요!')}</Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>
          <Text style={[styles.msg, (s.note || printing) && styles.msgStrong]} testID="tc-msg">{msg}</Text>
        </>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="tc-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('활자 {p0}개를 꽂았어요', { p0: result.hits })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          {lines.length ? <Paper lines={lines} size={26} /> : null}
          {result.hits < PASS ? <Text style={styles.msg}>{i18nT('활자 네 개, 한 줄을 다 꽂으면 통과예요. ㅏ는 ㅓ처럼, ㅓ는 ㅏ처럼 보여요. 한 번 더 해 봐요!')}</Text> : null}
          {ready ? <SealButton label={i18nT('한 판 더')} onPress={replay} testID="tc-replay" style={{ marginTop: 8, minWidth: 200 }} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', gap: 8 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 360 },
  small: { fontSize: 13, fontWeight: '700', color: colors.muted },
  callRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  caller: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#3f6f8f', borderWidth: 2, borderColor: '#2b5068', alignItems: 'center', justifyContent: 'center' },
  callerTxt: { fontSize: 14, fontWeight: '800', color: '#ffffff' },
  bubble: { minWidth: 104, paddingHorizontal: 18, paddingVertical: 4, borderRadius: 22, borderBottomLeftRadius: 4, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, alignItems: 'center' },
  bubbleTxt: { fontSize: 38, lineHeight: 48, fontWeight: '800', color: colors.ink },
  barBox: { width: '100%', maxWidth: 360, height: 6, borderRadius: 3, backgroundColor: colors.borderSoft, overflow: 'hidden' },
  bar: { height: 6, backgroundColor: colors.accent },
  table: { flexDirection: 'row', width: '100%', maxWidth: 360, gap: 10 },
  plate: { alignSelf: 'flex-start', alignItems: 'center', gap: 3, padding: 6, borderRadius: 10, borderWidth: 3, borderColor: '#6b4a24', backgroundColor: '#8a6234' },
  plateTxt: { fontSize: 11, color: '#f6e7c8', fontWeight: '700' },
  slot: { borderRadius: 5, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#cfae7a', alignItems: 'center', justifyContent: 'center' },
  slotFull: { borderStyle: 'solid', borderColor: '#8c7440', backgroundColor: '#d8c08a' },
  boxArea: { flex: 1, alignItems: 'center' },
  box: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  tile: { width: '31.5%', borderRadius: 9, borderWidth: 1.5, borderBottomWidth: 5, borderColor: '#9c8248', backgroundColor: '#dcc692', alignItems: 'center', justifyContent: 'center', userSelect: 'none' },
  tileDown: { transform: [{ translateY: 2 }], opacity: 0.85 },
  tileNo: { opacity: 0.3 },
  flash: { position: 'absolute', left: 0, right: 0, top: 34, alignItems: 'center' },
  flashTxt: { fontSize: 40, lineHeight: 52, fontWeight: '800', color: '#ffffff', backgroundColor: '#c2333f', borderRadius: 12, paddingHorizontal: 18, overflow: 'hidden', transform: [{ rotate: '-7deg' }] },
  paper: { flexDirection: 'row-reverse', gap: 14, paddingVertical: 10, paddingHorizontal: 18, backgroundColor: '#fbf3df', borderWidth: 1, borderColor: '#dccba4', borderRadius: 4, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  paperCol: { alignItems: 'center' },
  msg: { minHeight: 38, fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center' },
  msgStrong: { fontSize: 14, fontWeight: '800', color: colors.accentDeep },
  result: { alignItems: 'center', gap: 6 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
});
