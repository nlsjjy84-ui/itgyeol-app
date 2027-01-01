// 조이스틱 + 버튼 공통 부품 — 방향·세기 · 자판 · 손가락 나누기
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STICK_R, DEAD, stickVector, keysVector, buttonOfKey, isMoveKey, isPadKey, buttonSpots, buttonAt, routeTouches, padVector, newlyDown, IDLE_PAD,
} from '../src/utils/gamePad.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('조이스틱: 가운데 12%는 움직이지 않고, 바로 밖부터 서서히 커진다', () => {
  assert.equal(DEAD, 0.12);
  assert.equal(stickVector(0, 0).mag, 0);
  assert.equal(stickVector(STICK_R * 0.119, 0).mag, 0);
  const just = stickVector(STICK_R * 0.13, 0);
  assert.ok(just.mag > 0 && just.mag < 0.03, '죽은 구간을 지나자마자 튀지 않는다');
  near(stickVector(STICK_R * 0.56, 0).mag, 0.5);
});

test('조이스틱: 끝까지 끌면 세기 1, 더 끌어도 1. 방향은 늘 길이 1', () => {
  near(stickVector(0, STICK_R).mag, 1);
  const v = stickVector(-300, -400);
  assert.equal(v.mag, 1);
  near(v.x, -0.6);
  near(v.y, -0.8);
});

test('자판: W A S D와 방향키가 같은 방향, 대각선은 길이 1', () => {
  assert.deepEqual(keysVector(['KeyW']), { x: 0, y: -1, mag: 1 });
  assert.deepEqual(keysVector(['ArrowLeft']), { x: -1, y: 0, mag: 1 });
  assert.deepEqual(keysVector(new Set(['KeyS'])), { x: 0, y: 1, mag: 1 });
  assert.deepEqual(keysVector(['KeyD']), keysVector(['ArrowRight']));
  const d = keysVector(['KeyW', 'KeyD']);
  near(Math.hypot(d.x, d.y), 1);
  near(d.x, Math.SQRT1_2);
  near(d.y, -Math.SQRT1_2);
});

test('자판: 같은 쪽 키 둘은 한 번, 반대쪽은 서로 지우고, 버튼 키는 방향이 아니다', () => {
  assert.deepEqual(keysVector(['KeyW', 'ArrowUp']), { x: 0, y: -1, mag: 1 });
  assert.equal(keysVector(['KeyA', 'KeyD']).mag, 0);
  assert.deepEqual(keysVector(['KeyW', 'ArrowUp', 'KeyD']), keysVector(['KeyW', 'KeyD']), '겹쳐 눌러도 대각선이 기울지 않는다');
  assert.deepEqual(keysVector(['KeyA', 'ArrowLeft', 'KeyS']), keysVector(['KeyA', 'KeyS']));
  assert.equal(keysVector(['Enter', 'Space']).mag, 0);
  assert.equal(keysVector([]).mag, 0);
});

test('자판: Enter=A, Shift=B, Space=C. 다른 키는 건드리지 않는다', () => {
  assert.deepEqual(['Enter', 'NumpadEnter', 'ShiftLeft', 'ShiftRight', 'Space'].map(buttonOfKey), ['A', 'A', 'B', 'B', 'C']);
  for (const k of ['Tab', 'KeyQ', 'F5', 'toString']) {
    assert.equal(buttonOfKey(k), null, k);
    assert.equal(isMoveKey(k), false, k);
    assert.equal(isPadKey(k), false, k);
  }
  for (const k of ['Space', 'ArrowDown', 'KeyW']) assert.ok(isPadKey(k), k);
});

const L = { w: 358, h: 480 };
const S = buttonSpots(L.w, L.h);
const T = (id, x, y) => ({ id, x, y });
const start = (pad, touch, others = []) => routeTouches(pad, { type: 'start', touches: [...others, touch], changed: [touch] }, L);

