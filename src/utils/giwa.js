// 「기와밟기(놋다리밟기)」 순수 계산 — 테스트용으로 따로 둔다.
// 실제 놀이(한국민족문화대백과 「안동 놋다리밟기」·「기와밟기」): 모두 허리를 굽혀 앞사람 허리를 안고 줄을 만들고,
// 공주가 그 등을 밟고 지나간다. 공주가 지나간 사람은 일어나 행렬의 맨 앞에 가서 다시 허리를 굽힌다 — 그래서 다리가 끝없이 이어진다.
// 상태: n(등의 수) · r(공주가 서 있는 등 — 0이 맨 뒤) · steps(밟은 걸음) · miss(실수)
export function makeBridge(n = 5) {
  return { n, r: 0, steps: 0, miss: 0 };
}

// 장단 한 박마다 공주가 한 걸음 앞 등으로 — 앞에 등이 없으면 발을 헛디뎌 휘청(실수 1)하고 제자리.
// 제자리에 두는 까닭: 맨 뒤로 되돌리면 이미 센 등을 다시 밟으며 걸음이 공짜로 늘어난다(시험에서 확인).
export function beat(s) {
  if (s.r + 1 < s.n) return { s: { ...s, r: s.r + 1, steps: s.steps + 1 }, event: 'step' };
  return { s: { ...s, miss: s.miss + 1 }, event: 'fall' };
}

// 맨 뒤 사람을 앞으로 보내기 — 공주가 이미 지나간 사람(r>0)만 일어날 수 있다.
// 공주가 밟고 있는 사람(맨 뒤)이 일어나면 공주가 휘청 → 실수
export function sendFront(s) {
  if (s.r > 0) return { s: { ...s, r: s.r - 1 }, event: 'sent' };
  return { s: { ...s, miss: s.miss + 1 }, event: 'blocked' };
}
