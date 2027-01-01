import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Text from '../../ui/Text';
import { colors } from '../../theme';
import { IS_TOUCH } from '../../utils/touchText';
import { STICK_R, STILL, IDLE_PAD, buttonSpots, buttonOfKey, isMoveKey, isPadKey, keysVector, newlyDown, padVector, routeTouches } from '../../utils/gamePad';

// 조이스틱 + 버튼 세 개 — 여러 판에서 함께 쓰는 조작 부품 (2027-01-01)
//   터치: 왼쪽 절반 아무 데나 누르면 그 자리에 조이스틱, 오른쪽 아래에 큰 A · 작은 B · 작은 C
//   자판: W A S D(또는 방향키) = 이동, Enter = A, Shift = B, Space = C
//
// 쓰는 법:
//   const pad = useRef(null);            // pad.current.read() → { x, y, mag, hold, pressed }
//   <GamePad ref={pad} enabled labels={{ A: '진 펼치기', B: '진 바꾸기', C: '모여!' }}>놀이판</GamePad>
// 놀이판(children)은 누름을 받지 않는다 — 손가락이 닿은 그림이 사라져도 조작이 끊기지 않게, 모든 터치를 이 부품이 받는다.
//
// 버튼을 Pressable로 따로 두지 않는 까닭: React Native는 한 번에 한 부품만 터치를 맡아서, 조이스틱을 끄는 동안
// 다른 버튼이 눌리지 않는다. 그래서 전체가 한 번에 받고, 어느 손가락이 무엇을 맡는지는 routeTouches가 나눈다.

export const DECK_H = 136; // 놀이판 아래 버튼 자리 높이 — 버튼이 놀이판을 가리지 않는다
const KNOB = 44;
const KEY_NAME = { A: 'Enter', B: 'Shift', C: 'Space' };
const isWeb = Platform.OS === 'web';

