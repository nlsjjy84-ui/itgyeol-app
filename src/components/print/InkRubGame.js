import React, { memo, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import { play } from '../../utils/sound';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';
import { COLS, ROWS, WORD_ROWS, NONE, ENOUGH, TOO_MUCH, PASS, STARS, newBoard, sweep, density, flip, printResult, worstFault, smoothAt } from '../../utils/inkRub';
import { starsFor, nextBest, loadBest, saveBest } from '../../utils/bestScore';

// 2026-12-31 「먹 바르고 문질러 찍기」 — 먹솔로 판에 먹을 바르고 종이를 덮은 뒤 마렵(말갈기를 뭉쳐 밀랍을 바른 솔)으로 문질러 찍는다.
// 근거: 한국민족문화대백과 「마렵」(E0080212). 먹이 진하거나 흐린 글자에도 벌이 있었다(실록위키 「인출장」).
// 놀이: 먹 바르기 → 종이 덮기 → 문지르기 → 들추기. 판을 8×5칸으로 나눠 고르게 찍힌 칸의 비율로 별을 준다.
// 소리는 국악기 말고 효과음(tap·shine·fail)만.

const BEST_KEY = 'print.inkRub';
const FINE = 3; // 그림은 칸 하나를 3×3으로 더 잘게 나눠 부드럽게
const PAPER = '#fbf3df';
const SUBS = Array.from({ length: COLS * FINE * ROWS * FINE }, (_, i) => ({ c: i % (COLS * FINE), r: Math.floor(i / (COLS * FINE)) }));

// 판 너비 — 잘게 나눈 조각이 딱 정수 px가 되게 맞춰야 조각 사이에 이음선이 보이지 않는다
const boardWidth = (room) => Math.floor(Math.max(240, Math.min(360, room - 12)) / (COLS * FINE)) * COLS * FINE;

const Sub = memo(({ left, top, size, color, opacity }) => (
  <View style={{ position: 'absolute', left, top, width: size, height: size, backgroundColor: color, opacity }} />
));
/** 칸 값을 부드럽게 이어 덮는 막. look(여러 값) → { color, opacity }. 진하기를 20단계로 끊어, 바뀐 조각만 다시 그린다 */
function Veil({ layers, look, cell }) {
  const size = cell / FINE;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {SUBS.map(({ c, r }, i) => {
        const at = layers.map((v) => smoothAt(v, (c + 0.5) / FINE, (r + 0.5) / FINE));
        const { color, opacity } = look(...at);
        return <Sub key={i} left={c * size} top={r * size} size={size} color={color} opacity={Math.round(opacity * 20) / 20} />;
      })}
    </View>
  );
}

/** 판에 새긴 글자와 테두리. mirror면 거울 글자(판), 아니면 바로 읽히는 글자(찍힌 종이) */
function Carving({ cell, color, mirror }) {
  const size = cell * 2.05;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, mirror && { transform: [{ scaleX: -1 }] }]}>
      <View style={[styles.rim, { borderColor: color }]}>
        {WORD_ROWS.map((w) => (
          <View key={w} style={styles.carveRow}>
            {Array.from(w).map((ch) => <Text key={ch} style={{ fontSize: size, lineHeight: size * 1.12, width: size * 1.12, textAlign: 'center', fontWeight: '800', color }}>{ch}</Text>)}
          </View>
        ))}
      </View>
    </View>
  );
}

// 먹: 많이 바를수록 검게
const inkLook = (ink) => ({ color: '#17120e', opacity: Math.min(0.86, ink * 0.95) });
// 덮은 종이: 문지른 자리는 누렇게 눌리고, 먹이 있으면 뒷면으로 글자가 비친다
const rubLook = (ink, rub) => ({ color: rub > 0.55 ? '#ead9b2' : rub > 0.25 ? '#f1e4c4' : rub > NONE ? '#f6ecd2' : PAPER, opacity: 1 - 0.4 * Math.min(1, rub / ENOUGH) * Math.min(1, ink / ENOUGH) });
// 찍힌 종이: 덜 찍힌 만큼 종이색으로 가린다
const printLook = (ink, rub) => ({ color: PAPER, opacity: 1 - density(ink, rub) });

