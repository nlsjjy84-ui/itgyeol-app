// 「세종의 글자판」 순수 계산 — 테스트용으로 따로 둔다. (2026-12-30)
// 근거: 자음은 기본 글자에 획을 더하고(한국민족문화대백과 「가획자」 E0074521),
//  모음은 ·(하늘) ㅡ(땅) ㅣ(사람)을 합해 만든다(훈민정음 제자 원리). 옛 휴대폰 「천지인」 자판이 이 원리를 썼다.
// 상태는 「누른 단추 목록」 하나뿐이다. 글자는 늘 그 목록에서 다시 계산하므로 「지우기」는 마지막 단추 하나를 되돌리는 것과 같다.
import { BASES, baseOf, stageOf, mergeOf } from './jamoMerge.js';
import { CHO, JUNG, JONG, compose, decompose } from './stamp.js';

export const STROKE = '획';
export const DOT = '·';
export const ERASE = '지우기';
export const CONSONANTS = [...BASES, 'ㄹ']; // ㄹ은 획 더하기로 만드는 글자가 아니라 따로 둔다
export const VOWELS = [DOT, 'ㅡ', 'ㅣ'];
export const WORDS = ['소고', '비녀', '보물', '한글날', '문화재', '풍물놀이'];

export const LIMIT_SEC = 90;
export const IDLE_SEC = 3; // 이만큼 멈춰 있으면 다음 단추가 반짝인다
export const STARS = [2, 4, 6]; // 시간 제한: 친 낱말 수
export const PASS_WORDS = 2;

/** 획 하나를 더한 글자(더할 획이 없으면 null) — 표는 「글자 키우기」와 같은 것(jamoMerge.js ROWS)을 쓴다 */
export const addStroke = (ch) => mergeOf(ch, ch);

// ── 모음 합치기 표 ── 지금 모음에 단추 하나를 더하면 무엇이 되는가
// ㅚ+· =ㅘ, ㅠ+ㅣ =ㅝ: ㅗ+ㅏ(ㅣ·), ㅜ+ㅓ(·ㅣ)를 단추 순서대로 누를 때 거치는 길
export const VOWEL_ADD = {
  '': { '·': '·', ㅡ: 'ㅡ', ㅣ: 'ㅣ' },
  '·': { '·': '··', ㅡ: 'ㅗ', ㅣ: 'ㅓ' },
  '··': { ㅡ: 'ㅛ', ㅣ: 'ㅕ' },
  ㅣ: { '·': 'ㅏ' },
  ㅡ: { '·': 'ㅜ', ㅣ: 'ㅢ' },
  ㅏ: { '·': 'ㅑ', ㅣ: 'ㅐ' },
  ㅑ: { ㅣ: 'ㅒ' },
  ㅓ: { ㅣ: 'ㅔ' },
  ㅕ: { ㅣ: 'ㅖ' },
  ㅗ: { ㅣ: 'ㅚ' },
  ㅚ: { '·': 'ㅘ' },
  ㅘ: { ㅣ: 'ㅙ' },
  ㅜ: { '·': 'ㅠ', ㅣ: 'ㅟ' },
  ㅠ: { ㅣ: 'ㅝ' },
  ㅝ: { ㅣ: 'ㅞ' },
};
export const addVowel = (v, key) => (VOWEL_ADD[v || ''] || {})[key] || null;

// 겹받침 — 뒤에 모음이 오면 둘째 글자만 다음 글자의 첫소리로 넘어간다
const PAIRS = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };
const PAIR_OF = Object.fromEntries(Object.entries(PAIRS).map(([k, v]) => [v, k]));

const CHO_NO = Object.fromEntries(CHO);
const JUNG_NO = Object.fromEntries(JUNG);
const JONG_NO = Object.fromEntries(JONG.filter(([, n]) => n > 0));
const nameOf = (list, n) => list.find(([, no]) => no === n)[0];

// 단추 목록 → 자모 흐름: 「획 더하기」를 바로 앞 자음에 먼저 적용한다(모음 단추는 그대로)
function toJamo(keys) {
  const out = [];
  keys.forEach((k) => {
    if (k === STROKE) out.push(addStroke(out.pop()));
    else out.push(k);
  });
  return out;
}

/**
 * 단추 목록 → 모아 쓴 글자 목록. 일반 한글 입력기와 같은 규칙:
 * 자음은 먼저 앞 글자의 받침(겹받침)이 되고, 뒤에 모음이 오면 새 글자의 첫소리로 넘어간다.
 */
