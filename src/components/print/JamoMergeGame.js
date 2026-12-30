import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, PanResponder } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { useTime } from '../../ui/Mission';
import { useRaf } from '../minigames/common';
import { syllableLayout } from '../../data/printing';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import {
  ROWS, OLD_LETTER, BOX_W, BOX_H, LINE_Y, DROP_Y,
  baseOf, stageOf, radiusOf, clampX, wordAt, slotsOf, neededOf, fillSlots, pickNext, dropLimitSec,
  makeBall, stepBalls, mergeTouching, checkOver, guideHolds,
} from '../../utils/jamoMerge';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-30 「글자 키우기」 — 훈민정음 가획(기본 글자에 획을 더해 거센 소리 글자를 만듦)을 「같은 것 둘을 합쳐 키우기」로.
// 근거: 한국민족문화대백과 「가획자」(E0074521). 「자모 배열」 6개(끌어다 넣기 반복)를 대신한다.
// 놀이: 좌우 자리를 정하고 떼면 떨어진다 → 같은 글자 둘이 닿으면 다음 단계 → 낱말의 빈칸이 채워진다.
// 소리는 국악기 말고 효과음(tap·shine·fail)만.

const STARS = [1, 3, 6];
const BEST_KEY = 'print.jamoMerge';
const COOL_SEC = 0.45; // 떨어뜨린 뒤 다음 글자가 나오기까지
const CHEER_SEC = 1.1; // 낱말을 다 채우고 빛나는 시간
const FX_SEC = 0.4;
// 줄(소리 자리)마다 한 색, 단계가 오를수록 진하게
const TONE = {
  ㄱ: ['#8ec5e6', '#3f8fc0'],
  ㄴ: ['#a5d8a8', '#5fb27a', '#2f8351'],
  ㅁ: ['#f8d583', '#f0b33e', '#c98612'],
  ㅅ: ['#f5b3bf', '#e5637c', '#b9455d'],
  ㅇ: ['#cdb9ec', '#a07fd6', '#7450b3'],
};
const toneOf = (ch) => TONE[baseOf(ch)][stageOf(ch)];

function Ball({ ch, x, y, r, k, danger }) {
  // 실제로 돌리면 ㄱ이 ㄴ처럼 보이므로, 구르는 느낌은 살짝 기우는 것으로만
  const tilt = Math.sin(x / r) * 10;
  return (
    <View
      style={[styles.ball, {
        left: (x - r) * k, top: (y - r) * k, width: r * 2 * k, height: r * 2 * k, borderRadius: r * k,
        backgroundColor: toneOf(ch), borderColor: danger ? colors.accentDeep : '#ffffff', transform: [{ rotate: `${tilt.toFixed(1)}deg` }],
      }]}
    >
      <Text style={{ fontSize: r * 1.05 * k, lineHeight: r * 1.3 * k, fontWeight: '800', color: stageOf(ch) === 0 ? '#3b2f2a' : '#ffffff', marginBottom: ch === OLD_LETTER ? r * 0.4 * k : 0 }}>{ch}</Text>
      {ch === OLD_LETTER ? <Text style={styles.oldTag} numberOfLines={1}>{i18nT('옛 글자')}</Text> : null}
    </View>
  );
}

