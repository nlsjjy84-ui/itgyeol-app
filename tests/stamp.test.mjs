// 「내 도장 만들어 찍기」 — 한글 조합과 찍힌 자국 판정
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, judgePrint, CHO, JUNG, JONG, decompose, parseWord, wordOf, MAX_LETTERS, sealRows, suggestSize, SIZES_PUN, STAMP_FONTS, canLongFirst, longLayout } from '../src/utils/stamp.js';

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
  assert.equal(n, 19 * 21 * 28);
});
test('자모 목록: 첫소리·가운뎃소리·받침 번호가 빠짐없이 한 번씩(=한글 11,172자 전부)', () => {
  const same = (list, len) => assert.deepEqual(list.map(([, c]) => c).sort((a, b) => a - b), Array.from({ length: len }, (_, i) => i));
  same(CHO, 19);
  same(JUNG, 21);
  same(JONG, 28);
  assert.equal(new Set(CHO.map(([g]) => g)).size, 19);
  assert.equal(new Set(JUNG.map(([g]) => g)).size, 21);
  assert.equal(new Set(JONG.map(([g]) => g)).size, 28);
});
test('예전에 못 만들던 글자(쌍자음·겹모음·ㅅ·ㅊ 받침)도 지어진다', () => {
  for (const ch of ['꽃', '빛', '재', '웃', '닭', '뜻', '쌍', '읽']) {
    const d = decompose(ch);
    assert.ok(d, ch);
    assert.equal(compose(d.cho, d.jung, d.jong), ch);
  }
});
test('나누기: 한글이 아니거나 두 글자 이상이면 null', () => {
  for (const x of ['a', '1', 'ㄱ', '한글', '', null, String.fromCharCode(0xd7a4), String.fromCharCode(0xabff)]) assert.equal(decompose(x), null, String(x));
  assert.deepEqual(decompose('한'), { cho: 18, jung: 0, jong: 4 });
});
test('직접 쓴 글: 한글만 남기고 최대 여덟 글자(외국인 이름도 들어가게)', () => {
  assert.equal(MAX_LETTERS, 8);
  assert.equal(wordOf(parseWord('장주영')), '장주영');
  assert.equal(wordOf(parseWord('A장 주!영abc')), '장주영');
  assert.equal(wordOf(parseWord('크리스토퍼')), '크리스토퍼');
  assert.equal(wordOf(parseWord('막시밀리안 알렉')), '막시밀리안알렉');
  assert.equal(wordOf(parseWord('가나다라마바사아자차')), '가나다라마바사아');
  assert.equal(parseWord('hello').length, 0);
  assert.equal(wordOf([]), '');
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

test('도장면 줄 나누기: 세 자까지 한 줄, 넷부터 두 줄(글자 빠짐 없이)', () => {
  assert.deepEqual(sealRows(''), []);
  assert.deepEqual(sealRows('한'), ['한']);
  assert.deepEqual(sealRows('장주영'), ['장주영']);
  assert.deepEqual(sealRows('대한민국'), ['대한', '민국']);
  assert.deepEqual(sealRows('크리스토퍼'), ['크리스', '토퍼']);
  assert.deepEqual(sealRows('가나다라마바사아'), ['가나다라', '마바사아']);
  for (const w of ['크리스토퍼', '가나다라마바사', '알렉산드라']) assert.equal(sealRows(w).join(''), w);
});

test('추천 크기(푼): 기본 7~8푼, 아주 긴 이름만 10푼, 고를 수 있는 크기 안에서', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(suggestSize), [7, 7, 7, 8, 8, 8, 10, 10]);
  for (let n = 1; n <= 8; n += 1) assert.ok(SIZES_PUN.includes(suggestSize(n)));
});

test('첫 글자 길게: 3·5·7자만, 글자 빠짐 없이, 첫 글자가 나머지 한 줄 길이만큼', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(canLongFirst), [false, false, true, false, true, false, true, false]);
  assert.deepEqual(longLayout('장주영'), { long: '장', rest: ['주영'], span: 2 });
  assert.deepEqual(longLayout('크리스토퍼'), { long: '크', rest: ['리스', '토퍼'], span: 2 });
  assert.deepEqual(longLayout('막시밀리안알렉'), { long: '막', rest: ['시밀리', '안알렉'], span: 3 });
  assert.equal(longLayout('주영'), null);
  for (const w of ['장주영', '크리스토퍼', '막시밀리안알렉']) {
    const L = longLayout(w);
    assert.equal(L.long + L.rest.join(''), w);
    for (const r of L.rest) assert.ok(Array.from(r).length <= L.span);
  }
  assert.equal(new Set(STAMP_FONTS).size, 5);
});