export function blocksOf(keys) {
  const out = [];
  let cur = { cho: '', jung: '', jong: '' };
  const flush = () => {
    if (!cur.cho && !cur.jung) return;
    const jung = JUNG_NO[cur.jung];
    out.push(cur.cho in CHO_NO && jung !== undefined
      ? compose(CHO_NO[cur.cho], jung, cur.jong ? JONG_NO[PAIR_OF[cur.jong] || cur.jong] : 0)
      : cur.cho + cur.jung);
  };
  const start = (next) => { flush(); cur = { cho: '', jung: '', jong: '', ...next }; };

  toJamo(keys).forEach((ch) => {
    if (!VOWELS.includes(ch)) {
      const jong = cur.jong + ch;
      if (cur.cho && cur.jung in JUNG_NO && (cur.jong ? jong in PAIR_OF : ch in JONG_NO)) cur.jong = jong;
      else start({ cho: ch });
      return;
    }
    if (cur.jong) {
      const moved = cur.jong.slice(-1);
      cur.jong = cur.jong.slice(0, -1);
      start({ cho: moved, jung: ch });
      return;
    }
    const jung = addVowel(cur.jung, ch);
    if (jung && (!cur.cho || cur.cho in CHO_NO)) cur.jung = jung;
    else start({ jung: ch });
  });
  flush();
  return out;
}
export const textOf = (keys) => blocksOf(keys).join('');

/** 단추 하나를 누른 뒤의 목록. 아무 일도 일어나지 않는 누름이면 ok: false 이고 목록은 그대로 */
export function press(keys, key) {
  if (key === ERASE) return keys.length ? { keys: keys.slice(0, -1), ok: true } : { keys, ok: false };
  if (key === STROKE) {
    const last = toJamo(keys).pop();
    return last && addStroke(last) ? { keys: [...keys, key], ok: true } : { keys, ok: false };
  }
  // ··· 은 어떤 모음도 되지 않는다
  if (key === DOT && blocksOf(keys).join('').endsWith('··')) return { keys, ok: false };
  if (!CONSONANTS.includes(key) && !VOWELS.includes(key)) return { keys, ok: false };
  return { keys: [...keys, key], ok: true };
}

/** 방금 누른 단추로 무엇이 바뀌었나: ['ㅁ', '획', 'ㅂ'] · ['ㅣ', '·', 'ㅏ']. 합쳐진 것이 없으면 null */
export function lastChange(keys) {
  const key = keys[keys.length - 1];
  const before = toJamo(keys.slice(0, -1));
  if (key === STROKE) return [before.pop(), key, toJamo(keys).pop()];
  if (!VOWELS.includes(key)) return null;
  let v = '';
  let prev = '';
  // 마지막 자음 뒤에 이어 누른 모음 단추만 다시 합쳐 본다
  const tail = [...before, key];
  tail.slice(tail.findLastIndex((ch) => !VOWELS.includes(ch)) + 1).forEach((ch) => {
    prev = addVowel(v, ch) ? v : '';
    v = addVowel(v, ch) || ch;
  });
  return prev ? [prev, key, v] : null;
}

// ── 낱말 → 눌러야 할 단추 순서 ── 표를 거꾸로 따라가며 뽑는다(순서를 따로 적어 두지 않는다)
const VOWEL_KEYS = {};
(function walk(v, keys) {
  Object.entries(VOWEL_ADD[v] || {}).forEach(([key, next]) => {
    VOWEL_KEYS[next] = [...keys, key];
    walk(next, VOWEL_KEYS[next]);
  });
})('', []);

function consonantKeys(ch) {
  if (ch === 'ㄹ') return [ch];
  const base = baseOf(ch);
  return base ? [base, ...Array(stageOf(ch)).fill(STROKE)] : null;
}

/** 이 글자판으로 칠 수 없는 글자(된소리 등)가 섞여 있으면 null */
export function keysFor(word) {
  const out = [];
  for (const syl of Array.from(word)) {
    const d = decompose(syl);
    if (!d) return null;
    const jong = d.jong ? nameOf(JONG, d.jong) : '';
    const parts = [
      consonantKeys(nameOf(CHO, d.cho)),
      VOWEL_KEYS[nameOf(JUNG, d.jung)],
      ...Array.from(PAIRS[jong] || jong).map(consonantKeys),
    ];
    if (parts.some((p) => !p)) return null;
    out.push(...parts.flat());
  }
  return out;
}

/** 지금까지 바르게 치고 있는가 — 글자마다 단추 순서가 하나뿐이라 앞부분이 같은지만 보면 된다 */
export function onTrack(word, keys) {
  const want = keysFor(word);
  return keys.length <= want.length && keys.every((k, i) => k === want[i]);
}
/** 반짝일 단추: 바르게 치고 있으면 다음 단추, 틀렸으면 「지우기」, 다 쳤으면 null */
export function hintKey(word, keys) {
  if (!onTrack(word, keys)) return ERASE;
  return keysFor(word)[keys.length] || null;
}
/** 언제 반짝이나: 첫 낱말은 늘, 그 뒤로는 틀렸거나 IDLE_SEC초 멈춰 있을 때만 */
export function shouldHint({ wordNo, word, keys, idleSec }) {
  return wordNo === 0 || !onTrack(word, keys) || idleSec >= IDLE_SEC;
}

/** 시간 제한 없이: 지우기를 적게 쓸수록 별이 많다(2번까지 ★3 · 6번까지 ★2 · 그 뒤 ★1) */
export function starsForErases(n) {
  if (n <= 2) return 3;
  return n <= 6 ? 2 : 1;
}
