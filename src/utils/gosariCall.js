// 「고사리꺾기」 메기고 받기 — 순수 계산(테스트용)
// 근거: 강강술래는 노래와 놀이가 하나 — 한 사람이 메기고 여러 사람이 「강강술래」 후렴을 받는다(한국민족문화대백과·국립국악원 편보),
// 느린 진양에서 중모리·중중모리·자진모리로 점점 빨라진다. 고사리꺾기는 앞사람부터 한 명씩 팔 위를 넘어간다.
// 게임: 메김(노랫말)이 끝나면 내가 「강강술래!」로 받는다 → 받을 때마다 한 사람이 팔을 넘어 줄이 말려 든다.
export const TEMPOS = [
  { name: '진양', mekim: 2400, win: 1300 },
  { name: '중모리', mekim: 1800, win: 1000 },
  { name: '중중모리', mekim: 1400, win: 800 },
  { name: '자진모리', mekim: 1000, win: 620 },
];
export const PER_TEMPO = 5; // 다섯 사람 넘길 때마다 장단이 한 단계 빨라진다

export function tempoIndex(rolled) {
  return Math.min(TEMPOS.length - 1, Math.floor(Math.max(0, rolled) / PER_TEMPO));
}

/**
 * 받는 때 판정. t = 메김 시작부터 누른 시각(ms).
 * 메김 중에 누르면 'early'(남의 소리에 끼어듦), 메김이 끝나고 받는 창 안이면 'ok', 그 뒤면 'late'.
 */
export function judgeAnswer(t, mekim, win) {
  if (!Number.isFinite(t) || t < mekim) return 'early';
  if (t <= mekim + win) return 'ok';
  return 'late';
}