export default function InkRubGame({ onDone, onReplay }) {
  const [, draw] = useState(0);
  const [phase, setPhase] = useState('ink'); // ink | paper | print
  const [width, setWidth] = useState(336);
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [result, setResult] = useState(null);
  const [ready, setReady] = useState(false);
  const board = useRef(null);
  if (!board.current) board.current = newBoard();
  const last = useRef(null);
  const frame = useRef(null);
  const timer = useRef(null);
  const turn = useRef(new Animated.Value(1)).current; // 종이를 들춰 뒤집는 움직임
  useEffect(() => () => {
    clearTimeout(timer.current);
    cancelAnimationFrame(frame.current);
  }, []);

  const cell = width / COLS;
  const b = board.current;
  const over = b.ink.filter((v) => v > TOO_MUCH).length;
  const inked = b.ink.some((v) => v >= NONE);
  const rubbed = b.rub.some((v) => v >= NONE);

  const stroke = (e) => {
    if (phase === 'print') return;
    const { locationX, locationY } = e.nativeEvent;
    const to = { x: locationX / cell, y: locationY / cell };
    const key = phase === 'ink' ? 'ink' : 'rub';
    const before = board.current.ink.filter((v) => v > TOO_MUCH).length;
    board.current = { ...board.current, [key]: sweep(board.current[key], last.current, to) };
    last.current = to;
    if (key === 'ink' && before === 0 && board.current.ink.some((v) => v > TOO_MUCH)) play('fail');
    // 손가락 신호는 한 화면에 여러 번 올 수 있어, 그리기는 한 번만
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        draw((n) => n + 1);
      });
    }
  };
  const lift = () => { last.current = null; };

  const cover = () => {
    lift();
    setPhase('paper');
  };
  const reveal = () => {
    lift();
    const r = printResult(board.current);
    const nb = nextBest(best, r.percent);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ ...r, stars: starsFor(r.percent, STARS), isNew: nb.isNew });
    setPhase('print');
    turn.setValue(0.05);
    Animated.timing(turn, { toValue: 1, duration: 420, useNativeDriver: false }).start();
    if (r.percent >= PASS) {
      play('shine');
      // 찍힌 종이를 먼저 보여 준 뒤 완성 창으로 — 그 전에 다시 찍으면 완성이 기록되지 않으므로 단추는 뒤에 나온다
      timer.current = setTimeout(() => {
        onDone({ mistakes: Math.round((100 - r.percent) / 10) });
        setReady(true);
      }, 1800);
    } else {
      play('fail');
      setReady(true);
    }
  };
  const again = () => {
    clearTimeout(timer.current);
    board.current = newBoard();
    lift();
    setResult(null);
    setReady(false);
    setPhase('ink');
    onReplay && onReplay();
  };

  const fault = result ? worstFault(result.count) : null;
  const advice = !fault ? i18nT('흠 하나 없이 고르게 찍혔어요!')
    : fault === 'blank' ? i18nT('빈 곳이 있어요. 가장자리까지 먹을 바르고 문질러요')
      : fault === 'faint' ? i18nT('흐린 곳이 있어요. 같은 자리를 두 번쯤 쓸어요')
        : i18nT('번진 곳이 있어요. 먹을 조금 덜 발라요');
  const msg = phase === 'paper' ? i18nT('종이 위를 골고루 문질러요. 문지른 자리만 찍혀요')
    : over > 0 ? i18nT('먹이 진함 — 그 자리는 그만 발라요. 번질 수 있어요')
      : i18nT('손가락으로 목판을 쓸어 먹을 발라요. 두세 번이 알맞아요');

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(boardWidth(e.nativeEvent.layout.width))}>
      <View style={styles.topRow}>
        <Text style={styles.small} testID="ir-step">{phase === 'ink' ? i18nT('① 먹 바르기') : phase === 'paper' ? i18nT('② 문지르기') : i18nT('③ 찍힌 종이')}</Text>
        <Text style={styles.small}>{i18nT('내 최고 {p0}%', { p0: best })}</Text>
      </View>

      {phase === 'print' && result ? (
        <Animated.View style={[styles.sheet, { width, height: cell * ROWS, transform: [{ scaleX: turn }] }]} testID="ir-print">
          <Carving cell={cell} color="#1d1712" />
          <Veil layers={[flip(b.ink), flip(b.rub)]} look={printLook} cell={cell} />
          {result.cells.map((k, i) => (k === 'smudge'
            ? <View key={i} testID="ir-smudge" pointerEvents="none" style={[styles.blot, { left: ((i % COLS) + 0.3) * cell, top: (Math.floor(i / COLS) + 0.3) * cell, width: cell * 0.4, height: cell * 0.4, borderRadius: cell * 0.2, boxShadow: `0px 0px ${Math.round(cell * 0.4)}px ${Math.round(cell * 0.35)}px rgba(29,23,18,0.42)` }]} />
            : null))}
        </Animated.View>
      ) : (
        <View
          style={[styles.board, phase === 'paper' && styles.covered, { width, height: cell * ROWS }]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={stroke}
          onResponderMove={stroke}
          onResponderTerminationRequest={() => false}
          onResponderRelease={lift}
          onResponderTerminate={lift}
          accessibilityLabel={phase === 'ink' ? i18nT('목판') : i18nT('목판을 덮은 종이')}
          testID="ir-board"
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {phase === 'ink' ? (
              <>
                <Carving cell={cell} color="#e6bd84" mirror />
                <Veil layers={[b.ink]} look={inkLook} cell={cell} />
                {b.ink.map((v, i) => (v > TOO_MUCH
                  ? <View key={i} style={[styles.wet, { left: ((i % COLS) + 0.3) * cell, top: (Math.floor(i / COLS) + 0.3) * cell, width: cell * 0.4, height: cell * 0.22, borderRadius: cell * 0.2 }]} />
                  : null))}
              </>
            ) : (
              <>
                <Carving cell={cell} color="#4a4038" mirror />
                <Veil layers={[b.ink, b.rub]} look={rubLook} cell={cell} />
              </>
            )}
          </View>
        </View>
      )}

      {phase !== 'print' ? (
        <>
          <Text style={[styles.msg, phase === 'ink' && over > 0 && styles.msgStrong]} testID="ir-msg">{msg}</Text>
          {phase === 'ink'
            ? <SealButton label={i18nT('종이 덮기')} onPress={cover} disabled={!inked} testID="ir-cover" style={styles.btn} />
            : <SealButton label={i18nT('들추기')} onPress={reveal} disabled={!rubbed} testID="ir-lift" style={styles.btn} />}
        </>
      ) : null}

      {phase === 'print' && result ? (
        <View style={styles.result} testID="ir-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('고르게 찍힌 곳 {p0}%', { p0: result.percent })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : null}
          <Text style={styles.small}>{i18nT('빈 칸 {p0} · 흐림 {p1} · 번짐 {p2}', { p0: result.count.blank, p1: result.count.faint, p2: result.count.smudge })}</Text>
          <Text style={styles.msg}>{advice}</Text>
          {ready ? <SealButton label={i18nT('한 장 더 찍기')} onPress={again} testID="ir-again" style={styles.btn} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', gap: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 360 },
  small: { fontSize: 13, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  board: { borderRadius: 6, backgroundColor: '#a8743c', overflow: 'hidden', userSelect: 'none', touchAction: 'none', cursor: 'pointer', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  covered: { backgroundColor: PAPER },
  sheet: { backgroundColor: PAPER, borderRadius: 3, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  rim: { position: 'absolute', left: 6, right: 6, top: 6, bottom: 6, borderWidth: 3, justifyContent: 'center' },
  carveRow: { flexDirection: 'row', justifyContent: 'center' },
  wet: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.35)' },
  blot: { position: 'absolute', backgroundColor: 'rgba(29,23,18,0.42)' },
  btn: { alignSelf: 'center', minWidth: 220 },
  // 두 줄 자리를 늘 비워 둔다 — 글이 바뀔 때 줄 수가 달라지면 쓸고 있는 판이 밀린다
  msg: { minHeight: 40, fontSize: 13.5, lineHeight: 20, color: colors.muted, textAlign: 'center' },
  msgStrong: { fontWeight: '800', color: colors.accentDeep },
  result: { alignItems: 'center', gap: 5 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 20, fontWeight: '800', color: colors.ink },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
});
