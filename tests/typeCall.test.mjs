// 「창준이 부르면 활자 찾기」 — 부르는 차례 · 활자 상자 · 정답 판정
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LINES, TOTAL, CHANCES, PASS, STARS, LOOKALIKE, callAt, boxSize, callSec, fillBox, newGame, pick, miss, setLines,
} from '../src/utils/typeCall.js';
import { starsFor } from '../src/utils/bestScore.js';
import { decompose } from '../src/utils/stamp.js';
import { PRINTING_TYPES } from '../src/data/printing.js';
import en from '../src/i18n/en.js';
import zh from '../src/i18n/zh.js';
import ja from '../src/i18n/ja.js';

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
/** 부른 대로 n번 맞힌 판 */
function play(n, rnd = seeded(1)) {
  let s = newGame(rnd);
  for (let i = 0; i < n; i += 1) s = pick(s, callAt(s.hits).ch, rnd).state;
  return s;
}

test('부르는 차례: 네 줄을 순서대로 한 글자씩, 다 부르면 없음', () => {
  assert.deepEqual(LINES, ['직지심체', '훈민정음', '금속활자', '팔만대장경']);
  assert.equal(TOTAL, 17);
  assert.equal(Array.from({ length: 17 }, (_, i) => callAt(i).ch).join(''), '직지심체훈민정음금속활자팔만대장경');
  assert.deepEqual(callAt(4), { line: 1, pos: 0, ch: '훈' });
  assert.deepEqual(callAt(16), { line: 3, pos: 4, ch: '경' });
  assert.equal(callAt(17), null);
});

test('상자의 활자 수: 6 → 9 → 12', () => {
  assert.deepEqual([0, 3, 4, 7, 8, 16].map(boxSize), [6, 6, 9, 9, 12, 12]);
  for (const n of [0, 3, 4, 7, 8, 16]) assert.equal(play(n).box.length, boxSize(n), `${n}개 맞힌 뒤`);
});

test('닮은 활자: 부르는 글자마다 여덟 개, 자기 자신이나 겹침 없이 낱자가 둘 이상 같다', () => {
  for (const ch of LINES.join('')) {
    const near = Array.from(LOOKALIKE[ch]);
    assert.equal(new Set(near).size, 8, ch);
    assert.ok(!near.includes(ch), ch);
    const a = decompose(ch);
    for (const c of near) {
      const b = decompose(c);
      const same = ['cho', 'jung', 'jong'].filter((k) => a[k] === b[k]).length;
      assert.ok(same >= 2, `${ch}-${c}`);
    }
  }
  // 거울에 비추면 서로 닮는 짝
  for (const [a, b] of ['자저', '장정', '만먼', '팔펄', '정장']) assert.ok(LOOKALIKE[a].includes(b), a + b);
});

test('상자 채우기: 부른 글자는 꼭 하나, 같은 활자 없이, 닮은 글자부터, 자리는 매번 다르게', () => {
  const rnd = seeded(5);
  for (let n = 0; n < TOTAL; n += 1) {
    const { ch } = callAt(n);
    const places = new Set();
    for (let k = 0; k < 60; k += 1) {
      const box = fillBox(ch, boxSize(n), rnd);
      assert.equal(box.length, boxSize(n));
      assert.equal(new Set(box).size, box.length, `겹침 ${box.join('')}`);
      assert.equal(box.filter((c) => c === ch).length, 1);
      assert.equal(box.filter((c) => LOOKALIKE[ch].includes(c)).length, Math.min(8, box.length - 1), box.join(''));
      places.add(box.indexOf(ch));
    }
    assert.ok(places.size >= 5, `${ch} 자리 ${[...places]}`);
  }
});

test('정답: 부른 활자를 고르면 꽂히고, 줄의 끝이면 line', () => {
  const rnd = seeded(2);
  let s = newGame(rnd);
  const why = [];
  while (!s.over) {
    const r = pick(s, callAt(s.hits).ch, rnd);
    assert.equal(r.state.hits, s.hits + 1);
    why.push(r.why);
    s = r.state;
  }
  assert.equal(why.map((w) => (w === 'line' ? 'L' : '.')).join(''), '...L...L...L....L');
  assert.deepEqual([s.hits, s.chances, s.over], [17, 3, true]);
  assert.equal(pick(s, '경').why, null);
});

test('틀림: 기회만 하나 줄고 같은 글자를 계속 부르며, 세 번이면 끝난다', () => {
  assert.equal(CHANCES, 3);
  let s = play(2);
  const wrong = s.box.filter((c) => c !== '심');
  let r = pick(s, wrong[0]);
  assert.equal(r.why, 'wrong');
  assert.deepEqual([r.state.hits, r.state.chances, r.state.over], [2, 2, false]);
  assert.deepEqual(r.state.box, s.box, '상자는 그대로');
  assert.equal(pick(r.state, wrong[0]).why, null, '이미 틀린 활자를 또 눌러도 줄지 않는다');
  assert.equal(pick(r.state, '없').why, null);
  // 맞히면 틀린 표시는 지워지고 기회는 돌아오지 않는다
  const back = pick(r.state, '심').state;
  assert.deepEqual([back.tried, back.chances], [[], 2]);
  s = pick(r.state, wrong[1]).state;
  s = pick(s, wrong[2]).state;
  assert.deepEqual([s.chances, s.over, s.hits], [0, true, 2]);
  assert.equal(pick(s, '심').why, null, '끝난 판');
});

test('시간 안에 못 찾음: 기회가 하나 줄고 같은 글자를 다시 부른다', () => {
  let s = miss(play(5));
  assert.deepEqual([s.hits, s.chances, s.over], [5, 2, false]);
  s = miss(miss(s));
  assert.deepEqual([s.chances, s.over], [0, true]);
  assert.equal(miss(s).chances, 0);
});

test('부르는 간격: 맞힐수록 짧아지되 5초보다 짧아지지 않는다', () => {
  assert.equal(callSec(0), 10);
  for (let n = 1; n < 14; n += 1) assert.ok(callSec(n) < callSec(n - 1), `${n}`);
  assert.equal(callSec(16), 5);
});

test('꽂은 줄 · 별과 통과', () => {
  assert.deepEqual(setLines(0), []);
  assert.deepEqual(setLines(6), ['직지심체', '훈민']);
  assert.deepEqual(setLines(17), LINES);
  assert.deepEqual([3, 4, 11, 12, 16, 17].map((n) => starsFor(n, STARS)), [0, 1, 1, 2, 2, 3]);
  assert.equal(PASS, STARS[0]);
});

test('판 목록: 금속활자·목판 자리가 새 놀이로 바뀌고, 세 언어로 번역돼 있다', () => {
  const by = (id) => PRINTING_TYPES.find((t) => t.id === id);
  assert.deepEqual([by('metaltype').name, by('metaltype').mode], ['창준이 부르면 활자 찾기', 'typeCall']);
  assert.deepEqual([by('woodblock').name, by('woodblock').mode], ['먹 바르고 문질러 찍기', 'inkRub']);
  // 자료 파일의 글은 i18n:check가 찾지 못하므로 여기서 본다
  for (const id of ['metaltype', 'woodblock']) {
    const t = by(id);
    for (const [lang, pack] of Object.entries({ en, zh, ja })) {
      for (const s of [t.name, t.tag, t.description, t.tip]) assert.ok(pack.ui[s], `${lang}: ${s}`);
    }
  }
});
