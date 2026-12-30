import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROWS, BASES, WORDS, OVER_SEC, LINE_Y, BOX_W, BOX_H,
  mergeOf, baseOf, wordAt, slotsOf, neededOf, fillSlots, pickNext, dropLimitSec,
  makeBall, stepBalls, mergeTouching, checkOver, guideHolds,
} from '../src/utils/jamoMerge.js';
import { PRINTING_TYPES } from '../src/data/printing.js';

// 정해진 순서로 0~1 값을 내는 난수(시험이 날마다 달라지지 않게)
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const landed = (id, ch, x = 100, y = 300) => ({ ...makeBall(id, ch, x, y), landed: true });

test('합치기 표: 가획 다섯 줄과 한 글자도 다르지 않다', () => {
  // 규칙에 적힌 줄을 그대로 옮겨 적었다
  const spec = ['ㄱ→ㅋ', 'ㄴ→ㄷ→ㅌ', 'ㅁ→ㅂ→ㅍ', 'ㅅ→ㅈ→ㅊ', 'ㅇ→ㆆ→ㅎ'];
  assert.deepEqual(ROWS.map((r) => r.join('→')), spec);
  assert.equal('ㆆ'.codePointAt(0), 0x3186); // 여린히읗(옛 글자)
});

test('합치기: 같은 글자 둘만 다음 단계가 되고, 마지막 단계와 다른 글자는 합쳐지지 않는다', () => {
  const next = { ㄱ: 'ㅋ', ㅋ: null, ㄴ: 'ㄷ', ㄷ: 'ㅌ', ㅌ: null, ㅁ: 'ㅂ', ㅂ: 'ㅍ', ㅍ: null, ㅅ: 'ㅈ', ㅈ: 'ㅊ', ㅊ: null, ㅇ: 'ㆆ', ㆆ: 'ㅎ', ㅎ: null };
  const all = Object.keys(next);
  for (const a of all) for (const b of all) assert.equal(mergeOf(a, b), a === b ? next[a] : null, `${a}+${b}`);
  assert.equal(mergeOf('ㄹ', 'ㄹ'), null);
});

test('낱말: 순서와 빈칸(모음·ㄹ은 채워 두고 나머지 자음만)', () => {
  assert.deepEqual(WORDS.map((w) => w.word), ['비녀', '소고', '보물', '한글날', '문화재', '풍물놀이']);
  assert.deepEqual(WORDS.map((w) => neededOf(slotsOf(w)).join('')), ['ㅂㄴ', 'ㅅㄱ', 'ㅂㅁ', 'ㅎㄴㄱㄴ', 'ㅁㄴㅎㅈ', 'ㅍㅇㅁㄴㅇ']);
  assert.equal(wordAt(6).word, '비녀');
  assert.equal(wordAt(11).word, '풍물놀이');
});

test('낱말: 예전 자모 배열 판의 조각과 같다', () => {
  const ids = ['jamo-binyeo', 'jamo-sogo', 'jamo-bomul', 'jamo-hangeulnal', 'jamo-munhwajae', 'jamo-pungmulnori'];
  ids.forEach((id, i) => assert.deepEqual(slotsOf(WORDS[i]).map((s) => s.ch), PRINTING_TYPES.find((t) => t.id === id).tokens, id));
});

test('첫 낱말은 기본 글자만으로 채울 수 없다 — 한 번은 합쳐야 통과한다', () => {
  assert.ok(neededOf(slotsOf(wordAt(0))).some((ch) => !BASES.includes(ch)));
});

test('첫 판 안내: ㄴ 두 개가 다 내려앉을 때까지만 칸 채우기를 미룬다', () => {
  assert.equal(guideHolds([]), true);
  assert.equal(guideHolds([landed(1, 'ㄴ')]), true);
  assert.equal(guideHolds([landed(1, 'ㄴ'), makeBall(2, 'ㄴ', 200)]), true);
  assert.equal(guideHolds([landed(1, 'ㄴ'), landed(2, 'ㄴ', 200)]), false);
});

test('칸 채우기: 내려앉은 글자가 한 칸씩만 채우고 통에서 빠진다', () => {
  const slots = slotsOf(wordAt(3)); // 한글날 — ㄴ이 두 칸
  const one = fillSlots(slots, [landed(1, 'ㄴ'), landed(2, 'ㅋ')]);
  assert.deepEqual(neededOf(one.slots), ['ㅎ', 'ㄱ', 'ㄴ']);
  assert.deepEqual(one.balls.map((b) => b.id), [2]);
  assert.deepEqual(one.taken.map((b) => b.id), [1]);
  const three = fillSlots(slots, [landed(1, 'ㄴ'), landed(2, 'ㄴ'), landed(3, 'ㄴ')]);
  assert.deepEqual(neededOf(three.slots), ['ㅎ', 'ㄱ']);
  assert.deepEqual(three.balls.map((b) => b.id), [3]);
  assert.deepEqual(neededOf(slots), ['ㅎ', 'ㄴ', 'ㄱ', 'ㄴ'], '원래 칸은 그대로');
  // 아직 떨어지는 중인 글자는 채우지 않는다
  assert.equal(fillSlots(slots, [makeBall(1, 'ㄴ', 100)]).taken.length, 0);
});

