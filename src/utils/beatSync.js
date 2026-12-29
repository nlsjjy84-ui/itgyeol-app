// 2026-12-29 박 맞추기(소리 늦음 자동 보정)
// 블루투스 이어폰·스피커는 소리가 0.1~0.3초 늦게 나온다. 소리를 듣고 누르는 사람은 늘 그만큼 늦게 누르게 되므로,
// 처음 몇 번 누른 시간을 보고 "이 기기는 소리가 몇 ms 늦다"를 스스로 알아내 판정 기준을 그만큼 옮긴다.
// 알아낸 값은 기기에 남겨 두어 다음 놀이(진법·탈춤)에도 그대로 쓴다.

export const KEEP = 7; // 최근 몇 번을 볼지
export const MIN_OFFSET = -60; // 일찍 누르는 버릇까지 조금 허용
export const MAX_OFFSET = 320; // 블루투스 지연이 아무리 커도 이 이상은 보지 않는다
const KEY = 'itgyeol.beatOffsetMs';

/** 가장 가까운 박과의 차이(ms). +면 늦게, -면 일찍 누른 것 */
export function nearestErr(t, beatMs) {
  if (!(beatMs > 0) || !Number.isFinite(t)) return 0;
  return t - Math.round(t / beatMs) * beatMs;
}

function median(a) {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * 누른 기록 하나로 보정값을 새로 정한다.
 * samples: 지금까지 모은 "전체 늦음"(보정값+남은 차이) 목록, offset: 지금 보정값,
 * err: 보정값을 뺀 뒤에도 남은 차이(nearestErr로 잰 값), beatMs: 박 사이 시간.
 * 박 사이의 한가운데쯤 누른 것(아무 때나 누른 것)은 배우지 않는다.
 */
export function learnOffset(samples, offset, err, beatMs) {
  const list = Array.isArray(samples) ? samples : [];
  if (!(beatMs > 0) || !Number.isFinite(err) || Math.abs(err) > beatMs * 0.4) return { samples: list, offset };
  const next = [...list, offset + err].slice(-KEEP);
  const raw = next.length >= 3 ? median(next) : offset; // 세 번은 모여야 옮긴다
  const clamped = Math.max(MIN_OFFSET, Math.min(MAX_OFFSET, raw));
  return { samples: next, offset: Math.round(clamped) };
}

/** 보정값을 빼고 박 판정: rel은 마지막 박 기준 몇 번째 박인지(0=방금 박, 1=다음 박) */
export function judgeShifted(sinceLast, beatMs, windowMs, offset = 0) {
  if (!(beatMs > 0) || !(windowMs >= 0) || !Number.isFinite(sinceLast)) return { onBeat: false, rel: 0, err: 0 };
  const shifted = sinceLast - offset;
  const rel = Math.round(shifted / beatMs);
  const err = shifted - rel * beatMs;
  return { onBeat: Math.abs(err) <= windowMs, rel, err };
}

export function loadOffset() {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) ? Math.max(MIN_OFFSET, Math.min(MAX_OFFSET, v)) : 0;
  } catch (e) {
    return 0;
  }
}

export function saveOffset(v) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, String(Math.round(v)));
  } catch (e) {
    /* 저장 못 해도 이번 놀이에서는 그대로 쓴다 */
  }
}
