// 「장단에 맞춰 대형 바꾸기」 박 판정 — 순수 계산(테스트용으로 따로 둔다)
// sinceLast: 마지막 박에서 지난 시간(ms), beatMs: 박 사이 시간, windowMs: 맞았다고 보는 너비
// 돌려주는 값: { onBeat, which } — which는 'last'(방금 친 박) | 'next'(곧 올 박) | null
export function judgeBeat(sinceLast, beatMs, windowMs) {
  if (!(beatMs > 0) || !(windowMs >= 0) || !(sinceLast >= 0)) return { onBeat: false, which: null };
  if (sinceLast <= windowMs) return { onBeat: true, which: 'last' };
  if (beatMs - sinceLast <= windowMs) return { onBeat: true, which: 'next' };
  return { onBeat: false, which: null };
}

// 박에 맞으면 한 걸음 앞으로, 엇박이면 한 걸음 뒤로(0 아래로는 안 감)
export function stepAfter(progress, onBeat, steps) {
  if (onBeat) return Math.min(steps, progress + 1);
  return Math.max(0, progress - 1);
}
