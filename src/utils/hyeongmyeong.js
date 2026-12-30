// 「형명」 순수 계산 — 테스트용으로 따로 둔다. (2026-12-30)
// 근거: 한국민족문화대백과 「대기치」(『만기요람』) — 주작기·청룡기·백호기·현무기는 지휘용(소속한 모든 영에 명령).
//       「의장기」 — 현무기는 검정 바탕·북방, 주작기는 붉은 바탕·남방, 청룡기는 푸른 바탕·동방, 백호기는 흰 바탕·서방.
// 놀이: 장수가 깃발을 차례로 들면 그 순서를 기억해 똑같이 든다. 맞히면 신호가 하나씩 길어진다. (소리 없이 깃발만)
export const FLAGS = {
  hyeonmu: { name: '현무기', dir: '북', color: '#2b2b2b', ink: '#fff' },
  cheongnyong: { name: '청룡기', dir: '동', color: '#2f5fa8', ink: '#fff' },
  jujak: { name: '주작기', dir: '남', color: '#c23b2b', ink: '#fff' },
  baekho: { name: '백호기', dir: '서', color: '#f7f4ec', ink: '#333' },
};
export const FLAG_KEYS = ['hyeonmu', 'cheongnyong', 'jujak', 'baekho'];

export function extend(seq, rnd = Math.random) {
  const k = FLAG_KEYS[Math.min(FLAG_KEYS.length - 1, Math.floor(rnd() * FLAG_KEYS.length))];
  return [...seq, k];
}

// 따라 든 깃발 하나를 확인 — ok(아직 남음) · done(이번 신호 다 맞힘) · wrong
export function checkTap(seq, idx, key) {
  if (!seq.length || idx >= seq.length || seq[idx] !== key) return 'wrong';
  return idx + 1 === seq.length ? 'done' : 'ok';
}

// 깃발 하나를 보여 주는 시간 — 신호가 길어질수록 조금씩 빨라진다
export function showMs(len) {
  return Math.max(320, 700 - len * 30);
}
