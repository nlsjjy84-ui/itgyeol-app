import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBridge, beat, sendFront } from '../src/utils/giwa.js';

test('공주는 박마다 한 걸음씩 앞 등으로', () => {
  let s = makeBridge(5);
  ({ s } = beat(s));
  ({ s } = beat(s));
  assert.equal(s.r, 2);
  assert.equal(s.steps, 2);
});

test('앞에 등이 없으면 휘청 — 실수 1, 제자리, 걸음은 그대로', () => {
  let s = { n: 3, r: 2, steps: 2, miss: 0 };
  const r = beat(s);
  assert.equal(r.event, 'fall');
  assert.equal(r.s.miss, 1);
  assert.equal(r.s.r, 2);
  assert.equal(r.s.steps, 2);
});

test('안 보내고 버티기만 하면 걸음이 공짜로 늘지 않는다(실수만 쌓임)', () => {
  let s = { n: 4, r: 3, steps: 10, miss: 0 };
  for (let i = 0; i < 3; i += 1) ({ s } = beat(s));
  assert.equal(s.steps, 10);
  assert.equal(s.miss, 3);
});

test('지나간 사람을 앞으로 보내면 공주 앞에 등이 하나 더 생긴다', () => {
  const r = sendFront({ n: 5, r: 3, steps: 3, miss: 0 });
  assert.equal(r.event, 'sent');
  assert.equal(r.s.r, 2);
  assert.equal(r.s.miss, 0);
});

test('공주가 밟고 있는 맨 뒤 사람은 못 일어난다 — 실수', () => {
  const r = sendFront(makeBridge(5));
  assert.equal(r.event, 'blocked');
  assert.equal(r.s.miss, 1);
  assert.equal(r.s.r, 0);
});

test('밟을 때마다 지나간 사람을 앞으로 보내면 떨어지지 않고 끝없이 간다(실제 놀이처럼)', () => {
  let s = makeBridge(4);
  for (let i = 0; i < 30; i += 1) {
    ({ s } = beat(s));
    ({ s } = sendFront(s));
  }
  assert.equal(s.miss, 0);
  assert.equal(s.steps, 30);
});

test('아무것도 안 보내면 등 수만큼 가고 떨어진다', () => {
  let s = makeBridge(4);
  const ev = [];
  for (let i = 0; i < 4; i += 1) { const r = beat(s); s = r.s; ev.push(r.event); }
  assert.deepEqual(ev, ['step', 'step', 'step', 'fall']);
});
