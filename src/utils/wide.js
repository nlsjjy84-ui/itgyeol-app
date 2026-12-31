// 넓은 화면(가로 900px 이상) 배치 기준 — 홈 화면과 놀이 고르기 띠가 함께 쓴다. 그보다 좁으면 폰 배치 그대로.
export const WIDE_MIN = 900;
export const BODY_MAX = 1120; // 본문 최대 너비
export const isWide = (width) => width >= WIDE_MIN;
/** 홈의 놀이 판 격자 열 수: 1120px부터 3열, 900~1119px은 2열, 그 아래는 한 줄에 하나 */
export function homeCols(width) {
  if (!isWide(width)) return 1;
  return width >= BODY_MAX ? 3 : 2;
}
