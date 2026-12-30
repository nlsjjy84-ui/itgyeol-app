// 「글자 키우기」 순수 계산 — 테스트용으로 따로 둔다. (2026-12-30)
// 근거: 훈민정음 가획 — 기본 글자 ㄱ·ㄴ·ㅁ·ㅅ·ㅇ에 소리가 세질수록 획을 더해
//  1차 ㅋ·ㄷ·ㅂ·ㅈ·ㆆ, 2차 ㅌ·ㅍ·ㅊ·ㅎ을 만들었다(한국민족문화대백과 「가획자」 E0074521).

// 합치기 표: 한 줄이 한 소리 자리. 같은 글자 둘이 닿으면 바로 오른쪽 글자가 된다.
export const ROWS = [
  ['ㄱ', 'ㅋ'],
  ['ㄴ', 'ㄷ', 'ㅌ'],
  ['ㅁ', 'ㅂ', 'ㅍ'],
  ['ㅅ', 'ㅈ', 'ㅊ'],
  ['ㅇ', 'ㆆ', 'ㅎ'],
];
export const BASES = ROWS.map((r) => r[0]);
export const OLD_LETTER = 'ㆆ'; // 지금은 쓰지 않는 글자 — 화면에 「옛 글자」 꼬리표

const rowOf = (ch) => ROWS.find((r) => r.includes(ch)) || null;
export function baseOf(ch) {
  const r = rowOf(ch);
  return r ? r[0] : null;
}
export function stageOf(ch) {
  const r = rowOf(ch);
  return r ? r.indexOf(ch) : -1;
}
/** 같은 글자 둘을 합친 글자. 마지막 단계이거나 서로 다르면 null */
export function mergeOf(a, b) {
  const r = rowOf(a);
  if (!r || a !== b) return null;
  return r[r.indexOf(a) + 1] || null;
}

// ── 오늘의 낱말 ── 음절마다 [첫소리, 가운뎃소리, 받침]
// 첫 낱말은 「비녀」 — ㅂ은 ㅁ 둘을 합쳐야 나오므로, 누구나 가획을 한 번은 해 보고 통과한다(장주영 결정)
export const WORDS = [
  { word: '비녀', syl: [['ㅂ', 'ㅣ'], ['ㄴ', 'ㅕ']] },
  { word: '소고', syl: [['ㅅ', 'ㅗ'], ['ㄱ', 'ㅗ']] },
  { word: '보물', syl: [['ㅂ', 'ㅗ'], ['ㅁ', 'ㅜ', 'ㄹ']] },
  { word: '한글날', syl: [['ㅎ', 'ㅏ', 'ㄴ'], ['ㄱ', 'ㅡ', 'ㄹ'], ['ㄴ', 'ㅏ', 'ㄹ']] },
  { word: '문화재', syl: [['ㅁ', 'ㅜ', 'ㄴ'], ['ㅎ', 'ㅘ'], ['ㅈ', 'ㅐ']] },
  { word: '풍물놀이', syl: [['ㅍ', 'ㅜ', 'ㅇ'], ['ㅁ', 'ㅜ', 'ㄹ'], ['ㄴ', 'ㅗ', 'ㄹ'], ['ㅇ', 'ㅣ']] },
];

/** n번째(0부터) 낱말. 여섯 개를 다 채우면 처음 낱말로 돌아가 계속한다 */
export function wordAt(n) {
  return WORDS[n % WORDS.length];
}

/** 낱말 칸 목록 — 모음과 ㄹ(가획자가 아님)은 처음부터 채워 두고, 나머지 자음만 빈칸 */
export function slotsOf(word) {
  return word.syl.flatMap((parts, syl) => parts.map((ch, pos) => ({ syl, pos, ch, filled: !rowOf(ch) })));
}
export function neededOf(slots) {
  return slots.filter((s) => !s.filled).map((s) => s.ch);
}

/** 통 안에 내려앉은 글자로 빈칸을 채운다. 글자 하나는 한 칸만 채우고 통에서 빠진다 */
export function fillSlots(slots, balls) {
  const next = slots.map((s) => ({ ...s }));
  const taken = [];
  const rest = balls.filter((b) => {
    const slot = b.landed ? next.find((s) => !s.filled && s.ch === b.ch) : null;
    if (!slot) return true;
    slot.filled = true;
    taken.push(b);
    return false;
  });
  return { slots: next, balls: rest, taken };
}

/**
 * 첫 판 안내: 먼저 나온 ㄴ 두 개가 다 내려앉을 때까지는 칸을 채우지 않는다.
 * (「비녀」에 ㄴ이 필요해서, 그냥 두면 첫 ㄴ이 바로 빠져 둘을 붙여 볼 수 없다)
 */
export function guideHolds(balls) {
  return balls.length < 2 || balls.some((b) => !b.landed);
}

