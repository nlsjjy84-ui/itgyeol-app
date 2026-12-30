import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, useWindowDimensions } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { useTime } from '../../ui/Mission';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import { OLD_LETTER } from '../../utils/jamoMerge';
import {
  STROKE, DOT, ERASE, WORDS, LIMIT_SEC, STARS, PASS_WORDS,
  blocksOf, textOf, press, lastChange, onTrack, hintKey, shouldHint, starsForErases,
} from '../../utils/sejongKeys';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-30 「세종의 글자판」 — 기본 자음 + 「획 더하기」, 모음 · ㅡ ㅣ 만으로 낱말을 친다(옛 휴대폰 「천지인」 자판의 원리).
// 근거: 한국민족문화대백과 「가획자」(E0074521), 훈민정음 제자 원리(하늘·땅·사람).
// 소리는 국악기 말고 효과음(tap·shine·fail)만.

const BEST_KEY = 'print.sejongKeys';
const TICK_MS = 100;
const CHEER_SEC = 1; // 낱말을 다 치고 빛나는 시간 — 이동안 시계는 멈춘다
const FREE_MAX = 20; // 「내 이름 쳐 보기」 글자 수
const ROWS = [
  ['ㄱ', 'ㄴ', 'ㅁ'],
  ['ㅅ', 'ㅇ', 'ㄹ'],
  [STROKE, ERASE],
  [DOT, 'ㅡ', 'ㅣ'],
];
const LOW_PX = 740; // 이보다 낮은 화면에서는 칸과 단추를 줄여 큰 글자와 글자판이 함께 보이게
const SKY = { [DOT]: '하늘', ㅡ: '땅', ㅣ: '사람' };

/** 글자 그리기 — ·(하늘)은 글꼴마다 크기가 달라 동그라미로 직접 그린다 */
function Glyph({ text, size, color }) {
  return (
    <View style={styles.glyph}>
      {Array.from(text).map((ch, i) => (ch === DOT
        ? <View key={i} style={{ width: size * 0.3, height: size * 0.3, borderRadius: size * 0.15, backgroundColor: color, marginHorizontal: size * 0.05 }} />
        : <Text key={i} style={{ fontSize: size, lineHeight: size * 1.25, fontWeight: '800', color }}>{ch}</Text>))}
    </View>
  );
}

function Key({ id, onKey, hint, low }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!hint) return undefined;
    pulse.setValue(1);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.25, duration: 420, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 1, duration: 420, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [hint, pulse]);
  const word = id === STROKE ? i18nT('획 더하기') : id === ERASE ? i18nT('지우기') : null;
  return (
    <Pressable
      testID={`sk-key-${id}`}
      accessibilityRole="button"
      accessibilityLabel={word || (id === DOT ? i18nT('하늘') : id)}
      onPress={() => onKey(id)}
      style={({ pressed }) => [
        styles.key, low && styles.keyLow, SKY[id] && styles.keyVowel, id === STROKE && styles.keyStroke, id === ERASE && styles.keyErase, pressed && styles.keyDown,
      ]}
    >
      {hint ? <Animated.View pointerEvents="none" testID="sk-glow" style={[styles.glow, { opacity: pulse }]} /> : null}
      {word ? <Text style={[styles.keyWord, id === STROKE && { color: '#ffffff' }]}>{word}</Text> : <Glyph text={id} size={27} color="#3b2f2a" />}
      {SKY[id] ? <Text style={styles.keySub}>{i18nT(SKY[id])}</Text> : null}
    </Pressable>
  );
}

function Pad({ onKey, hint }) {
  const low = useWindowDimensions().height < LOW_PX;
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row[0]} style={styles.padRow}>
          {row.map((id) => <Key key={id} id={id} onKey={onKey} hint={hint === id} low={low} />)}
        </View>
      ))}
    </View>
  );
}

