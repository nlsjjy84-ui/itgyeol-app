// 「세종의 글자판」 — 획 더하기 · 모음 합치기 · 음절 모으기 · 단추 순서
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STROKE as S, DOT, ERASE, CONSONANTS, VOWELS, WORDS, VOWEL_ADD, LIMIT_SEC, STARS, PASS_WORDS, IDLE_SEC,
  addStroke, addVowel, blocksOf, textOf, press, lastChange, keysFor, onTrack, hintKey, shouldHint, starsForErases,
} from '../src/utils/sejongKeys.js';
import { ROWS } from '../src/utils/jamoMerge.js';
import { starsFor } from '../src/utils/bestScore.js';
import { PRINTING_TYPES } from '../src/data/printing.js';
import en from '../src/i18n/en.js';
import zh from '../src/i18n/zh.js';
import ja from '../src/i18n/ja.js';

/** 화면에서 누르는 것과 똑같이 press()를 한 번씩 거친다. '획'은 글자 하나로 적는다 */
function type(keys) {
  let cur = [];
  for (const k of keys) {
    const r = press(cur, k);
    assert.ok(r.ok, `${cur.join('')} 뒤에 ${k}`);
    cur = r.keys;
  }
  return cur;
}
const typed = (str) => textOf(type(Array.from(str)));

test('글자판: 단추는 자음 여섯·모음 셋(그리고 획 더하기·지우기)뿐', () => {
  assert.deepEqual(CONSONANTS, ['ㄱ', 'ㄴ', 'ㅁ', 'ㅅ', 'ㅇ', 'ㄹ']);
  assert.deepEqual(VOWELS, ['·', 'ㅡ', 'ㅣ']);
  for (const k of ['ㅋ', 'ㅏ', 'a', '', undefined]) assert.equal(press(['ㄱ'], k).ok, false, String(k));
});

test('획 더하기: 규칙에 적힌 다섯 줄 그대로, 마지막 글자와 ㄹ에는 더할 획이 없다', () => {
  for (const line of ['ㄱㅋ', 'ㄴㄷㅌ', 'ㅁㅂㅍ', 'ㅅㅈㅊ', 'ㅇㆆㅎ']) {
    const row = Array.from(line);
    row.forEach((ch, n) => {
      assert.equal(typed(row[0] + S.repeat(n)), ch);
      assert.equal(addStroke(ch), row[n + 1] || null, ch);
    });
    assert.equal(press(type([row[0], ...Array(row.length - 1).fill(S)]), S).ok, false, `${line} 끝`);
  }
  assert.equal(press(['ㄹ'], S).ok, false);
  assert.equal(press([], S).ok, false);
  assert.equal(press(['ㄱ', 'ㅣ'], S).ok, false, '모음 뒤');
});

test('획 더하기 표는 「글자 키우기」와 같은 표 하나를 함께 쓴다', () => {
  for (const row of ROWS) row.forEach((ch, i) => assert.equal(addStroke(ch), row[i + 1] || null));
  const src = readFileSync(new URL('../src/utils/sejongKeys.js', import.meta.url), 'utf8');
  assert.match(src, /import \{[^}]*mergeOf[^}]*\} from '\.\/jamoMerge\.js'/);
});

test('모음 합치기: 규칙에 적힌 순서와 나머지 겹모음까지 21자 전부', () => {
  const spec = {
    'ㅣ·': 'ㅏ', '·ㅣ': 'ㅓ', '·ㅡ': 'ㅗ', 'ㅡ·': 'ㅜ', 'ㅣ··': 'ㅑ', '··ㅣ': 'ㅕ', '··ㅡ': 'ㅛ', 'ㅡ··': 'ㅠ', ㅡ: 'ㅡ', ㅣ: 'ㅣ',
    'ㅣ·ㅣ': 'ㅐ', '·ㅣㅣ': 'ㅔ', 'ㅣ··ㅣ': 'ㅒ', '··ㅣㅣ': 'ㅖ',
    '·ㅡㅣ·': 'ㅘ', '·ㅡㅣ·ㅣ': 'ㅙ', '·ㅡㅣ': 'ㅚ', 'ㅡ··ㅣ': 'ㅝ', 'ㅡ··ㅣㅣ': 'ㅞ', 'ㅡ·ㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ',
  };
  assert.equal(new Set(Object.values(spec)).size, 21);
  for (const [keys, v] of Object.entries(spec)) assert.equal(typed(keys), v, keys);
  // 모음마다 가는 길이 하나뿐이어야 「다음 단추」가 하나로 정해진다
  const made = Object.values(VOWEL_ADD).flatMap((o) => Object.values(o));
  assert.equal(new Set(made).size, made.length);
  assert.equal(addVowel('ㅗ', DOT), null);
});

test('··· 은 아무 모음도 아니라 눌리지 않는다', () => {
  assert.equal(press(['ㄴ', DOT, DOT], DOT).ok, false);
  assert.equal(press([DOT], DOT).ok, true);
  assert.equal(typed('ㅣ··'), 'ㅑ'); // ㅣ 뒤의 두 점은 된다
});

