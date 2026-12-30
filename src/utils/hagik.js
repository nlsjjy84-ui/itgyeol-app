// 「학익진」 놀이 순수 계산 — 테스트용.
// 근거(한국민족문화대백과 「한산도대첩」·조선왕조실록 사전 「한산전」): 좁은 견내량의 일본 수군을 한산도 앞 넓은 바다로 유인한 뒤,
// 전 함대를 돌려 학이 날개를 펼친 학익진으로 에워싸 공격했다.
// 게임: 대금 숨을 길게(꾹 누름) 불면 날개가 벌어지고, 적선이 넓은 바다(포위 구역)에 들어왔을 때 떼면 날개를 접어 에워싼다.
export const ZONE = [0.55, 0.82]; // 적선이 이 높이(0=견내량, 1=한산도)에 있을 때 접어야 포위
export const NEED = 0.6; // 이만큼은 날개가 벌어져 있어야 감쌀 수 있다
export const FILL_MS = 1500; // 끝까지 벌리는 데 걸리는 시간
export const BREATH_MS = 3200; // 숨이 이보다 길면 끊긴다

export function spreadAt(holdMs, fillMs = FILL_MS) {
  if (!(holdMs > 0)) return 0;
  return Math.min(1, holdMs / fillMs);
}

export function breathOut(holdMs, maxMs = BREATH_MS) {
  return holdMs > maxMs;
}

// 판마다: 적선이 내려오는 시간(점점 빨라짐)과 적선 수(점점 많아짐)
export function waveParams(wave) {
  const w = Math.max(0, wave);
  return { travelMs: Math.max(1700, 4200 - w * 260), ships: 1 + Math.floor(w / 3) };
}

/** 뗀 순간 판정: 'ok' 포위 · 'early' 아직 좁은 물길 · 'late' 지나쳐 버림 · 'narrow' 날개가 좁음 */
export function judgeRelease(enemyY, spread, zone = ZONE, need = NEED) {
  if (!Number.isFinite(enemyY) || enemyY < zone[0]) return 'early';
  if (enemyY > zone[1]) return 'late';
  if (!(spread >= need)) return 'narrow';
  return 'ok';
}