// ── 다음에 나올 글자 ── 지금 낱말에 필요한 줄의 기본 글자가 4배 더 자주 나온다(막히지 않게)
export const NEED_WEIGHT = 4;
export function pickNext(needed, rnd = Math.random) {
  const want = new Set(needed.map(baseOf));
  const weights = BASES.map((b) => (want.has(b) ? NEED_WEIGHT : 1));
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < BASES.length; i += 1) {
    r -= weights[i];
    if (r < 0) return BASES[i];
  }
  return BASES[BASES.length - 1];
}

/** 시간 제한이 있을 때, 이만큼(초) 지나면 저절로 떨어진다 — 낱말을 채울수록 조금씩 짧아진다 */
export function dropLimitSec(words) {
  return Math.max(3, 7 - words * 0.5);
}

// ── 통과 움직임(원 충돌) ── 단위는 px, 초
export const BOX_W = 280;
export const BOX_H = 350;
export const LINE_Y = 66; // 이 선 위로 넘치면 위험
export const DROP_Y = 30;
export const OVER_SEC = 2;
export const RADII = [23, 30, 38];
const GRAVITY = 1500;
const MAX_V = 900;
const STEP = 1 / 120;
const ITER = 8;

export const radiusOf = (ch) => RADII[Math.max(0, stageOf(ch))];
export const clampX = (x, r) => Math.max(r, Math.min(BOX_W - r, x));

export function makeBall(id, ch, x, y = DROP_Y) {
  const r = radiusOf(ch);
  return { id, ch, r, x: clampX(x, r), y, vx: 0, vy: 0, landed: false, over: 0 };
}

function separate(bs) {
  for (let i = 0; i < bs.length; i += 1) {
    for (let j = i + 1; j < bs.length; j += 1) {
      const a = bs[i];
      const b = bs[j];
      const min = a.r + b.r;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.01) { dx = 0.01 * (i % 2 ? 1 : -1); dy = -0.01; d = Math.hypot(dx, dy); }
      // 큰 글자는 덜 밀린다
      const wa = (b.r * b.r) / (a.r * a.r + b.r * b.r);
      const push = (min - d) / d;
      a.x -= dx * push * wa;
      a.y -= dy * push * wa;
      b.x += dx * push * (1 - wa);
      b.y += dy * push * (1 - wa);
      a.landed = true;
      b.landed = true;
    }
  }
}

/** dt초만큼 움직인 새 글자 목록 */
export function stepBalls(balls, dt) {
  const bs = balls.map((b) => ({ ...b }));
  const n = Math.max(1, Math.ceil(dt / STEP));
  const h = dt / n;
  if (!(h > 0)) return bs;
  for (let k = 0; k < n; k += 1) {
    const from = bs.map((b) => [b.x, b.y]);
    bs.forEach((b) => {
      b.x += b.vx * h;
      b.y += (b.vy + GRAVITY * h) * h;
    });
    for (let it = 0; it < ITER; it += 1) {
      separate(bs);
      bs.forEach((b) => {
        b.x = clampX(b.x, b.r);
        if (b.y > BOX_H - b.r) { b.y = BOX_H - b.r; b.landed = true; }
      });
    }
    bs.forEach((b, i) => {
      const drag = b.landed ? 0.985 : 1; // 구르다가 멈추게
      b.vx = Math.max(-MAX_V, Math.min(MAX_V, ((b.x - from[i][0]) / h) * drag));
      b.vy = Math.max(-MAX_V, Math.min(MAX_V, (b.y - from[i][1]) / h));
    });
  }
  return bs;
}

/** 닿아 있는 같은 글자 둘을 한 번씩 합친다. merged: 새로 생긴 글자들 */
export function mergeTouching(balls, nextId) {
  const used = new Set();
  const merged = [];
  let id = nextId;
  for (let i = 0; i < balls.length; i += 1) {
    for (let j = i + 1; j < balls.length; j += 1) {
      const a = balls[i];
      const b = balls[j];
      if (used.has(a.id) || used.has(b.id)) continue;
      const ch = mergeOf(a.ch, b.ch);
      if (!ch || Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 1.5) continue;
      used.add(a.id);
      used.add(b.id);
      const m = makeBall(id, ch, (a.x + b.x) / 2, (a.y + b.y) / 2);
      m.y = Math.min(m.y, BOX_H - m.r);
      m.landed = true;
      id += 1;
      merged.push(m);
    }
  }
  return { balls: merged.length ? [...balls.filter((b) => !used.has(b.id)), ...merged] : balls, merged, nextId: id };
}

/** 넘침 판정 — 글자 윗부분이 선을 넘은 채 이어진 시간을 재고, OVER_SEC초가 되면 끝 */
export function checkOver(balls, dt) {
  const next = balls.map((b) => ({ ...b, over: b.y - b.r < LINE_Y ? b.over + dt : 0 }));
  return { balls: next, warn: next.some((b) => b.over > 0.6), over: next.some((b) => b.over >= OVER_SEC) };
}
