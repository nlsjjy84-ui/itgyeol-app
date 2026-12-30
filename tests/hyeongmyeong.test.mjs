import test from 'node:test';
import assert from 'node:assert/strict';
import { FLAGS, FLAG_KEYS, extend, checkTap, showMs } from '../src/utils/hyeongmyeong.js';

test('네 깃발과 방위는 자료대로 — 현무 북·청룡 동·주작 남·백호 서', () => {
  assert.deepEqual(Object.fromEntries(FLAG_KEYS.map((k) => [FLAGS[k].name, FLAGS[k].dir])), { 현무기: '북', 청룡기: '동', 주작기: '남', 백호기: '서' });
});

test('신호는 하나씩 길어지고 앞 순서는 그대로', () => {
  let s = extend([], () => 0);
  s = extend(s, () => 0.99);
  assert.deepEqual(s, ['hyeonmu', 'baekho']);
  const t = extend(s, () => 0.5);
  assert.equal(t.length, 3);
  assert.deepEqual(t.slice(0, 2), s);
});

test('따라 들기: 맞으면 ok, 마지막까지 맞으면 done, 틀리면 wrong', () => {
  const s = ['jujak', 'hyeonmu', 'jujak'];
  assert.equal(checkTap(s, 0, 'jujak'), 'ok');
  assert.equal(checkTap(s, 1, 'hyeonmu'), 'ok');
  assert.equal(checkTap(s, 2, 'jujak'), 'done');
  assert.equal(checkTap(s, 1, 'jujak'), 'wrong');
  assert.equal(checkTap([], 0, 'jujak'), 'wrong');
  assert.equal(checkTap(s, 3, 'jujak'), 'wrong');
});

test('보여 주는 시간은 짧아지되 0.32초 밑으로는 안 간다', () => {
  assert.ok(showMs(8) < showMs(2));
  assert.equal(showMs(100), 320);
});
