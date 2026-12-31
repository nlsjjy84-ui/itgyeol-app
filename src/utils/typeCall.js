// 「창준이 부르면 활자 찾기」 순수 계산 — 테스트용으로 따로 둔다. (2026-12-31)
// 근거: 조선 교서관에서 창준이 원고를 부르면 수장이 활자를 꺼내고 균자장이 인판에 배열·고정했다
//  (한국민족문화대백과 「균자장」 E0067870). 오자·착자의 벌은 「수장제원」 E0080116.

export const LINES = ['직지심체', '훈민정음', '금속활자', '팔만대장경'];
const LETTERS = LINES.flatMap((w, line) => Array.from(w).map((ch, pos) => ({ line, pos, ch })));
export const TOTAL = LETTERS.length;
export const CHANCES = 3;
export const PASS = 4; // 한 줄
export const STARS = [4, 12, 17]; // 한 줄 · 세 줄 · 네 줄 전부

// 헷갈리는 활자 — 낱자 하나만 다른 글자. 거울 글자에서는 「자」가 「저」처럼 보이므로 자↔저, 장↔정, 만↔먼 같은 짝을 꼭 넣는다
export const LOOKALIKE = {
  직: '식칙집진작적질짓',
  지: '시치자저기조이피',
  심: '싱십신짐침섬삼실',
  체: '제세채처테케헤네',
  훈: '흔혼춘운훌준문순',
  민: '빈인미믿만면맨밀',
  정: '장성청점전멍징종',
  음: '응움은옴읍름흠임',
  금: '급긍근글큼굼곰김',
  속: '족숙소촉솔손송옥',
  활: '할확환황화홀괄왈',
  자: '저차사지재잔조카',
  팔: '펄판발탈할필풀팥',
  만: '먼민말맘반단망문',
  대: '데태내매다래더재',
  장: '정창상잔잠강종징',
  경: '견겸결병영형강공',
};

/** n번째(0부터)로 부를 글자 { line, pos, ch }. 다 불렀으면 null */
export const callAt = (n) => LETTERS[n] || null;
/** 상자의 활자 수: 첫 줄 6 → 둘째 줄 9 → 그 뒤 12 */
export function boxSize(hits) {
  if (hits < 4) return 6;
  return hits < 8 ? 9 : 12;
}
/** 시간 제한: 한 글자를 찾는 시간(초) — 맞힐수록 짧아지되 5초보다 짧아지지 않는다 */
export const callSec = (hits) => Math.max(5, 10 - hits * 0.35);

export function shuffle(list, rnd = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 활자 상자: 부른 글자는 꼭 하나, 나머지는 닮은 글자부터 채운다(같은 활자는 두 번 넣지 않음) */
export function fillBox(ch, size, rnd = Math.random) {
  const near = shuffle(Array.from(LOOKALIKE[ch]), rnd);
  const rest = shuffle(LETTERS.map((l) => l.ch).filter((c) => c !== ch && !near.includes(c)), rnd);
  return shuffle([ch, ...[...near, ...rest].slice(0, size - 1)], rnd);
}

const callNext = (hits, rnd) => (callAt(hits) ? fillBox(callAt(hits).ch, boxSize(hits), rnd) : []);
/** 판의 상태: hits 꽂은 활자 수(곧 다음에 부를 차례) · chances 남은 기회 · box 상자 · tried 이번 글자에서 틀린 활자 */
export function newGame(rnd = Math.random) {
  return { hits: 0, chances: CHANCES, box: callNext(0, rnd), tried: [], over: false };
}

function lose(s, tried) {
  const chances = s.chances - 1;
  return { ...s, chances, tried, over: chances <= 0 };
}
/** 활자 하나를 고른다. why: 'ok' | 'line'(한 줄을 다 꽂음) | 'wrong' | null(이미 틀린 활자이거나 끝난 판) */
export function pick(s, ch, rnd = Math.random) {
  if (s.over || !s.box.includes(ch) || s.tried.includes(ch)) return { state: s, why: null };
  const call = callAt(s.hits);
  if (ch !== call.ch) return { state: lose(s, [...s.tried, ch]), why: 'wrong' };
  const hits = s.hits + 1;
  const next = callAt(hits);
  return {
    state: { ...s, hits, box: callNext(hits, rnd), tried: [], over: !next },
    why: !next || next.line !== call.line ? 'line' : 'ok',
  };
}
/** 시간 안에 못 찾음 — 기회가 하나 줄고, 같은 글자를 다시 부른다 */
export const miss = (s) => (s.over ? s : lose(s, s.tried));

/** 지금까지 꽂은 글자를 줄마다: ['직지심체', '훈민'] */
export function setLines(hits) {
  const out = [];
  LETTERS.slice(0, hits).forEach((l) => { out[l.line] = (out[l.line] || '') + l.ch; });
  return out;
}