test('음절 모으기: 받침이 될지 첫소리가 될지는 일반 한글 입력기와 같다', () => {
  const cases = [
    ['ㅅ·ㅡㄱ', '속'], ['ㅅ·ㅡㄱ·', '소ㄱ·'], ['ㅅ·ㅡㄱ·ㅡ', '소고'], // 뒤에 모음이 오면 넘어간다
    ['ㄱㄴ', 'ㄱㄴ'], ['ㅣ·ㄴ', 'ㅏㄴ'], ['ㄴ·ㅁ', 'ㄴ·ㅁ'], // 아직 모음이 되지 않은 점에는 받침이 붙지 않는다
    ['ㄴㅣ·ㄱㅅ', '낛'], ['ㄴㅣ·ㄱㅅㅣ', '낙시'], // 겹받침은 둘째 글자만 넘어간다
    ['ㄴㅣ·ㄴㄱ', '난ㄱ'], // 겹받침이 안 되면 새 글자
    ['ㅇㅣ·ㄴㅅ', '안ㅅ'], ['ㅇㅣ·ㄴㅅ획', '앉'], ['ㅇㅣ·ㄴㅅ획ㅣ·', '안자'], // 획을 더해 겹받침이 되는 때
    ['ㄴㅣ·ㄱㅅ획', '낙ㅈ'], // 획을 더해 겹받침이 깨지는 때
    ['ㅁㅣ·ㄴ획', '맏'], ['ㅁㅣ·ㄴ획획', '맡'], // 받침에도 획을 더한다
    ['ㅁㅡ·ㄴㅇ획', '문ㆆ'], ['ㅁㅡ·ㄴㅇ획획', '묺'], ['ㅁㅡ·ㄴㅇ획획·ㅡㅣ·', '문화'],
    ['ㅇ획ㅣ·', 'ㆆㅏ'], // 옛 글자는 요즘 글자로 모이지 않는다
    ['ㄱ·ㅡㅡ', '고ㅡ'], // 더 합쳐지지 않는 모음은 새로 시작
  ];
  for (const [keys, want] of cases) assert.equal(typed(keys), want, keys);
  assert.deepEqual(blocksOf(Array.from('ㅅ·ㅡㄱ·')), ['소', 'ㄱ·']);
  assert.deepEqual(blocksOf(Array.from('ㅇ획ㅣ·')), ['ㆆ', 'ㅏ']);
  assert.deepEqual(blocksOf([]), []);
});

test('겹받침 열한 개: 단추를 이어 누르면 하나씩 바르게 모인다', () => {
  // 뽑는 쪽(keysFor)과 모으는 쪽이 같은 표를 쓰므로, 여기서는 단추를 손으로 적어 견준다
  const spec = {
    ㄱㅅ: '낛', ㄴㅅ획: '낝', ㄴㅇ획획: '낞', ㄹㄱ: '낡', ㄹㅁ: '낢', ㄹㅁ획: '낣', ㄹㅅ: '낤', ㄹㄴ획획: '낥', ㄹㅁ획획: '낦', ㄹㅇ획획: '낧', ㅁ획ㅅ: '낪',
  };
  assert.equal(Object.keys(spec).length, 11);
  for (const [keys, want] of Object.entries(spec)) {
    assert.equal(typed(`ㄴㅣ·${keys}`), want, keys);
    assert.equal(keysFor(want).join(''), `ㄴㅣ·${keys}`);
  }
});

// 단추 순서는 규칙을 보고 손으로 적었다(keysFor로 뽑은 것이 아님)
const BY_HAND = {
  소고: 'ㅅ·ㅡㄱ·ㅡ',
  비녀: 'ㅁ획ㅣㄴ··ㅣ',
  보물: 'ㅁ획·ㅡㅁㅡ·ㄹ',
  한글날: 'ㅇ획획ㅣ·ㄴㄱㅡㄹㄴㅣ·ㄹ',
  문화재: 'ㅁㅡ·ㄴㅇ획획·ㅡㅣ·ㅅ획ㅣ·ㅣ',
  풍물놀이: 'ㅁ획획ㅡ·ㅇㅁㅡ·ㄹㄴ·ㅡㄹㅇㅣ',
};
test('낱말 여섯 개의 순서', () => {
  assert.deepEqual(WORDS, ['소고', '비녀', '보물', '한글날', '문화재', '풍물놀이']);
  assert.deepEqual(Object.keys(BY_HAND), WORDS);
});
for (const word of Object.keys(BY_HAND)) {
  test(`낱말 「${word}」: 단추 순서대로 누르면 그 낱말이 나온다`, () => {
    const keys = keysFor(word);
    assert.equal(keys.join(''), BY_HAND[word]);
    assert.equal(textOf(type(keys)), word);
    // 다 누르기 전에는 끝나지 않고, 한 단추마다 반짝일 단추가 맞다
    keys.forEach((k, i) => {
      const cur = keys.slice(0, i);
      assert.notEqual(textOf(cur), word, `${i}번째`);
      assert.equal(hintKey(word, cur), k);
    });
    assert.equal(hintKey(word, keys), null);
  });
}

