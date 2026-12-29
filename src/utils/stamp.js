// 「내 도장 만들어 찍기」 순수 계산 — 한글 조합과 찍힌 자국 판정(테스트용으로 따로 둔다)

// 고를 수 있는 자모 — 2026-12-29 넓힘: 첫소리 19 · 가운뎃소리 21 · 받침 27+없음 = 한글 11,172자 전부
// 값은 유니코드 조합 번호. 자주 쓰는 기본 자모를 앞에, 쌍자음·겹모음·겹받침을 뒤에 둔다.
export const CHO = [['ㄱ', 0], ['ㄴ', 2], ['ㄷ', 3], ['ㄹ', 5], ['ㅁ', 6], ['ㅂ', 7], ['ㅅ', 9], ['ㅇ', 11], ['ㅈ', 12], ['ㅊ', 14], ['ㅋ', 15], ['ㅌ', 16], ['ㅍ', 17], ['ㅎ', 18],
  ['ㄲ', 1], ['ㄸ', 4], ['ㅃ', 8], ['ㅆ', 10], ['ㅉ', 13]];
export const JUNG = [['ㅏ', 0], ['ㅑ', 2], ['ㅓ', 4], ['ㅕ', 6], ['ㅗ', 8], ['ㅛ', 12], ['ㅜ', 13], ['ㅠ', 17], ['ㅡ', 18], ['ㅣ', 20],
  ['ㅐ', 1], ['ㅒ', 3], ['ㅔ', 5], ['ㅖ', 7], ['ㅘ', 9], ['ㅙ', 10], ['ㅚ', 11], ['ㅝ', 14], ['ㅞ', 15], ['ㅟ', 16], ['ㅢ', 19]];
export const JONG = [['없음', 0], ['ㄱ', 1], ['ㄴ', 4], ['ㄷ', 7], ['ㄹ', 8], ['ㅁ', 16], ['ㅂ', 17], ['ㅅ', 19], ['ㅇ', 21], ['ㅈ', 22], ['ㅊ', 23], ['ㅋ', 24], ['ㅌ', 25], ['ㅍ', 26], ['ㅎ', 27],
  ['ㄲ', 2], ['ㅆ', 20], ['ㄳ', 3], ['ㄵ', 5], ['ㄶ', 6], ['ㄺ', 9], ['ㄻ', 10], ['ㄼ', 11], ['ㄽ', 12], ['ㄾ', 13], ['ㄿ', 14], ['ㅀ', 15], ['ㅄ', 18]];

export const MAX_LETTERS = 3; // 도장 한 면(약 2×2cm)에 읽히게 새길 수 있는 글자 수
export const SHAPES = ['square', 'round']; // 네모 · 동그라미

// 초성·중성·종성 번호로 한 글자를 짓는다(범위를 벗어나면 null)
export function compose(cho, jung, jong = 0) {
  if (![cho, jung, jong].every(Number.isInteger)) return null;
  if (cho < 0 || cho > 18 || jung < 0 || jung > 20 || jong < 0 || jong > 27) return null;
  return String.fromCharCode(0xac00 + (cho * 21 + jung) * 28 + jong);
}

// 먹(인주)과 누르는 힘이 알맞은 범위
export const INK_ZONE = [0.45, 0.85];
export const PRESS_ZONE = [0.5, 0.9];

function off(v, [lo, hi]) {
  if (!Number.isFinite(v)) return 1;
  if (v < lo) return lo - v;
  if (v > hi) return v - hi;
  return 0;
}

// 찍힌 자국 판정: 먹 양(ink)과 누른 힘(press)은 0~1.3
// 돌려주는 값: { ok, clarity(0~1), why: 'ok'|'faint'|'blot'|'light'|'smudge' }
export function judgePrint(ink, press, tolerance = 0.06) {
  const oi = off(ink, INK_ZONE);
  const op = off(press, PRESS_ZONE);
  const clarity = Math.max(0, Math.min(1, 1 - (oi + op) * 2));
  let why = 'ok';
  if (oi > tolerance) why = ink < INK_ZONE[0] || !Number.isFinite(ink) ? 'faint' : 'blot';
  else if (op > tolerance) why = press < PRESS_ZONE[0] || !Number.isFinite(press) ? 'light' : 'smudge';
  return { ok: why === 'ok', clarity, why };
}

// 한 글자(완성형 한글)를 번호로 나눈다 — 한글이 아니면 null
export function decompose(ch) {
  if (typeof ch !== 'string' || ch.length !== 1) return null;
  const n = ch.charCodeAt(0) - 0xac00;
  if (n < 0 || n > 11171) return null;
  return { cho: Math.floor(n / 588), jung: Math.floor((n % 588) / 28), jong: n % 28 };
}

// 직접 쓴 글을 도장 글자로: 완성형 한글만 남기고 앞에서부터 최대 MAX_LETTERS자
export function parseWord(text) {
  return Array.from(String(text || ''))
    .map(decompose)
    .filter(Boolean)
    .slice(0, MAX_LETTERS);
}

// 글자 목록 → 도장에 새길 낱말
export function wordOf(letters) {
  return (letters || []).map((l) => compose(l.cho, l.jung, l.jong)).filter(Boolean).join('');
}
