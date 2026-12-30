// 「을자진 — 상쇠 따라 줄 잇기」 순수 계산 (2026-12-30)
// 상쇠(머리)가 마당을 돌며 치배를 하나씩 줄 뒤에 붙인다. 뒷사람은 앞사람이 지나간 자취를 그대로 따라간다.
// 마당 좌표는 0~1(정사각형). 모든 함수는 화면과 상관없이 시험할 수 있게 순수 함수로 둔다.
export const GAP = 0.072; // 줄에서 사람 사이 거리(동그라미가 겹쳐 글자가 가리지 않게)
export const R_BODY = 0.028; // 사람 하나의 반지름
export const R_PICK = 0.05; // 치배에 닿았다고 보는 거리
export const WALL = 0.03; // 마당 끝 여유
export const MAX_TURN = 4.2; // 초당 최대 회전(라디안) — 너무 꺾이지 않고 구불구불 돌게
export const TOOLS = ['징', '장구', '북', '소고'];

export function speedFor(len) {
  // 줄이 길어질수록 조금씩 빨라진다(최대 0.42/초)
  return Math.min(0.42, 0.24 + len * 0.012);
}

// 지금 방향(ang)을 목표 방향(target) 쪽으로 최대 maxStep만큼 돌린다 — 짧은 쪽으로
export function steer(ang, target, maxStep) {
  let d = target - ang;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  if (Math.abs(d) <= maxStep) return target;
  return ang + Math.sign(d) * maxStep;
}

// 머리 자취(최근이 앞) 위에서 n명을 GAP 간격으로 세운다
export function placeOnPath(history, n, gap = GAP) {
  const out = [];
  if (!history.length || n <= 0) return out;
  let need = gap;
  let acc = 0;
  for (let i = 1; i < history.length && out.length < n; i += 1) {
    const a = history[i - 1];
    const b = history[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    while (seg > 0 && acc + seg >= need && out.length < n) {
      const t = (need - acc) / seg;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      need += gap;
    }
    acc += seg;
  }
  // 자취가 모자라면 맨 끝 자리에 겹쳐 세운다(막 시작했을 때)
  const last = history[history.length - 1];
  while (out.length < n) out.push({ x: last.x, y: last.y });
  return out;
}

export function hitWall(p) {
  return p.x < WALL || p.x > 1 - WALL || p.y < WALL || p.y > 1 - WALL;
}

// 내 줄에 부딪혔는지 — 바로 뒤 두 사람은 빼고 본다. 부딪힌 사람의 번호(0부터) 또는 -1
export function hitSelf(head, body, skip = 2) {
  for (let i = skip; i < body.length; i += 1) {
    if (Math.hypot(body[i].x - head.x, body[i].y - head.y) < R_BODY * 1.6) return i;
  }
  return -1;
}

export function touches(head, pick) {
  return !!pick && Math.hypot(pick.x - head.x, pick.y - head.y) < R_PICK;
}

// 다음 치배 자리 — 마당 안, 머리·줄과 떨어진 곳
export function spawnPick(rnd, head, body) {
  for (let k = 0; k < 40; k += 1) {
    const p = { x: 0.12 + rnd() * 0.76, y: 0.12 + rnd() * 0.76 };
    const far = Math.hypot(p.x - head.x, p.y - head.y) > 0.22 && body.every((b) => Math.hypot(p.x - b.x, p.y - b.y) > 0.08);
    if (far) return p;
  }
  return { x: 1 - head.x > 0.5 ? 0.8 : 0.2, y: 1 - head.y > 0.5 ? 0.8 : 0.2 };
}

// 부딪힌 뒤 — 줄은 부딪힌 사람 앞까지만 남는다(벽이면 그대로). 남는 사람 수
export function cutAt(len, hitIndex) {
  return hitIndex < 0 ? len : Math.max(0, Math.min(len, hitIndex));
}
