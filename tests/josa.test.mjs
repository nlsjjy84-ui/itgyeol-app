// 조사 고르기 — 을자진 「징이 줄에 붙었어요!」와 세 언어의 악기 이름
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasBatchim, iGa } from '../src/utils/josa.js';
import { TOOLS } from '../src/utils/euljaSnake.js';
import en from '../src/i18n/en.js';
import zh from '../src/i18n/zh.js';
import ja from '../src/i18n/ja.js';

test('받침 판별: 받침이 있으면 참, 없으면 거짓, 한글이 아니면 null', () => {
  for (const w of ['징', '북', '값', '힣', '각', '장구북']) assert.equal(hasBatchim(w), true, w);
  for (const w of ['장구', '소고', '가', '하', '북소리']) assert.equal(hasBatchim(w), false, w);
  for (const w of ['Buk', 'ㄱ', '3', '鼓', '', undefined]) assert.equal(hasBatchim(w), null, String(w));
});

test('이/가: 징이 · 장구가 · 북이 · 소고가', () => {
  assert.deepEqual(TOOLS.map(iGa), ['징이', '장구가', '북이', '소고가']);
  assert.equal(iGa('Buk'), 'Buk이(가)');
});

test('다른 언어: 조사 없이 자연스러운 문장이고, 악기 「북」이 방위 「북(North)」으로 나오지 않는다', () => {
  const KEY = '{p0} 줄에 붙었어요!';
  const lines = (pack) => ['jing', 'janggu', 'buk', 'sogo'].map((id) => pack.ui[KEY].replace('{p0}', pack.tool[id]));
  assert.deepEqual(lines(en), ['Jing joined the line!', 'Janggu joined the line!', 'Buk joined the line!', 'Sogo joined the line!']);
  assert.deepEqual(lines(zh), ['锣加入了队伍！', '长鼓加入了队伍！', '鼓加入了队伍！', '小鼓加入了队伍！']);
  assert.deepEqual(lines(ja), ['チンが列に加わりました！', 'チャングが列に加わりました！', 'プクが列に加わりました！', 'ソゴが列に加わりました！']);
  for (const pack of [en, zh, ja]) {
    for (const s of lines(pack)) assert.doesNotMatch(s, /[가-힣{}()]/, s);
    assert.notEqual(pack.tool.buk, pack.ui['북']); // 형명의 방위 글자는 그대로 북쪽
  }
  assert.equal(en.ui['북'], 'North');
});
