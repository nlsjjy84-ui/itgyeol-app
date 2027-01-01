// 조이스틱 + 버튼 3개(A·B·C)의 순수 계산 (2027-01-01) — 화면 부품은 components/controls/GamePad.js
// 놀이 규칙은 여기 두지 않는다. 다른 판에서도 그대로 쓸 수 있게 방향·세기·눌림만 다룬다.

export const STICK_R = 46; // 조이스틱 반지름(px) — 여기까지 끌면 세기 1
export const DEAD = 0.12; // 가운데 죽은 구간 — 손이 조금 떨려도 움직이지 않게
export const HIT_PAD = 8; // 버튼 둘레 여유(px)

export const STILL = Object.freeze({ x: 0, y: 0, mag: 0 });

/** 끈 거리(px) → 방향(길이 1)과 세기 0~1. 죽은 구간을 지난 곳부터 0에서 서서히 커진다 */
export function stickVector(dx, dy, radius = STICK_R, dead = DEAD) {
  const d = Math.hypot(dx, dy);
  const r = d / radius;
  if (!(r > dead)) return STILL;
  return { x: dx / d, y: dy / d, mag: Math.min(1, (r - dead) / (1 - dead)) };
}

const MOVE = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
const BUTTON = { Enter: 'A', NumpadEnter: 'A', ShiftLeft: 'B', ShiftRight: 'B', Space: 'C' };

// e.code(자판 자리)로 본다 — 한글 입력 상태여도 W A S D가 그대로 먹는다
export const isMoveKey = (code) => Object.prototype.hasOwnProperty.call(MOVE, code);
export const buttonOfKey = (code) => (Object.prototype.hasOwnProperty.call(BUTTON, code) ? BUTTON[code] : null);
export const isPadKey = (code) => isMoveKey(code) || buttonOfKey(code) !== null;

/** 눌린 키(code) 집합 → 방향. W와 ↑를 같이 눌러도 한 번으로 치고, 대각선은 길이 1로 맞춘다 */
export function keysVector(codes) {
  let x = 0;
  let y = 0;
  for (const c of codes) {
    if (!isMoveKey(c)) continue;
    x += MOVE[c][0];
    y += MOVE[c][1];
  }
  x = Math.sign(x);
  y = Math.sign(y);
  const d = Math.hypot(x, y);
  return d ? { x: x / d, y: y / d, mag: 1 } : STILL;
}

/** 버튼 자리 — 패드 오른쪽 아래. 큰 A, 그 왼쪽에 작은 B·C */
export function buttonSpots(w, h) {
  return {
    A: { x: w - 52, y: h - 64, r: 42 },
    B: { x: w - 134, y: h - 34, r: 28 },
    C: { x: w - 130, y: h - 98, r: 28 },
  };
}

/** (x, y)에 있는 버튼 이름. 여유가 겹치면 더 가까운 쪽 */
export function buttonAt(x, y, spots) {
  let best = null;
  let bestD = HIT_PAD;
  Object.keys(spots).forEach((k) => {
    const s = spots[k];
    const d = Math.hypot(x - s.x, y - s.y) - s.r;
    if (d <= bestD) {
      best = k;
      bestD = d;
    }
  });
  return best;
}

export const IDLE_PAD = Object.freeze({ stick: null, held: Object.freeze({}) });

/**
 * 손가락마다 맡은 일을 나눈다(멀티 터치). 한번 맡은 일은 손을 뗄 때까지 바뀌지 않는다.
 *   버튼 위에서 시작 → 그 버튼 / 왼쪽 절반에서 시작 → 조이스틱 / 나머지 → 무시
 * pad: { stick: { id, ox, oy, x, y } | null, held: { A: 손가락번호, … } }
 * ev:  { type: 'start'|'move'|'end', touches: 지금 닿아 있는 전부, changed: 이번에 바뀐 것 }  — 좌표는 패드 왼쪽 위 기준
 * layout: { w, h }
 */
export function routeTouches(pad, ev, layout) {
  const gone = ev.type === 'end' ? ev.changed.map((t) => t.id) : [];
  const now = ev.touches.filter((t) => !gone.includes(t.id));
  const on = new Map(now.map((t) => [t.id, t]));
  let stick = null;
  if (pad.stick && on.has(pad.stick.id)) {
    const t = on.get(pad.stick.id);
    stick = { ...pad.stick, x: t.x, y: t.y };
  }
  const held = {};
  Object.keys(pad.held).forEach((k) => {
    if (on.has(pad.held[k])) held[k] = pad.held[k];
  });
  if (ev.type === 'start') {
    const spots = buttonSpots(layout.w, layout.h);
    const busy = new Set([...Object.values(held), ...(stick ? [stick.id] : [])]);
    ev.changed.forEach((t) => {
      if (busy.has(t.id) || t.x < 0 || t.y < 0 || t.x > layout.w || t.y > layout.h) return;
      const b = buttonAt(t.x, t.y, spots);
      if (b) {
        if (!(b in held)) held[b] = t.id;
      } else if (t.x < layout.w / 2 && !stick) {
        stick = { id: t.id, ox: t.x, oy: t.y, x: t.x, y: t.y };
      }
    });
  }
  return { stick, held };
}

export const padVector = (pad) => (pad.stick ? stickVector(pad.stick.x - pad.stick.ox, pad.stick.y - pad.stick.oy) : STILL);

/** 새로 눌린 버튼들 */
export const newlyDown = (before, after) => Object.keys(after).filter((k) => !(k in before));
