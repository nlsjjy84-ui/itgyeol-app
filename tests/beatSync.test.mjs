import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestErr, learnOffset, judgeShifted, MAX_OFFSET } from '../src/utils/beatSync.js';

test('가장 가까운 박과의 차이: 늦으면 +, 이르면 -', () => {
  assert.equal(nearestErr(1020, 500), 20);
  assert.equal(nearestErr(980, 500), -20);
  assert.equal(nearestErr(-480, 500), 20);
});

test('블루투스처럼 늘 200ms 늦게 누르면 보정값이 200 근처로 옮겨진다', () => {
  let s = [];
  let off = 0;
  for (const late of [210, 190, 205, 195, 200]) {
    const err = judgeShifted(late, 900, 270, off).err;
    ({ samples: s, offset: off } = learnOffset(s, off, err, 900));
  }
  assert.ok(Math.abs(off - 200) <= 10, `offset=${off}`);
  // 보정 뒤에는 200ms 늦게 눌러도 박에 맞는다(창 너비를 좁게 줘도)
  assert.equal(judgeShifted(205, 900, 60, off).onBeat, true);
});

test('두 번까지는 보정값을 옮기지 않는다(우연한 한두 번에 흔들리지 않게)', () => {
  let r = learnOffset([], 0, 250, 900);
  r = learnOffset(r.samples, r.offset, 250, 900);
  assert.equal(r.offset, 0);
});

test('박 사이 한가운데에 아무렇게나 누른 것은 배우지 않는다', () => {
  const r = learnOffset([100, 100, 100], 100, 420, 900);
  assert.equal(r.samples.length, 3);
  assert.equal(r.offset, 100);
});

test('보정값은 상한을 넘지 않는다', () => {
  let s = [];
  let off = 0;
  for (let i = 0; i < 7; i += 1) ({ samples: s, offset: off } = learnOffset(s, off, 350, 1000));
  assert.ok(off <= MAX_OFFSET);
});

test('보정 판정: 다음 박 직전에 누르면 rel=1', () => {
  const j = judgeShifted(880, 900, 100, 0);
  assert.equal(j.onBeat, true);
  assert.equal(j.rel, 1);
});
