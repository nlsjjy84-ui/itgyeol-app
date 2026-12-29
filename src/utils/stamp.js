// 「내 도장 만들어 찍기」 순수 계산 — 한글 조합과 찍힌 자국 판정(테스트용으로 따로 둔다)

// 고를 수 있는 자모(기본 자음 14 · 기본 모음 10 · 받침 7) — 값은 유니코드 조합 번호
export const CHO = [['ㄱ', 0], ['ㄴ', 2], ['ㄷ', 3], ['ㄹ', 5], ['ㅁ', 6], ['ㅂ', 7], ['ㅅ', 9], ['ㅇ', 11], ['ㅈ', 12], ['ㅊ', 14], ['ㅋ', 15], ['ㅌ', 16], ['ㅍ', 17], ['ㅎ', 18]];
export const JUNG = [['ㅏ', 0], ['ㅑ', 2], ['ㅓ', 4], ['ㅕ', 6], ['ㅗ', 8], ['ㅛ', 12], ['ㅜ', 13], ['ㅠ', 17], ['ㅡ', 18], ['ㅣ', 20]];
export const JONG = [['없음', 0], ['ㄱ', 1], ['ㄴ', 4], ['ㄹ', 8], ['ㅁ', 16], ['ㅂ', 17], ['ㅇ', 21]];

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