test('다음 글자: 필요한 줄의 기본 글자가 더 자주, 나머지도 가끔 나온다', () => {
  const rnd = seeded(7);
  const n = 8000;
  const cnt = Object.fromEntries(BASES.map((b) => [b, 0]));
  for (let i = 0; i < n; i += 1) cnt[pickNext(['ㅍ', 'ㅎ'], rnd)] += 1; // ㅁ줄·ㅇ줄
  assert.ok(Math.abs(cnt['ㅁ'] / n - 4 / 11) < 0.03, `ㅁ ${cnt['ㅁ']}`);
  assert.ok(Math.abs(cnt['ㅇ'] / n - 4 / 11) < 0.03, `ㅇ ${cnt['ㅇ']}`);
  for (const b of ['ㄱ', 'ㄴ', 'ㅅ']) assert.ok(Math.abs(cnt[b] / n - 1 / 11) < 0.03, `${b} ${cnt[b]}`);
  assert.equal(pickNext([], () => 0.999999), 'ㅇ');
  assert.equal(pickNext([], () => 0), 'ㄱ');
  assert.equal(baseOf('ㅎ'), 'ㅇ');
});

test('저절로 떨어지는 시간: 조금씩 짧아지되 3초보다 짧아지지 않는다', () => {
  assert.deepEqual([0, 2, 8, 50].map(dropLimitSec), [7, 6, 3, 3]);
});

test('넘침: 선을 넘은 채 2초가 이어져야 끝나고, 내려가면 다시 센다', () => {
  assert.equal(OVER_SEC, 2);
  const hi = { ...landed(1, 'ㄱ'), y: LINE_Y + 10 }; // 윗부분이 선을 넘음
  const lo = { ...landed(2, 'ㄱ'), y: LINE_Y + 23 }; // 선에 딱 닿음 — 넘지 않음
  let bs = [hi, lo];
  let r;
  for (let i = 0; i < 7; i += 1) { r = checkOver(bs, 0.25); bs = r.balls; }
  assert.equal(r.over, false, '1.75초');
  assert.equal(bs[1].over, 0);
  assert.equal(checkOver(bs, 0.25).over, true, '2초');
  bs[0].y = LINE_Y + 200;
  r = checkOver(bs, 0.25);
  assert.equal(r.over, false);
  assert.equal(r.balls[0].over, 0);
});

test('움직임: 같은 자리에 떨어뜨린 ㄴ 둘은 ㄷ 하나로 합쳐진다', () => {
  let bs = [makeBall(1, 'ㄴ', 140)];
  let id = 10;
  for (let i = 0; i < 60; i += 1) bs = stepBalls(bs, 1 / 60);
  assert.equal(bs[0].landed, true);
  assert.ok(Math.abs(bs[0].y - (BOX_H - bs[0].r)) < 1, '바닥에 닿음');
  bs = [...bs, makeBall(2, 'ㄴ', 140)];
  for (let i = 0; i < 60; i += 1) {
    const m = mergeTouching(stepBalls(bs, 1 / 60), id);
    bs = m.balls;
    id = m.nextId;
  }
  assert.deepEqual(bs.map((b) => b.ch), ['ㄷ']);
  assert.equal(id, 11);
});

test('합치기: 떨어져 있으면 안 합쳐지고, 셋이 닿으면 둘만 합쳐진다', () => {
  assert.equal(mergeTouching([landed(1, 'ㄱ', 50), landed(2, 'ㄱ', 150)], 9).merged.length, 0);
  const r = mergeTouching([landed(1, 'ㄱ', 50), landed(2, 'ㄱ', 90), landed(3, 'ㄱ', 130)], 9);
  assert.deepEqual(r.balls.map((b) => b.ch).sort(), ['ㄱ', 'ㅋ']);
  assert.equal(mergeTouching([landed(1, 'ㅎ', 50), landed(2, 'ㅎ', 100)], 9).merged.length, 0);
});

test('움직임: 많이 쌓아도 통 밖으로 나가거나 겹치지 않고 가라앉는다', () => {
  const rnd = seeded(3);
  const kinds = ['ㅋ', 'ㅌ', 'ㅍ', 'ㅊ', 'ㅎ']; // 서로 합쳐지지 않는 마지막 단계만
  let bs = [];
  for (let k = 0; k < 10; k += 1) {
    bs.push(makeBall(k, kinds[k % 5], rnd() * BOX_W));
    for (let i = 0; i < 40; i += 1) bs = stepBalls(bs, 1 / 60);
  }
  for (let i = 0; i < 240; i += 1) bs = stepBalls(bs, 1 / 60);
  for (const b of bs) {
    assert.ok(b.x >= b.r - 0.01 && b.x <= BOX_W - b.r + 0.01 && b.y <= BOX_H - b.r + 0.01, `통 안 ${b.x},${b.y}`);
    assert.ok(Math.hypot(b.vx, b.vy) < 25, `멈춤 ${b.vx},${b.vy}`);
  }
  for (let i = 0; i < bs.length; i += 1) for (let j = i + 1; j < bs.length; j += 1) {
    const gap = Math.hypot(bs[i].x - bs[j].x, bs[i].y - bs[j].y) - bs[i].r - bs[j].r;
    assert.ok(gap > -3, `겹침 ${gap}`);
  }
});
