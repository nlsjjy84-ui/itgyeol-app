import test from 'node:test';
import assert from 'node:assert/strict';
import { steer, placeOnPath, hitWall, hitSelf, touches, spawnPick, cutAt, speedFor, GAP } from '../src/utils/euljaSnake.js';

test('방향은 목표 쪽으로 한 번에 최대 maxStep만큼, 짧은 쪽으로 돈다', () => {
  assert.equal(steer(0, 0.1, 0.5), 0.1);
  assert.ok(Math.abs(steer(0, 2, 0.5) - 0.5) < 1e-9);
  assert.ok(Math.abs(steer(0, -2, 0.5) + 0.5) < 1e-9);
  // 3.0 → -3.0 은 오른쪽(+)으로 도는 게 더 짧다
  assert.ok(steer(3.0, -3.0, 0.1) > 3.0);
  // -3.0 → 3.0 은 왼쪽(-)으로 도는 게 더 짧다
  assert.ok(steer(-3.0, 3.0, 0.1) < -3.0);
});

test('뒷사람은 자취 위에 GAP 간격으로 선다', () => {
  const hist = Array.from({ length: 50 }, (_, i) => ({ x: 0.9 - i * 0.01, y: 0.5 }));
  const p = placeOnPath(hist, 3);
  assert.equal(p.length, 3);
  p.forEach((q, i) => assert.ok(Math.abs(q.x - (0.9 - GAP * (i + 1))) < 1e-9, `사람 ${i}`));
  assert.deepEqual(placeOnPath(hist, 0), []);
  assert.deepEqual(placeOnPath([], 2), []);
});

test('자취가 짧으면 남는 사람은 맨 끝에 겹쳐 선다(빈 자리 없음)', () => {
  const p = placeOnPath([{ x: 0.5, y: 0.5 }, { x: 0.49, y: 0.5 }], 4);
  assert.equal(p.length, 4);
  assert.deepEqual(p[3], { x: 0.49, y: 0.5 });
});

test('마당 끝·내 줄·치배 닿기 판정', () => {
  assert.equal(hitWall({ x: 0.5, y: 0.5 }), false);
  assert.equal(hitWall({ x: 0.01, y: 0.5 }), true);
  assert.equal(hitWall({ x: 0.5, y: 0.995 }), true);
  const body = [{ x: 0.5, y: 0.52 }, { x: 0.5, y: 0.55 }, { x: 0.7, y: 0.7 }, { x: 0.5, y: 0.5 }];
  assert.equal(hitSelf({ x: 0.5, y: 0.5 }, body), 3); // 바로 뒤 둘은 빼고 본다
  assert.equal(hitSelf({ x: 0.1, y: 0.1 }, body), -1);
  assert.equal(touches({ x: 0.5, y: 0.5 }, { x: 0.52, y: 0.5 }), true);
  assert.equal(touches({ x: 0.5, y: 0.5 }, { x: 0.7, y: 0.5 }), false);
  assert.equal(touches({ x: 0.5, y: 0.5 }, null), false);
});

test('새 치배는 마당 안, 머리와 떨어진 곳에 나온다', () => {
  let s = 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 200; i += 1) {
    const head = { x: rnd(), y: rnd() };
    const p = spawnPick(rnd, head, []);
    assert.ok(p.x > 0.1 && p.x < 0.9 && p.y > 0.1 && p.y < 0.9);
    assert.ok(Math.hypot(p.x - head.x, p.y - head.y) > 0.22, '머리 바로 옆에 나옴');
  }
});

test('부딪히면 그 사람 앞까지만 남고, 벽이면 그대로', () => {
  assert.equal(cutAt(8, 5), 5);
  assert.equal(cutAt(8, -1), 8);
  assert.equal(cutAt(3, 9), 3);
});

test('줄이 길수록 빨라지되 끝이 있다', () => {
  assert.ok(speedFor(10) > speedFor(0));
  assert.equal(speedFor(1000), 0.42);
});