export default function GamePad({ ref, children, enabled = true, labels, style }) {
  const box = useRef(null);
  const size = useRef({ w: 0, h: 0 });
  const origin = useRef({ x: 0, y: 0 });
  const pad = useRef(IDLE_PAD);
  const keys = useRef(new Set());
  const queue = useRef([]); // 아직 읽어 가지 않은 「새로 눌림」 — 아주 짧게 눌러도 놓치지 않게
  const [shown, setShown] = useState(IDLE_PAD);
  const [keyDown, setKeyDown] = useState({});
  const [dim, setDim] = useState({ w: 0, h: 0 });

  const heldByKey = () => {
    const out = {};
    keys.current.forEach((c) => {
      const b = buttonOfKey(c);
      if (b) out[b] = true;
    });
    return out;
  };

  const clear = useCallback(() => {
    pad.current = IDLE_PAD;
    keys.current.clear();
    queue.current = [];
    setShown(IDLE_PAD);
    setKeyDown({});
  }, []);

  React.useImperativeHandle(ref, () => ({
    read() {
      const byKey = keysVector(keys.current);
      const v = byKey.mag > 0 ? byKey : padVector(pad.current);
      const pressed = queue.current;
      queue.current = [];
      return { ...(v || STILL), hold: 'A' in pad.current.held || 'A' in heldByKey(), pressed };
    },
    clear,
  }), [clear]);

  // ── 터치(마우스도 같은 길로 온다) ──
  const measure = () => {
    const el = box.current;
    if (!el) return;
    if (isWeb && el.getBoundingClientRect) {
      const r = el.getBoundingClientRect();
      origin.current = { x: r.left + (window.scrollX || 0), y: r.top + (window.scrollY || 0) };
    } else if (el.measureInWindow) {
      el.measureInWindow((x, y) => { origin.current = { x, y }; });
    }
  };
  const feed = (type) => (e) => {
    if (!enabled) return;
    const local = (list) => Array.from(list || []).map((t) => ({ id: t.identifier, x: t.pageX - origin.current.x, y: t.pageY - origin.current.y }));
    const n = e.nativeEvent;
    const before = pad.current;
    const after = routeTouches(before, { type, touches: local(n.touches), changed: local(n.changedTouches) }, size.current);
    pad.current = after;
    queue.current.push(...newlyDown(before.held, after.held));
    setShown(after);
  };
  const letGo = () => {
    pad.current = IDLE_PAD;
    setShown(IDLE_PAD);
  };

  // ── 자판(웹) ──
  useEffect(() => {
    if (!isWeb || !enabled || typeof window === 'undefined') return undefined;
    let tabbed = false; // Tab으로 단추에 간 사람은 Enter·Space로 그 단추를 누를 수 있어야 한다
    const typing = (el) => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '') || el.isContentEditable);
    const down = (e) => {
      if (e.code === 'Tab') tabbed = true;
      if (!isPadKey(e.code) || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (tabbed && !isMoveKey(e.code) && e.target !== document.body) return;
      e.preventDefault(); // Space·방향키가 화면을 내리지 않게
      e.stopPropagation(); // 전에 눌러 둔 단추가 Enter로 또 눌리지 않게
      if (e.repeat || keys.current.has(e.code)) return;
      const b = buttonOfKey(e.code);
      const already = b && (b in heldByKey() || b in pad.current.held);
      keys.current.add(e.code);
      if (b && !already) queue.current.push(b);
      if (b) setKeyDown(heldByKey());
    };
    const up = (e) => {
      if (!keys.current.delete(e.code)) return;
      e.preventDefault();
      e.stopPropagation();
      setKeyDown(heldByKey());
    };
    const click = () => { tabbed = false; };
    const hide = () => document.hidden && clear();
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('pointerdown', click, true);
    window.addEventListener('blur', clear); // 다른 창으로 가면 떼는 신호가 오지 않는다 — 눌린 채 남지 않게
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('pointerdown', click, true);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', hide);
      clear();
    };
  }, [enabled, clear]);

  // 오래 누르고 있을 때 「길게 누르기 메뉴」가 뜨지 않게(키오스크·안드로이드)
  useEffect(() => {
    const el = box.current;
    if (!isWeb || !el || !el.addEventListener) return undefined;
    const no = (e) => e.preventDefault();
    el.addEventListener('contextmenu', no);
    return () => el.removeEventListener('contextmenu', no);
  }, []);

  const spots = useMemo(() => buttonSpots(dim.w, dim.h), [dim]);
  const s = shown.stick;
  const v = padVector(shown);
  const reach = s ? Math.min(STICK_R, Math.hypot(s.x - s.ox, s.y - s.oy)) : 0;

  return (
    <View
      ref={box}
      testID="gp-pad"
      style={[styles.pad, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        size.current = { w: width, h: height };
        setDim({ w: width, h: height });
        measure();
      }}
      onStartShouldSetResponder={() => enabled}
      onMoveShouldSetResponder={() => false}
      onResponderTerminationRequest={() => false}
      onResponderGrant={() => {
        measure();
        return true; // 네이티브 스크롤도 끌기를 가로채지 않게
      }}
      onResponderStart={feed('start')}
      onResponderMove={feed('move')}
      onResponderEnd={feed('end')}
      onResponderRelease={letGo}
      onResponderTerminate={letGo}
    >
      <View pointerEvents="none">{children}</View>
      <View pointerEvents="none" style={styles.deck} />
      {dim.w ? ['A', 'B', 'C'].map((k) => {
        const b = spots[k];
        const on = k in shown.held || k in keyDown;
        return (
          <View
            key={k}
            pointerEvents="none"
            testID={`gp-${k}`}
            accessibilityRole="button"
            accessibilityLabel={labels ? labels[k] : k}
            style={[styles.btn, styles[k], { left: b.x - b.r, top: b.y - b.r, width: b.r * 2, height: b.r * 2, borderRadius: b.r }, on && styles.on]}
          >
            <Text style={[styles.letter, k === 'A' && styles.letterA]}>{k}</Text>
            {labels ? <Text style={[styles.label, k === 'A' && styles.labelA]} numberOfLines={k === 'A' ? 2 : 1} adjustsFontSizeToFit>{labels[k]}</Text> : null}
            {!IS_TOUCH ? <Text style={styles.key}>{KEY_NAME[k]}</Text> : null}
          </View>
        );
      }) : null}
      {s ? (
        <View pointerEvents="none" testID="gp-stick" style={[styles.base, { left: s.ox - STICK_R, top: s.oy - STICK_R }]}>
          <View style={[styles.knob, { left: STICK_R - KNOB / 2 - 2 + v.x * reach, top: STICK_R - KNOB / 2 - 2 + v.y * reach }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { alignSelf: 'stretch', position: 'relative', userSelect: 'none', touchAction: 'none', WebkitTouchCallout: 'none' },
  deck: { height: DECK_H },
  btn: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: '#fff', paddingHorizontal: 3, shadowColor: '#3b2f2a', shadowOpacity: 0.25, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  A: { backgroundColor: '#c9435d' },
  B: { backgroundColor: '#2f78a3' },
  C: { backgroundColor: '#8f6212' },
  on: { transform: [{ scale: 0.92 }], borderColor: colors.hwang, shadowOpacity: 0 },
  letter: { fontSize: 15, lineHeight: 18, color: '#fff', fontWeight: '800' },
  letterA: { fontSize: 24, lineHeight: 27 },
  label: { fontSize: 9.5, lineHeight: 12, color: '#fff', fontWeight: '700', textAlign: 'center' },
  labelA: { fontSize: 12, lineHeight: 14 },
  key: { fontSize: 9, lineHeight: 11, color: 'rgba(255,255,255,0.85)' },
  base: { position: 'absolute', width: STICK_R * 2, height: STICK_R * 2, borderRadius: STICK_R, borderWidth: 2, borderColor: 'rgba(59,47,42,0.45)', backgroundColor: 'rgba(255,255,255,0.35)' },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: 'rgba(59,47,42,0.6)', borderWidth: 2, borderColor: '#fff' },
});