test('버튼 자리: 셋이 겹치지 않고, 패드 안 오른쪽 아래에 있고, A가 가장 크다', () => {
  for (const w of [288, 358, 460]) {
    const s = buttonSpots(w, 480);
    for (const k of ['A', 'B', 'C']) {
      assert.ok(s[k].x + s[k].r <= w && s[k].y + s[k].r <= 480, k);
      assert.ok(s[k].x > w / 2, `${k}는 오른쪽 절반`);
      assert.equal(buttonAt(s[k].x, s[k].y, s), k);
    }
    for (const [a, b] of [['A', 'B'], ['A', 'C'], ['B', 'C']]) assert.ok(Math.hypot(s[a].x - s[b].x, s[a].y - s[b].y) >= s[a].r + s[b].r, a + b);
    assert.ok(s.A.r > s.B.r && s.A.r > s.C.r);
  }
  assert.equal(buttonAt(20, 20, S), null);
});

test('왼쪽 절반 아무 데나 누르면 그 자리에 조이스틱, 떼면 사라진다', () => {
  let p = start(IDLE_PAD, T(0, 60, 130));
  assert.deepEqual([p.stick.ox, p.stick.oy], [60, 130]);
  assert.equal(padVector(p).mag, 0, '누르기만 해서는 안 움직인다');
  p = routeTouches(p, { type: 'move', touches: [T(0, 60 + STICK_R, 130)], changed: [T(0, 60 + STICK_R, 130)] }, L);
  assert.deepEqual(padVector(p), { x: 1, y: 0, mag: 1 });
  p = routeTouches(p, { type: 'end', touches: [], changed: [T(0, 106, 130)] }, L);
  assert.equal(p.stick, null);
  assert.equal(padVector(p).mag, 0);
});

test('오른쪽 절반의 빈 곳과 패드 밖은 아무 일도 하지 않는다', () => {
  for (const t of [T(0, 300, 100), T(0, -5, 100), T(0, 60, 999)]) {
    const p = start(IDLE_PAD, t);
    assert.equal(p.stick, null);
    assert.deepEqual(p.held, {});
  }
});

test('멀티 터치: 조이스틱을 끌면서 A를 누르고, A만 떼도 조이스틱은 그대로', () => {
  let p = start(IDLE_PAD, T(0, 60, 400));
  const a = T(1, S.A.x, S.A.y);
  const before = p;
  p = start(p, a, [T(0, 60, 370)]);
  assert.deepEqual(p.held, { A: 1 });
  assert.deepEqual(newlyDown(before.held, p.held), ['A']);
  assert.ok(padVector(p).mag > 0.5 && padVector(p).y === -1);
  // 버튼 손가락이 미끄러져도 A를 계속 누른 것으로 본다(방진이 풀리지 않게)
  p = routeTouches(p, { type: 'move', touches: [T(0, 60, 370), T(1, 200, 200)], changed: [T(1, 200, 200)] }, L);
  assert.deepEqual(p.held, { A: 1 });
  p = routeTouches(p, { type: 'end', touches: [T(0, 60, 370)], changed: [T(1, 200, 200)] }, L);
  assert.deepEqual(p.held, {});
  assert.equal(p.stick.id, 0);
});

test('멀티 터치: 떼는 순간 그 손가락이 아직 목록에 남아 있어도 뗀 것으로 본다', () => {
  const a = T(3, S.A.x, S.A.y);
  const p = routeTouches(start(IDLE_PAD, a), { type: 'end', touches: [a], changed: [a] }, L);
  assert.deepEqual(p.held, {});
});

test('멀티 터치: 조이스틱은 먼저 누른 손가락 하나만, 무시한 손가락은 나중에도 맡지 않는다', () => {
  let p = start(IDLE_PAD, T(0, 60, 400));
  p = start(p, T(1, 90, 200), [T(0, 60, 400)]);
  assert.equal(p.stick.id, 0);
  p = routeTouches(p, { type: 'end', touches: [T(1, 90, 200)], changed: [T(0, 60, 400)] }, L);
  assert.equal(p.stick, null);
  p = start(p, T(2, S.B.x, S.B.y), [T(1, 90, 200)]);
  assert.equal(p.stick, null);
  assert.deepEqual(p.held, { B: 2 });
  assert.deepEqual(newlyDown({ B: 2 }, { B: 2, C: 5 }), ['C'], '누르고 있던 것은 새로 눌린 게 아니다');
});