test('단추 순서 뽑기: 된소리가 없는 모든 글자가 되돌아오고, 된소리는 칠 수 없다', () => {
  let ok = 0;
  let no = 0;
  for (let c = 0xac00; c <= 0xd7a3; c += 1) {
    const ch = String.fromCharCode(c);
    const keys = keysFor(ch);
    if (keys) { ok += 1; assert.equal(textOf(keys), ch); } else no += 1;
  }
  // 첫소리 19-5(ㄲㄸㅃㅆㅉ) · 가운뎃소리 21 · 받침 28-2(ㄲㅆ)
  assert.equal(ok, 14 * 21 * 26);
  assert.equal(no, 11172 - ok);
  for (const w of ['꽃', '있', 'a', 'ㄱ', '소 고']) assert.equal(keysFor(w), null, w);
  for (const w of ['장주영', '김민준', '앉아', '닭이', '값을', '위원회', '알렉산드라']) assert.equal(textOf(type(keysFor(w))), w);
});

test('지우기: 마지막 단추 하나를 되돌린다', () => {
  assert.equal(textOf(press(Array.from('ㅁ획획'), ERASE).keys), 'ㅂ');
  assert.equal(textOf(press(Array.from('ㅅ·ㅡㄱ·ㅡ'), ERASE).keys), '소ㄱ·');
  assert.equal(textOf(press(Array.from('ㅅ·ㅡㄱ·'), ERASE).keys), '속');
  assert.deepEqual(press([], ERASE), { keys: [], ok: false });
});

test('무엇이 바뀌었나: 획을 더한 글자와 합쳐진 모음을 알려 준다', () => {
  const at = (s) => lastChange(Array.from(s));
  assert.deepEqual(at('ㅁ획'), ['ㅁ', '획', 'ㅂ']);
  assert.deepEqual(at('ㅇ획획'), ['ㆆ', '획', 'ㅎ']);
  assert.deepEqual(at('ㄱㅣ·ㅁ획'), ['ㅁ', '획', 'ㅂ']); // 맨 앞이 아니라 바로 앞 글자
  assert.deepEqual(at('ㄱㅣ·'), ['ㅣ', '·', 'ㅏ']);
  assert.deepEqual(at('ㅎ·ㅡㅣ·'), ['ㅚ', '·', 'ㅘ']);
  assert.deepEqual(at('ㅅ·ㅡㄱ·ㅡ'), ['·', 'ㅡ', 'ㅗ']);
  for (const s of ['', 'ㄱ', 'ㄱㅣ', 'ㄱ·ㅡㅡ']) assert.equal(at(s), null, s);
});

test('반짝임: 첫 낱말은 늘, 그 뒤로는 틀렸거나 3초 멈춰 있을 때만', () => {
  assert.equal(IDLE_SEC, 3);
  const at = (wordNo, keys, idleSec) => shouldHint({ wordNo, word: WORDS[wordNo], keys: Array.from(keys), idleSec });
  assert.equal(at(0, '', 0), true);
  assert.equal(at(1, 'ㅁ', 0), false);
  assert.equal(at(1, 'ㅁ', 2.9), false);
  assert.equal(at(1, 'ㅁ', 3), true);
  assert.equal(at(1, 'ㅁㅣ', 0), true, '틀림');
  // 틀리면 「지우기」가 반짝이고, 되돌리면 다시 다음 단추
  assert.equal(onTrack('비녀', Array.from('ㅁㅣ')), false);
  assert.equal(hintKey('비녀', Array.from('ㅁㅣ')), ERASE);
  assert.equal(hintKey('비녀', ['ㅁ']), S);
  assert.equal(onTrack('소고', Array.from('ㅅ·ㅡㄱ·ㅡㄱ')), false, '더 눌렀을 때');
});

test('별과 통과 기준', () => {
  assert.equal(LIMIT_SEC, 90);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((n) => starsFor(n, STARS)), [0, 0, 1, 1, 2, 2, 3]);
  assert.equal(PASS_WORDS, 2);
  assert.deepEqual([0, 2, 3, 6, 7, 50].map(starsForErases), [3, 3, 2, 2, 1, 1]);
});

test('판 목록: 「글자 키우기」 바로 옆에 있고, 이름·설명이 세 언어로 번역돼 있다', () => {
  const live = PRINTING_TYPES.filter((t) => !t.retired);
  const i = live.findIndex((t) => t.id === 'sejong-keys');
  assert.equal(live[i - 1].id, 'jamo-merge');
  assert.deepEqual([live[i].name, live[i].mode, live[i].level], ['세종의 글자판', 'sejongKeys', 'easy']);
  // 자료 파일의 글은 i18n:check가 찾지 못하므로 여기서 본다
  for (const [lang, pack] of Object.entries({ en, zh, ja })) {
    for (const f of ['name', 'tag', 'description', 'tip']) assert.ok(pack.ui[live[i][f]], `${lang} ${f}`);
  }
});
