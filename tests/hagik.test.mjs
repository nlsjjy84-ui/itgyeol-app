import test from 'node:test';
import assert from 'node:assert/strict';
import { spreadAt, breathOut, waveParams, judgeRelease, ZONE, NEED, FILL_MS, BREATH_MS } from '../src/utils/hagik.js';

test('누르고 있는 만큼 날개가 벌어지고 끝까지 가면 멈춘다', () => {
  assert.equal(spreadAt(0), 0);
  assert.equal(spreadAt(FILL_MS / 2), 0.5);
  assert.equal(spreadAt(FILL_MS * 3), 1);
});

test('숨이 너무 길면 끊긴다', () => {
  assert.equal(breathOut(BREATH_MS), false);
  assert.equal(breathOut(BREATH_MS + 1), true);
});

test('판이 갈수록 적선이 빨라지고 많아지되, 너무 빨라지지 않는다', () => {
  assert.deepEqual(waveParams(0), { travelMs: 4200, ships: 1 });
  assert.ok(waveParams(5).travelMs < waveParams(1).travelMs);
  assert.equal(waveParams(50).travelMs, 1700);
  assert.deepEqual([0, 2, 3, 6].map((w) => waveParams(w).ships), [1, 1, 2, 3]);
});

test('뗀 순간: 넓은 바다에 들어오고 날개가 넉넉해야 포위', () => {
  assert.equal(judgeRelease(0.3, 1), 'early');
  assert.equal(judgeRelease(ZONE[0], 1), 'ok');
  assert.equal(judgeRelease(0.7, NEED), 'ok');
  assert.equal(judgeRelease(0.7, NEED - 0.01), 'narrow');
  assert.equal(judgeRelease(ZONE[1] + 0.01, 1), 'late');
  assert.equal(judgeRelease(NaN, 1), 'early');
});

test('충분히 일찍 숨을 시작하면 숨이 끊기기 전에 넓은 바다에서 접을 수 있다(가장 빠른 판에서도)', () => {
  const { travelMs } = waveParams(99);
  const zoneTime = (ZONE[1] - ZONE[0]) * travelMs; // 포위 구역에 머무는 시간
  assert.ok(FILL_MS * NEED < BREATH_MS);
  assert.ok(zoneTime > 300, `zoneTime=${zoneTime}`);
});
