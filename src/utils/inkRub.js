// 「먹 바르고 문질러 찍기」 순수 계산 — 테스트용으로 따로 둔다. (2026-12-31)
// 근거: 먹솔로 인판에 먹을 바르고 종이를 올린 뒤 마렵(인체)으로 문질러 찍었다(한국민족문화대백과 「마렵」 E0080212).
// 판을 8×5칸으로 나눠 칸마다 먹 양(ink)과 문지른 정도(rub)를 0~1로 쌓는다. 자리는 칸 단위(x 0~8, y 0~5).

export const COLS = 8;
export const ROWS = 5;
export const WORD_ROWS = ['팔만대', '장경'];
export const BRUSH_R = 0.9; // 솔의 반지름(칸)
const ADD = 0.14; // 한 칸 길이를 쓸 때 쌓이는 양 — 한 번 지나가면 약 0.28(두세 번이 알맞다)
const DAB = 0.04; // 움직이지 않고 톡 댔을 때
const STEP = 0.1; // 쓸고 간 길을 이만큼씩(칸) 잘게 나눠 쌓는다

export const NONE = 0.1; // 이보다 적으면 찍히지 않음
export const ENOUGH = 0.35; // 이보다 적으면 흐림 — 판 끝에서 손가락이 멈추면 가장자리 칸은 덜 쌓이므로, 그래도 두 번이면 넉넉하게
export const TOO_MUCH = 0.9; // 먹이 이보다 많으면 번짐
export const PASS = 60;
export const STARS = [60, 80, 95];

export const newBoard = () => ({ ink: Array(COLS * ROWS).fill(0), rub: Array(COLS * ROWS).fill(0) });

function dab(values, x, y, amount) {
  return values.map((v, i) => {
    const d = Math.hypot((i % COLS) + 0.5 - x, Math.floor(i / COLS) + 0.5 - y);
    return d < BRUSH_R ? Math.min(1, v + amount) : v;
  });
}
/** 손가락이 from에서 to로 쓸고 간 뒤의 값. from이 없으면 톡 댄 것. 쌓이는 양은 움직인 길이만큼 */
export function sweep(values, from, to) {
  if (!from) return dab(values, to.x, to.y, DAB);
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const n = Math.max(1, Math.ceil(len / STEP));
  let out = values;
  for (let k = 0; k < n; k += 1) {
    const u = (k + 0.5) / n;
    out = dab(out, from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u, (ADD * len) / n);
  }
  return out;
}

/** 한 칸이 어떻게 찍혔나: blank 비었음 · faint 흐림 · good 고름 · smudge 번짐 */
export function printCell(ink, rub) {
  if (ink < NONE || rub < NONE) return 'blank';
  if (ink > TOO_MUCH) return 'smudge';
  return ink < ENOUGH || rub < ENOUGH ? 'faint' : 'good';
}
/** 찍힌 진하기 0~1 (그림 그릴 때) */
export function density(ink, rub) {
  if (printCell(ink, rub) === 'blank') return 0;
  return Math.min(1, ink / ENOUGH) * Math.min(1, rub / ENOUGH);
}

/** 종이를 들춰 뒤집으면 판과 좌우가 바뀐다 */
export const flip = (values) => values.map((_, i) => values[Math.floor(i / COLS) * COLS + (COLS - 1 - (i % COLS))]);

/** 찍힌 종이: 종이에서 본 자리 차례의 칸 상태 + 상태마다 칸 수 + 고르게 찍힌 비율(%) */
export function printResult({ ink, rub }) {
  const cells = flip(ink.map((v, i) => printCell(v, rub[i])));
  const count = { good: 0, blank: 0, faint: 0, smudge: 0 };
  cells.forEach((c) => { count[c] += 1; });
  return { cells, count, percent: Math.floor((count.good * 100) / cells.length) };
}
/** 가장 많은 흠. 흠이 없으면 null */
export function worstFault(count) {
  const [kind, n] = ['blank', 'faint', 'smudge'].map((k) => [k, count[k]]).sort((a, b) => b[1] - a[1])[0];
  return n > 0 ? kind : null;
}

/** 칸 사이를 부드럽게 이어 읽기(그림용) */
export function smoothAt(values, x, y) {
  const cx = Math.max(0, Math.min(COLS - 1, x - 0.5));
  const cy = Math.max(0, Math.min(ROWS - 1, y - 0.5));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(COLS - 1, x0 + 1);
  const y1 = Math.min(ROWS - 1, y0 + 1);
  const at = (c, r) => values[r * COLS + c];
  const top = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * (cx - x0);
  const low = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * (cx - x0);
  return top + (low - top) * (cy - y0);
}