/** 지금까지 친 글자를 크게 — 단추를 누를 때마다 마지막 글자가 톡 튀고, 무엇이 합쳐졌는지 아래에 보인다 */
function Screen({ keys, slots, width, cheer }) {
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!keys.length) return;
    pop.setValue(0.72);
    Animated.spring(pop, { toValue: 1, useNativeDriver: false, speed: 24, bounciness: 12 }).start();
  }, [keys, pop]);
  const low = useWindowDimensions().height < LOW_PX;
  const blocks = blocksOf(keys);
  const size = Math.max(34, Math.min(low ? 64 : 92, (width - 40) / (Math.max(slots, Math.min(6, blocks.length)) * 1.08)));
  const change = lastChange(keys);
  const old = blocks.length > 0 && blocks[blocks.length - 1] === OLD_LETTER;
  return (
    <View style={[styles.screen, low && styles.screenLow, cheer && styles.screenCheer]}>
      <View style={[styles.screenRow, low && styles.screenRowLow]} testID="sk-text" accessibilityLabel={blocks.join('')}>
        {blocks.map((b, i) => {
          const last = i === blocks.length - 1;
          return (
            <Animated.View key={i} style={last && { transform: [{ scale: pop }] }}>
              <Glyph text={b} size={size} color={last && !cheer ? colors.accentDeep : colors.ink} />
            </Animated.View>
          );
        })}
        {blocks.length === 0 ? <View style={[styles.caret, { height: size }]} /> : null}
      </View>
      <View style={styles.change} testID="sk-change">
        {change ? (
          <>
            <Glyph text={change[0]} size={18} color={colors.muted} />
            <Text style={styles.op}>+</Text>
            {change[1] === STROKE ? <Text style={styles.op}>{i18nT('획')}</Text> : <Glyph text={change[1]} size={18} color={colors.muted} />}
            <Text style={styles.op}>=</Text>
            <Glyph text={change[2]} size={20} color={colors.accentDeep} />
          </>
        ) : null}
        {old ? <Text style={styles.oldTag} testID="sk-old">{i18nT('옛 글자')}</Text> : null}
      </View>
    </View>
  );
}

/** 끝난 뒤 자유롭게 치는 칸 — 점수도 저장도 없다 */
function NameBox({ width, onReplay }) {
  const [keys, setKeys] = useState([]);
  const onKey = (id) => {
    const r = press(keys, id);
    if (!r.ok || blocksOf(r.keys).length > FREE_MAX) { play('fail'); return; }
    play('tap');
    setKeys(r.keys);
  };
  return (
    <View style={styles.wrap} testID="sk-free">
      <Text style={styles.word}>{i18nT('내 이름 쳐 보기')}</Text>
      <Screen keys={keys} slots={3} width={width} />
      <Pad onKey={onKey} />
      <Text style={styles.msg}>{i18nT('된소리(ㄲ·ㄸ·ㅃ·ㅆ·ㅉ)는 이 글자판에 없어요.')}</Text>
      <SealButton small variant="paper" label={i18nT('한 판 더')} onPress={onReplay} testID="sk-replay" style={{ alignSelf: 'center', minWidth: 160 }} />
    </View>
  );
}

const fresh = () => ({ keys: [], wordNo: 0, words: 0, idle: 0, cheer: 0, left: LIMIT_SEC, erases: 0, stuck: false });

