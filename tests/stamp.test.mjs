// 「내 도장 만들어 찍기」 — 한글 조합과 찍힌 자국 판정
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, judgePrint, CHO, JUNG, JONG } from '../src/utils/stamp.js';

test('한글 조합: 초성·중성·종성 번호로 바른 글자', () => {
  assert.equal(compose(0, 0, 0), '가');
  assert.equal(compose(18, 0, 4), '한');
  assert.equal(compose(0, 18, 8), '글');
  assert.equal(compose(11, 13, 0), '우');
});
test('한글 조합: 고를 수 있는 모든 자모 조합이 한 글자가 된다', () => {
  let n = 0;
  for (const [, c] of CHO) for (const [, j] of JUNG) for (const [, k] of JONG) {
    const g = compose(c, j, k);
    assert.ok(g && g.length === 1 && g >= '가' && g <= '힣', `${c},${j},${k}`);
    n += 1;
  }
  assert.equal(n, 14 * 10 * 7);
});
test('한글 조합: 범위 밖·잘못된 값은 null', () => {
  assert.equal(compose(19, 0, 0), null);
  assert.equal(compose(0, 21, 0), null);
  assert.equal(compose(0, 0, 28), null);
  assert.equal(compose(-1, 0, 0), null);
  assert.equal(compose(NaN, 0, 0), null);
});
test('찍기 판정: 알맞은 먹·힘이면 성공', () => {
  assert.deepEqual(judgePrint(0.6, 0.7).ok, true);
  assert.equal(judgePrint(0.6, 0.7).why, 'ok');
});
test('찍기 판정: 먹이 적으면 흐림, 많으면 번짐', () => {
  assert.equal(judgePrint(0.2, 0.7).why, 'faint');
  assert.equal(judgePrint(1.2, 0.7).why, 'blot');
});
test('찍기 판정: 약하게 누르면 연함, 너무 오래 누르면 뭉개짐', () => {
  assert.equal(judgePrint(0.6, 0.2).why, 'light');
  assert.equal(judgePrint(0.6, 1.25).why, 'smudge');
});
test('찍기 판정: 경계와 허용치', () => {
  assert.equal(judgePrint(0.45, 0.5).ok, true);
  assert.equal(judgePrint(0.40, 0.7).ok, true); // 허용치 0.06 안
  assert.equal(judgePrint(0.38, 0.7).ok, false);
  assert.equal(judgePrint(NaN, 0.7).ok, false);
  assert.equal(judgePrint(0.6, undefined).ok, false);
});
