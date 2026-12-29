// 「내 도장 만들어 찍기」 순수 계산 — 한글 조합과 찍힌 자국 판정(테스트용으로 따로 둔다)

// 고를 수 있는 자모 — 2026-12-29 넓힘: 첫소리 19 · 가운뎃소리 21 · 받침 27+없음 = 한글 11,172자 전부
// 값은 유니코드 조합 번호. 자주 쓰는 기본 자모를 앞에, 쌍자음·겹모음·겹받침을 뒤에 둔다.
export const CHO = [['ㄱ', 0], ['ㄴ', 2], ['ㄷ', 3], ['ㄹ', 5], ['ㅁ', 6], ['ㅂ', 7], ['ㅅ', 9], ['ㅇ', 11], ['ㅈ', 12], ['ㅊ', 14], ['ㅋ', 15], ['ㅌ', 16], ['ㅍ', 17], ['ㅎ', 18],
  ['ㄲ', 1], ['ㄸ', 4], ['ㅃ', 8], ['ㅆ', 10], ['ㅉ', 13]];
export const JUNG = [['ㅏ', 0], ['ㅑ', 2], ['ㅓ', 4], ['ㅕ', 6], ['ㅗ', 8], ['ㅛ', 12], ['ㅜ', 13], ['ㅠ', 17], ['ㅡ', 18], ['ㅣ', 20],
  ['ㅐ', 1], ['ㅒ', 3], ['ㅔ', 5], ['ㅖ', 7], ['ㅘ', 9], ['ㅙ', 10], ['ㅚ', 11], ['ㅝ', 14], ['ㅞ', 15], ['ㅟ', 16], ['ㅢ', 19]];
export const JONG = [['없음', 0], ['ㄱ', 1], ['ㄴ', 4], ['ㄷ', 7], ['ㄹ', 8], ['ㅁ', 16], ['ㅂ', 17], ['ㅅ', 19], ['ㅇ', 21], ['ㅈ', 22], ['ㅊ', 23], ['ㅋ', 24], ['ㅌ', 25], ['ㅍ', 26], ['ㅎ', 27],
  ['ㄲ', 2], ['ㅆ', 20], ['ㄳ', 3], ['ㄵ', 5], ['ㄶ', 6], ['ㄺ', 9], ['ㄻ', 10], ['ㄼ', 11], ['ㄽ', 12], ['ㄾ', 13], ['ㄿ', 14], ['ㅀ', 15], ['ㅄ', 18]];

// 2026-12-29 넓힘(3→8): 외국인 이름은 한글로 써도 「크리스토퍼」「알렉산드라」처럼 길다.
// 넷부터는 옛 낙관처럼 두 줄로 나눠 새긴다(sealRows).
export const MAX_LETTERS = 8;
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

// 도장면에 새길 줄 나누기: 1~3자는 한 줄, 4자부터는 두 줄(윗줄이 같거나 한 자 더 많게)
// 예) 「장주영」→['장주영'], 「크리스토퍼」→['크리스','토퍼']
export function sealRows(word) {
  const ch = Array.from(String(word || ''));
  if (ch.length <= 3) return ch.length ? [ch.join('')] : [];
  const top = Math.ceil(ch.length / 2);
  return [ch.slice(0, top).join(''), ch.slice(top).join('')];
}

// 2026-12-29 크기: 도장집 단위 「푼」(1푼 = 3mm, 한 변). 막도장은 4~6푼, 낙관·사각 도장은 10푼 이상도 쓴다.
// 기본은 7~8푼(장주영 결정). 글자 수에 맞춰 추천하고, 사용자가 바꿀 수 있다. 값은 order.js stampPrice.
// 사용자가 고른다(5~10푼). 작은 크기도 값은 기본가 — order.js stampPrice
export const SIZES_PUN = [5, 6, 7, 8, 9, 10];
export const COIN_100_MM = 24; // 100원 동전 지름(한국은행 24.00mm) — 크기 비교 기준
export const LAYOUTS = ['row', 'col']; // 가로 · 세로(옛 낙관: 오른쪽 줄부터 위→아래)

// 추천 크기: 1~3자 7푼(21mm) · 4~6자 8푼(24mm) · 7~8자 10푼(30mm — 한 줄 넷이라 이보다 작으면 획이 뭉개짐)
export function suggestSize(n) {
  if (!(n > 3)) return 7;
  if (n <= 6) return 8;
  return 10;
}

// 2026-12-29 글씨체: 사용자가 고른다(추천 없음 — 글자 수별로 어울리는 서체를 정한 자료를 찾지 못해 근거 없는 ★은 뺐다)
// round 둥근 글씨(잇결 기본) · myeongjo 명조 · song 옛 활자(송명) · brush 붓글씨 · gothic 굵은 고딕
export const STAMP_FONTS = ['round', 'myeongjo', 'song', 'brush', 'gothic'];

// 「인(印)」 붙이기 — 도장 관행: 세 글자 이름 + 인 = 네 글자([아무개인]),
// 전자도장도 5·7글자는 「인」을 붙여 6·8글자로 칸을 맞춘다. 홀수(3·5·7자)일 때만 고를 수 있다.
export function canAddIn(n) {
  return n === 3 || n === 5 || n === 7;
}
export function withIn(word, on) {
  const n = Array.from(String(word || '')).length;
  return on && canAddIn(n) ? `${word}인` : String(word || '');
}
