// 「오행진」 순수 계산 — 테스트용으로 따로 둔다. (2026-12-30)
// 근거:
//  · 조선왕조실록 주석·국가유산진흥원 「오위진법 오행원리」: 방진=토(土), 원진=금(金), 곡진=수(水), 직진=목(木), 예진=화(火).
//    상극의 원리는 수는 화를, 화는 금을, 금은 목을, 목은 토를, 토는 수를 이긴다.
//  · 『진설문답』: 적이 예진으로 돌진해 오면 곡진으로 맞선다 — 물로써 불을 이기는 법.
//  (같은 글의 「직진에는 방진」은 위 상극 원리와 맞지 않아 쓰지 않았다 — 상극 원리 하나로 통일)
export const JIN = {
  jik: { name: '직진', hanja: '直陣', el: '목', elWord: '나무', ohang: 'mok' },
  ye: { name: '예진', hanja: '銳陣', el: '화', elWord: '불', ohang: 'hwa' },
  bang: { name: '방진', hanja: '方陣', el: '토', elWord: '흙', ohang: 'to' },
  won: { name: '원진', hanja: '圓陣', el: '금', elWord: '쇠', ohang: 'geum' },
  gok: { name: '곡진', hanja: '曲陣', el: '수', elWord: '물', ohang: 'su' },
};
export const JIN_KEYS = ['jik', 'ye', 'bang', 'won', 'gok'];

// 적의 진 → 그 진을 이기는 내 진 (상극)
export const COUNTER = { ye: 'gok', won: 'ye', jik: 'won', bang: 'jik', gok: 'bang' };
// 왜 이기는지 — 한 줄
export const WHY = {
  ye: '물이 불을 꺼요',
  won: '불이 쇠를 녹여요',
  jik: '쇠(도끼)가 나무를 베요',
  bang: '나무뿌리가 흙을 뚫어요',
  gok: '흙(둑)이 물을 막아요',
};

export function counterOf(enemy) {
  return COUNTER[enemy] || null;
}

export function judgePick(enemy, pick) {
  return !!enemy && counterOf(enemy) === pick;
}

// 다음 적 — 바로 앞과 같은 진은 다시 내지 않는다(같은 답을 연달아 누르는 것만으로 이기지 않게)
export function nextEnemy(prev, rnd = Math.random) {
  const pool = JIN_KEYS.filter((k) => k !== prev);
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
}

// 이긴 수가 늘수록 생각할 시간이 줄어든다(너무 갑자기 어렵지 않게)
export function limitMs(wins) {
  return Math.max(1800, 5000 - wins * 200);
}
