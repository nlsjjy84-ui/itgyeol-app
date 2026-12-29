// 2026-12-29 「내 최고 기록」과 별 — 남과 비교하는 등수는 두지 않고, 내가 나아지는 것만 보여 준다(장주영 결정).
// 근거: 같은 고리를 목적 없이 반복하면 지루해진다 → 진행(progression)이 필요하다(게임 설계 자료).
const PREFIX = 'itgyeol.best.';

/** 별 수: thresholds = [★1, ★2, ★3] 기준값(오름차순) */
export function starsFor(value, thresholds) {
  if (!Number.isFinite(value) || !Array.isArray(thresholds)) return 0;
  return thresholds.filter((t) => value >= t).length;
}

/** 새 기록인지와 저장할 값 */
export function nextBest(prev, value) {
  const p = Number.isFinite(prev) ? prev : 0;
  return { best: Math.max(p, value || 0), isNew: (value || 0) > p };
}

export function loadBest(key) {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const v = Number(localStorage.getItem(PREFIX + key));
    return Number.isFinite(v) ? v : 0;
  } catch (e) {
    return 0;
  }
}

export function saveBest(key, v) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(PREFIX + key, String(v));
  } catch (e) {
    /* 저장 못 해도 놀이는 그대로 */
  }
}
