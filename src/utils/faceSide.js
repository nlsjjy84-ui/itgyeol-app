// 옆모습 그림의 좌우 — 원본은 오른쪽(1)으로 가는 모습, 왼쪽으로 갈 때만 뒤집는다(-1). (2026-12-31)
// 을자진 놀이의 그림에만 쓴다. 부딪힘·빠르기 같은 놀이 규칙은 euljaSnake.js에 있고 여기서는 다루지 않는다.
export const RIGHT = 1;
export const LEFT = -1;
export const SIDE_MIN = 0.25; // 좌우 성분이 이보다 작으면(거의 위·아래) 직전 방향을 그대로 — 깜빡이지 않게

/** side: 가는 방향의 좌우 성분(-1~1). prev: 직전 방향 */
export function faceSide(side, prev = RIGHT) {
  if (Math.abs(side) < SIDE_MIN) return prev;
  return side < 0 ? LEFT : RIGHT;
}

/**
 * 머리와 몸 전체의 좌우. 머리는 진행 방향(ang)으로, 몸은 바로 앞사람과의 x 차이로 정한다.
 * gap: 줄에서 사람 사이 거리 — x 차이를 이걸로 나눠 -1~1로 본다. prev: 직전 결과
 */
export function lineSides(head, ang, body, gap, prev = { head: RIGHT, body: [] }) {
  const h = faceSide(Math.cos(ang), prev.head);
  const sides = [];
  body.forEach((p, i) => {
    const front = i === 0 ? head : body[i - 1];
    // 막 붙은 사람은 직전 방향이 없으므로 앞사람을 따른다
    const before = prev.body[i] || (i === 0 ? h : sides[i - 1]);
    sides.push(faceSide((front.x - p.x) / gap, before));
  });
  return { head: h, body: sides };
}
