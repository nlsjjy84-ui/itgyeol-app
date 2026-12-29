import test from 'node:test';
import assert from 'node:assert/strict';
import { starsFor, nextBest } from '../src/utils/bestScore.js';

test('별: 기준을 넘은 만큼', () => {
  const t = [10, 20, 35];
  assert.deepEqual([0, 9, 10, 19, 20, 34, 35, 99].map((v) => starsFor(v, t)), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.equal(starsFor(NaN, t), 0);
});

test('최고 기록: 넘었을 때만 새 기록', () => {
  assert.deepEqual(nextBest(12, 15), { best: 15, isNew: true });
  assert.deepEqual(nextBest(12, 12), { best: 12, isNew: false });
  assert.deepEqual(nextBest(12, 3), { best: 12, isNew: false });
  assert.deepEqual(nextBest(undefined, 4), { best: 4, isNew: true });
});