export default function SejongKeysGame({ onDone, onReplay }) {
  const { timed } = useTime();
  const [, draw] = useState(0);
  const [phase, setPhase] = useState('playing'); // playing | over | free
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const [ready, setReady] = useState(false); // 완성 창이 뜬 뒤에야 「한 판 더」·「내 이름 쳐 보기」
  const [width, setWidth] = useState(360);
  const g = useRef(null);
  if (!g.current) g.current = fresh();
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const end = () => {
    const { words, erases } = g.current;
    // 「내 최고 기록」은 시간 제한이 있을 때만(없으면 누구나 여섯 개라 견줄 것이 없다)
    const nb = nextBest(best, words);
    const isNew = timed && nb.isNew;
    if (isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ words, erases, isNew, stars: timed ? starsFor(words, STARS) : starsForErases(erases) });
    setPhase('over');
    if (words >= PASS_WORDS) {
      play('shine');
      // 별과 기록을 먼저 보여 준 뒤 완성 창으로 — 그 전에 「한 판 더」를 누르면 완성이 기록되지 않으므로 단추는 뒤에 나온다
      timer.current = setTimeout(() => {
        onDone({ mistakes: erases });
        setReady(true);
      }, 1800);
    } else {
      play('fail');
      setReady(true);
    }
  };

  const tick = useRef(null);
  tick.current = (dt) => {
    const s = g.current;
    if (s.cheer > 0) {
      s.cheer -= dt;
      if (s.cheer > 0) return;
      if (s.words >= WORDS.length) { end(); return; }
      s.wordNo += 1;
      s.keys = [];
      s.idle = 0;
    } else {
      s.idle += dt;
      if (timed) {
        s.left -= dt;
        if (s.left <= 0) { end(); return; }
      }
    }
    draw((n) => n + 1);
  };
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      // 다른 앱에 다녀온 동안은 시간이 흐르지 않게(한 번에 0.5초까지만)
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      tick.current(dt);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [phase]);

  const onKey = (id) => {
    const s = g.current;
    if (phase !== 'playing' || s.cheer > 0) return;
    const word = WORDS[s.wordNo];
    const r = press(s.keys, id);
    s.stuck = !r.ok && id === STROKE;
    s.idle = 0;
    if (r.ok) {
      s.keys = r.keys;
      if (id === ERASE) s.erases += 1;
    }
    if (textOf(s.keys) === word) {
      s.words += 1;
      s.cheer = CHEER_SEC;
      play('shine');
    } else {
      play(r.ok && (id === ERASE || onTrack(word, s.keys)) ? 'tap' : 'fail');
    }
    draw((n) => n + 1);
  };

  const replay = () => {
    clearTimeout(timer.current);
    g.current = fresh();
    setResult(null);
    setReady(false);
    setPhase('playing');
    onReplay && onReplay();
  };

  const s = g.current;
  const word = WORDS[s.wordNo];
  const cheering = s.cheer > 0;
  const wrong = !onTrack(word, s.keys);
  const hint = !cheering && shouldHint({ wordNo: s.wordNo, word, keys: s.keys, idleSec: s.idle }) ? hintKey(word, s.keys) : null;
  const msg = cheering ? i18nT('낱말 완성!')
    : wrong ? i18nT('다른 글자가 됐어요 — 「지우기」로 하나씩 되돌려요')
      : s.stuck ? i18nT('여기에는 더할 획이 없어요')
        : s.wordNo === 0 ? i18nT('반짝이는 단추를 차례로 눌러 보세요') : i18nT('획을 더하고 · ㅡ ㅣ을 합해 낱말을 쳐요');

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {phase === 'playing' ? (
        <>
          <View style={styles.topRow}>
            <Text style={styles.small}>{i18nT('낱말')} {s.wordNo + 1}/{WORDS.length}</Text>
            <Text style={styles.word} testID="sk-word">{word}</Text>
            <Text style={[styles.small, { textAlign: 'right' }]} testID="sk-side">
              {timed ? i18nT('⏱ {p0}초', { p0: Math.max(0, Math.ceil(s.left)) }) : i18nT('지우기 {p0}번', { p0: s.erases })}
            </Text>
          </View>
          {timed ? (
            <View style={styles.barBox}>
              <View style={[styles.bar, { width: `${Math.max(0, (s.left / LIMIT_SEC) * 100)}%` }]} />
            </View>
          ) : null}
          <Screen keys={s.keys} slots={word.length} width={width} cheer={cheering} />
          <Text style={[styles.msg, (wrong || s.wordNo === 0 || cheering) && styles.msgStrong]} testID="sk-msg">{msg}</Text>
          <Pad onKey={onKey} hint={hint} />
          {timed ? <Text style={styles.small}>{i18nT('내 최고 {p0}개', { p0: best })}</Text> : null}
        </>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="sk-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('낱말 {p0}개를 완성했어요', { p0: result.words })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <Text style={styles.msg}>{timed ? i18nT('내 최고 {p0}개', { p0: best }) : i18nT('지우기 {p0}번', { p0: result.erases })}</Text>
          {result.words < PASS_WORDS ? <Text style={styles.msg}>{i18nT('낱말 두 개를 치면 통과예요. 멈춰 있으면 다음 단추가 반짝여요. 한 번 더 해 봐요!')}</Text> : null}
          {ready ? (
            <>
              <SealButton label={i18nT('내 이름 쳐 보기')} onPress={() => setPhase('free')} testID="sk-name" style={{ marginTop: 8, minWidth: 220 }} />
              <SealButton variant="paper" label={i18nT('한 판 더')} onPress={replay} testID="sk-replay" style={{ minWidth: 220 }} />
            </>
          ) : null}
        </View>
      ) : null}

      {phase === 'free' ? <NameBox width={width} onReplay={replay} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 360 },
  small: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.muted },
  word: { fontSize: 28, lineHeight: 36, fontWeight: '800', color: colors.ink },
  barBox: { width: '100%', maxWidth: 360, height: 6, borderRadius: 3, backgroundColor: colors.borderSoft, overflow: 'hidden' },
  bar: { height: 6, backgroundColor: colors.accent },
  screen: { width: '100%', maxWidth: 420, minHeight: 156, borderRadius: 18, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 8 },
  screenLow: { minHeight: 116, paddingVertical: 2 },
  screenCheer: { backgroundColor: colors.honey || colors.accentSoft, borderColor: colors.hwang },
  screenRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', minHeight: 112 },
  screenRowLow: { minHeight: 82 },
  glyph: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  caret: { width: 3, borderRadius: 2, backgroundColor: colors.border },
  change: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 26 },
  op: { fontSize: 15, fontWeight: '700', color: colors.muted },
  oldTag: { fontSize: 12, lineHeight: 18, fontWeight: '700', color: '#3b2f2a', backgroundColor: '#fde7b0', borderRadius: 7, paddingHorizontal: 7, overflow: 'hidden' },
  msg: { fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center' },
  msgStrong: { fontSize: 14.5, fontWeight: '800', color: colors.accentDeep },
  pad: { width: '100%', maxWidth: 360, gap: 7 },
  padRow: { flexDirection: 'row', gap: 7 },
  key: { flex: 1, height: 54, borderRadius: 14, borderWidth: 1.5, borderBottomWidth: 4, borderColor: '#d9c9b8', backgroundColor: '#fffbf3', alignItems: 'center', justifyContent: 'center', userSelect: 'none' },
  keyLow: { height: 45 },
  keyVowel: { backgroundColor: '#dff0f8', borderColor: '#a9cfe2' },
  keyStroke: { flex: 2, backgroundColor: '#b9455d', borderColor: '#8e3044' },
  keyErase: { backgroundColor: '#efe6dc' },
  keyDown: { transform: [{ translateY: 2 }], opacity: 0.85 },
  keyWord: { fontSize: 16, fontWeight: '800', color: '#3b2f2a', textAlign: 'center' },
  keySub: { position: 'absolute', right: 8, bottom: 3, fontSize: 10.5, color: '#5d7480', fontWeight: '700' },
  glow: { position: 'absolute', left: -5, right: -5, top: -5, bottom: -7, borderRadius: 18, borderWidth: 5, borderColor: '#f0b33e', backgroundColor: 'rgba(240,179,62,0.42)' },
  result: { alignItems: 'center', gap: 6 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
});
