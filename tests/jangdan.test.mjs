// 「장단에 맞춰 대형 바꾸기」 박 판정 — 맞는 박·엇박·경계값을 모두 확인한다
import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeBeat, stepAfter } from '../src/utils/jangdan.js';

test('박 바로 뒤에 누르면 방금 친 박에 맞음', () => {
  assert.deepEqual(judgeBeat(50, 700, 210), { onBeat: true, which: 'last' });
  assert.deepEqual(judgeBeat(210, 700, 210), { onBeat: true, which: 'last' }); // 경계 포함
});
test('다음 박 바로 앞에 누르면 곧 올 박에 맞음', () => {
  assert.deepEqual(judgeBeat(650, 700, 210), { onBeat: true, which: 'next' });
  assert.deepEqual(judgeBeat(490, 700, 210), { onBeat: true, which: 'next' }); // 경계 포함
});
test('두 박 사이 한가운데는 엇박', () => {
  assert.deepEqual(judgeBeat(350, 700, 210), { onBeat: false, which: null });
  assert.deepEqual(judgeBeat(211, 700, 210), { onBeat: false, which: null });
  assert.deepEqual(judgeBeat(489, 700, 210), { onBeat: false, which: null });
});
test('잘못된 값은 엇박으로 처리(공허한 통과 막기)', () => {
  assert.equal(judgeBeat(NaN, 700, 210).onBeat, false);
  assert.equal(judgeBeat(10, 0, 210).onBeat, false);
  assert.equal(judgeBeat(-5, 700, 210).onBeat, false);
});
test('걸음: 맞으면 +1(최대 8), 엇박이면 -1(최소 0)', () => {
  assert.equal(stepAfter(0, true, 8), 1);
  assert.equal(stepAfter(8, true, 8), 8);
  assert.equal(stepAfter(3, false, 8), 2);
  assert.equal(stepAfter(0, false, 8), 0);
});