function WordBox({ word, slots, cheer }) {
  return (
    <View style={[styles.wordRow, cheer && styles.wordCheer]}>
      {word.syl.map(([cho, jung, jong], i) => {
        const mine = slots.filter((s) => s.syl === i);
        return (
          <View key={i} style={styles.syl}>
            {syllableLayout({ cho, jung, jong }).map((p, j) => {
              const s = mine[j];
              return (
                <View
                  key={j}
                  testID={baseOf(s.ch) ? `jm-slot-${s.filled ? 'full' : 'empty'}` : undefined}
                  style={[styles.cell, { left: p.x * SYL - CELL / 2, top: p.y * SYL - CELL / 2 }, !s.filled && styles.cellEmpty, s.filled && baseOf(s.ch) && { backgroundColor: toneOf(s.ch) }]}
                >
                  {s.filled ? <Text style={[styles.cellTxt, baseOf(s.ch) && { color: stageOf(s.ch) > 0 ? '#ffffff' : '#3b2f2a' }]}>{s.ch}</Text> : null}
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

export default function JamoMergeGame({ onDone, onReplay }) {
  const { timed } = useTime(); // 「시간 제한 없이」를 고르면 저절로 떨어지지 않는다
  const [, draw] = useState(0);
  const [phase, setPhase] = useState('playing'); // playing | over
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const [canReplay, setCanReplay] = useState(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [boxW, setBoxW] = useState(BOX_W);
  const k = Math.min(1, boxW / BOX_W); // 좁은 휴대폰에서는 통째로 줄인다
  const g = useRef(null);
  const timer = useRef(null);
  const pad = useRef(null);
  const kRef = useRef(k);
  kRef.current = k;

  const fresh = () => {
    const slots = slotsOf(wordAt(0));
    // 첫 판은 ㄴ 두 개가 먼저 — 붙이면 ㄷ이 되는 것을 바로 본다
    const first = best === 0;
    const need = neededOf(slots);
    const held = first ? 'ㄴ' : pickNext(need);
    return {
      balls: [], id: 1, words: 0, slots, held, next: first ? 'ㄴ' : pickNext(need), x: BOX_W / 2,
      cool: 0, wait: 0, cheer: 0, fx: [], guide: first, hold: first, warn: false, press: false,
    };
  };
  if (!g.current) g.current = fresh();

  const end = () => {
    phaseRef.current = 'over';
    const words = g.current.words;
    const nb = nextBest(best, words);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ words, stars: starsFor(words, STARS), isNew: nb.isNew });
    setPhase('over');
    if (words >= STARS[0]) {
      play('shine');
      // 별과 기록을 먼저 보여 준 뒤 완성 창으로 — 그 전에 「한 판 더」를 누르면 완성이 기록되지 않으므로 단추는 뒤에 나온다
      timer.current = setTimeout(() => {
        onDone({ mistakes: 0 });
        setCanReplay(true);
      }, 1800);
    } else {
      play('fail');
      setCanReplay(true);
    }
  };

  const replay = () => {
    g.current = fresh();
    setResult(null);
    setCanReplay(false);
    setPhase('playing');
    onReplay && onReplay();
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const drop = () => {
    const s = g.current;
    if (!s.held || phaseRef.current !== 'playing') return;
    s.balls = [...s.balls, makeBall(s.id, s.held, s.x)];
    s.id += 1;
    s.held = null;
    s.cool = COOL_SEC;
    s.wait = 0;
    s.press = false;
  };
  // 손가락 자리는 누를 때마다 통의 위치를 다시 재서 맞춘다(짧게 톡 눌러도 그 자리에 떨어지게)
  const aim = (e, then) => {
    const px = e.nativeEvent.pageX;
    const go = (left) => {
      const s = g.current;
      s.x = clampX((px - left - 2) / kRef.current, radiusOf(s.held || s.next));
      if (then) then();
    };
    if (pad.current && pad.current.measureInWindow) pad.current.measureInWindow(go);
  };
  const fns = useRef({});
  fns.current = { aim, drop };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => { g.current.press = true; fns.current.aim(e); },
      onPanResponderMove: (e) => fns.current.aim(e),
      // press가 꺼져 있으면(누르는 동안 저절로 떨어졌으면) 다음 글자까지 떨어뜨리지 않는다
      onPanResponderRelease: (e) => { if (g.current.press) fns.current.aim(e, () => fns.current.drop()); },
    })
  ).current;

  useRaf((dt) => {
    if (phaseRef.current !== 'playing') return;
    const s = g.current;
    s.fx = s.fx.map((f) => ({ ...f, t: f.t - dt })).filter((f) => f.t > 0);

    if (!s.held) {
      s.cool -= dt;
      if (s.cool <= 0) {
        s.held = s.next;
        s.next = pickNext(neededOf(s.slots));
        s.x = clampX(s.x, radiusOf(s.held));
      }
    } else if (timed) {
      s.wait += dt;
      if (s.wait >= dropLimitSec(s.words)) drop();
    }

    const m = mergeTouching(stepBalls(s.balls, dt), s.id);
    s.balls = m.balls;
    s.id = m.nextId;
    if (m.merged.length) {
      play('tap');
      s.guide = false;
      s.hold = false;
      m.merged.forEach((b) => s.fx.push({ id: b.id, x: b.x, y: b.y, r: b.r, t: FX_SEC }));
    }

    if (s.hold) s.hold = guideHolds(s.balls);
    if (s.cheer > 0) {
      s.cheer -= dt;
      if (s.cheer <= 0) s.slots = slotsOf(wordAt(s.words));
    } else if (!s.hold) {
      const f = fillSlots(s.slots, s.balls);
      if (f.taken.length) {
        s.slots = f.slots;
        s.balls = f.balls;
        f.taken.forEach((b) => s.fx.push({ id: `f${b.id}`, x: b.x, y: b.y, r: b.r, t: FX_SEC }));
        if (neededOf(s.slots).length === 0) {
          s.words += 1;
          s.cheer = CHEER_SEC;
          play('shine');
        } else {
          play('tap');
        }
      }
    }

    const o = checkOver(s.balls, dt);
    s.balls = o.balls;
    s.warn = o.warn;
    if (o.over) end();
    draw((n) => n + 1);
  }, phase === 'playing');

  const s = g.current;
  const cheering = s.cheer > 0;
  // 빛나는 동안에는 방금 완성한 낱말을 그대로 보여 준다
  const word = wordAt(cheering ? s.words - 1 : s.words);
  const limit = dropLimitSec(s.words);
  const msg = s.warn
    ? i18nT('선을 넘었어요 — 같은 글자를 붙여 낮춰요!')
    : s.guide ? i18nT('같은 글자끼리 붙여 보세요') : i18nT('자리를 정하고 손을 떼면 떨어져요');

  return (
    <View style={styles.wrap} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
      <View style={styles.topRow}>
        <Text style={styles.label}>{cheering ? i18nT('낱말 완성!') : i18nT('오늘의 낱말')} · <Text style={styles.word} testID="jm-word">{word.word}</Text></Text>
        <Text style={styles.small}>{i18nT('완성한 낱말 {p0}개', { p0: s.words })} · {i18nT('내 최고 {p0}개', { p0: best })}</Text>
      </View>
      <WordBox word={word} slots={s.slots} cheer={cheering} />

      {phase === 'playing' ? (
        <>
          <Text style={[styles.msg, s.guide && styles.guide, s.warn && styles.warn]} testID="jm-msg">{msg}</Text>
          <View
            ref={pad}
            {...pan.panHandlers}
            testID="jm-box"
            accessibilityLabel={i18nT('글자 통')}
            style={[styles.box, { width: BOX_W * k + 4, height: BOX_H * k + 4 }]}
          >
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[styles.line, { top: LINE_Y * k }, s.warn && { borderColor: colors.accentDeep }]} />
              <View style={styles.nextBox}>
                <Text style={styles.nextTxt}>{i18nT('다음 글자')}</Text>
                <Text style={styles.nextCh}>{s.next}</Text>
              </View>
              {s.held ? (
                <>
                  <View style={[styles.guideLine, { left: s.x * k - 0.5, top: DROP_Y * k, height: (BOX_H - DROP_Y) * k }]} />
                  <Ball ch={s.held} x={s.x} y={DROP_Y} r={radiusOf(s.held)} k={k} />
                </>
              ) : null}
              {s.balls.map((b) => <Ball key={b.id} ch={b.ch} x={b.x} y={b.y} r={b.r} k={k} danger={b.over > 0.6} />)}
              {s.fx.map((f) => {
                const u = 1 - f.t / FX_SEC;
                const r = f.r * (1 + u * 0.7) * k;
                return <View key={f.id} style={[styles.ring, { left: f.x * k - r, top: f.y * k - r, width: r * 2, height: r * 2, borderRadius: r, opacity: 1 - u }]} />;
              })}
            </View>
            {/* 시험이 읽는 상태(화면에는 안 보임) */}
            <Text style={styles.hidden} testID="jm-state">
              {JSON.stringify({ held: s.held, next: s.next, need: neededOf(s.slots), words: s.words, balls: s.balls.map((b) => [b.ch, Math.round(b.x), Math.round(b.y)]) })}
            </Text>
          </View>
          {timed ? (
            <View style={styles.barBox}>
              <View style={[styles.bar, { width: `${Math.max(0, 100 - (s.wait / limit) * 100)}%` }]} />
            </View>
          ) : null}
          <View style={styles.rows}>
            {ROWS.map((r) => <Text key={r[0]} style={styles.rowTxt}>{r.join('→')}</Text>)}
          </View>
        </>
      ) : null}

      {phase === 'over' && result ? (
        <View style={styles.result} testID="jm-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('낱말 {p0}개를 완성했어요', { p0: result.words })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          {result.words === 0 ? <Text style={styles.msg}>{i18nT('통이 가득 찼어요. 같은 글자끼리 붙이면 자리가 생겨요. 한 번 더 해 봐요!')}</Text> : null}
          {canReplay ? <SealButton label={i18nT('한 판 더')} onPress={replay} testID="jm-replay" style={{ marginTop: 8, minWidth: 200 }} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const SYL = 62;
const CELL = 21;
const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', gap: 8 },
  topRow: { alignItems: 'center', gap: 2 },
  label: { fontSize: 14, fontWeight: '700', color: colors.muted },
  word: { fontSize: 20, fontWeight: '800', color: colors.ink },
  small: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
  wordRow: { flexDirection: 'row', justifyContent: 'center', gap: 4, padding: 4, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  wordCheer: { backgroundColor: colors.honey || colors.accentSoft, borderColor: colors.hwang, shadowColor: colors.hwang, shadowOpacity: 0.9, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 8, transform: [{ scale: 1.06 }] },
  syl: { width: SYL, height: SYL, borderRadius: 12, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.border },
  cell: { position: 'absolute', width: CELL, height: CELL, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  cellEmpty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.accent },
  cellTxt: { fontSize: 17, lineHeight: 20, fontWeight: '800', color: colors.ink },
  msg: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  guide: { fontSize: 16, fontWeight: '800', color: colors.accentDeep },
  warn: { fontWeight: '800', color: colors.accentDeep },
  box: { borderWidth: 2, borderTopWidth: 0, borderColor: colors.border, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, backgroundColor: colors.paper, overflow: 'hidden', userSelect: 'none', touchAction: 'none', cursor: 'pointer' },
  line: { position: 'absolute', left: 0, right: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.fiber },
  guideLine: { position: 'absolute', width: 1, backgroundColor: colors.border },
  nextBox: { position: 'absolute', right: 6, top: 2, alignItems: 'center', opacity: 0.8 },
  nextTxt: { fontSize: 10, color: colors.muted, fontWeight: '700' },
  nextCh: { fontSize: 17, lineHeight: 20, color: colors.ink, fontWeight: '800' },
  ball: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  oldTag: { position: 'absolute', bottom: 2, fontSize: 9, lineHeight: 11, color: '#3b2f2a', backgroundColor: '#fff8ef', borderRadius: 5, paddingHorizontal: 3, overflow: 'hidden' },
  ring: { position: 'absolute', borderWidth: 4, borderColor: colors.hwang },
  hidden: { display: 'none' },
  barBox: { width: '70%', height: 6, borderRadius: 3, backgroundColor: colors.borderSoft, overflow: 'hidden' },
  bar: { height: 6, backgroundColor: colors.accent },
  rows: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12, rowGap: 2 },
  rowTxt: { fontSize: 12.5, color: colors.muted, fontWeight: '700' },
  result: { alignItems: 'center', gap: 4 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
});
