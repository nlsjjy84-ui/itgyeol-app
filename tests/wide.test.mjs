// 넓은 화면 배치 기준 — 900px부터 넓은 배치, 1120px부터 3열
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_MAX, isWide, homeCols } from '../src/utils/wide.js';

test('넓은 화면: 900px부터. 폰·작은 태블릿은 지금 배치 그대로', () => {
  assert.deepEqual([360, 420, 700, 899, 900, 1440].map(isWide), [false, false, false, false, true, true]);
  assert.equal(BODY_MAX, 1120);
});

test('판 격자: 900~1119px은 2열, 1120px부터 3열', () => {
  assert.deepEqual([420, 899, 900, 1119, 1120, 1440, 2560].map(homeCols), [1, 1, 2, 2, 3, 3, 3]);
});
