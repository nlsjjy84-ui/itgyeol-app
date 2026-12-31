// 을자진 그림의 좌우 — 왼쪽으로 갈 때만 뒤집고, 위·아래로 갈 때는 직전 방향 유지
import test from 'node:test';
import assert from 'node:assert/strict';
import { faceSide, lineSides, RIGHT, LEFT, SIDE_MIN } from '../src/utils/faceSide.js';

const GAP = 0.072;

test('원본은 오른쪽: 왼쪽으로 갈 때만 뒤집는다', () => {
  assert.deepEqual([RIGHT, LEFT], [1, -1]);
  assert.equal(faceSide(1, LEFT), RIGHT);
  assert.equal(faceSide(-1, RIGHT), LEFT);
  assert.equal(faceSide(SIDE_MIN, LEFT), RIGHT);
  assert.equal(faceSide(0), RIGHT, '처음에는 원본 그대로');
});

test('거의 위·아래로 갈 때는 직전 방향 — 좌우로 흔들려도 깜빡이지 않는다', () => {
  for (const start of [RIGHT, LEFT]) {
    let side = start;
    for (let k = 0; k < 200; k += 1) {
      side = lineSides({ x: 0.5, y: 0.5 }, -Math.PI / 2 + Math.sin(k) * 0.2, [], GAP, { head: side, body: [] }).head;
      assert.equal(side, start);
    }
  }
});

test('머리는 진행 방향으로: 한 바퀴 돌면 딱 두 번만 뒤집힌다', () => {
  let prev = { head: RIGHT, body: [] };
  let flips = 0;
  for (let k = 0; k <= 360; k += 1) {
    const now = lineSides({ x: 0.5, y: 0.5 }, (k * Math.PI) / 180, [], GAP, prev);
    if (now.head !== prev.head) flips += 1;
    prev = now;
  }
  assert.equal(flips, 2);
  assert.equal(lineSides({ x: 0, y: 0 }, Math.PI, [], GAP).head, LEFT);
});

test('몸은 바로 앞사람과의 x 차이로: 머리가 돌아서도 뒷사람은 아직 가던 쪽을 본다', () => {
  const head = { x: 0.5, y: 0.4 };
  // 첫 사람은 머리의 오른쪽(왼쪽으로 가는 중), 둘째는 첫 사람 바로 아래, 셋째는 둘째의 왼쪽(오른쪽으로 가는 중)
  const body = [{ x: 0.57, y: 0.4 }, { x: 0.572, y: 0.47 }, { x: 0.5, y: 0.47 }];
  const s = lineSides(head, Math.PI, body, GAP, { head: RIGHT, body: [RIGHT, RIGHT, RIGHT] });
  assert.deepEqual(s, { head: LEFT, body: [LEFT, RIGHT, RIGHT] });
  assert.deepEqual(lineSides(head, Math.PI, body, GAP, { head: LEFT, body: [LEFT, LEFT, LEFT] }).body, [LEFT, LEFT, RIGHT]);
});

test('막 붙은 사람은 앞사람과 같은 쪽을 본다(자리가 겹쳐 있을 때)', () => {
  const p = { x: 0.6, y: 0.5 };
  const s = lineSides({ x: 0.5, y: 0.5 }, Math.PI, [p, { ...p }], GAP, { head: LEFT, body: [LEFT] });
  assert.deepEqual(s.body, [LEFT, LEFT]);
  // 줄이 끊기면 남은 사람 수만큼만
  assert.equal(lineSides({ x: 0.5, y: 0.5 }, 0, [], GAP, s).body.length, 0);
});
