// 「먹 바르고 문질러 찍기」 — 칸별 먹·문지름 쌓기 · 찍힘 결과 · 고른 비율
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLS, ROWS, WORD_ROWS, PASS, STARS, newBoard, sweep, printCell, density, flip, printResult, worstFault, smoothAt,
} from '../src/utils/inkRub.js';
import { starsFor } from '../src/utils/bestScore.js';

const N = COLS * ROWS;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} ≠ ${b}`);
/** 줄마다 가운데를 왼쪽 끝에서 오른쪽 끝까지 times번 쓴다 */
function rowsSwept(times, rows = [0, 1, 2, 3, 4]) {
  let v = newBoard().ink;
  for (let k = 0; k < times; k += 1) rows.forEach((r) => { v = sweep(v, { x: -0.5, y: r + 0.5 }, { x: COLS + 0.5, y: r + 0.5 }); });
  return v;
}

test('판: 8×5칸, 처음에는 먹도 문지름도 없다. 글자는 팔만대장경', () => {
  assert.deepEqual([COLS, ROWS], [8, 5]);
  const b = newBoard();
  assert.deepEqual([b.ink.length, b.rub.length], [40, 40]);
  assert.ok([...b.ink, ...b.rub].every((v) => v === 0));
  assert.equal(WORD_ROWS.join(''), '팔만대장경');
});

test('쌓기: 솔이 지나간 줄만 쌓이고, 원래 값은 바뀌지 않는다', () => {
  const start = newBoard().ink;
  const v = sweep(start, { x: -0.5, y: 2.5 }, { x: 8.5, y: 2.5 });
  assert.ok(start.every((x) => x === 0));
  v.forEach((x, i) => (Math.floor(i / COLS) === 2 ? assert.ok(x > 0.2 && x < 0.4, `${i}: ${x}`) : assert.equal(x, 0, `${i}`)));
});

test('쌓기: 양은 움직인 길이만큼 — 손가락 신호가 잘게 오든 성기게 오든 거의 같다', () => {
  const whole = sweep(newBoard().ink, { x: 0, y: 2.5 }, { x: 8, y: 2.5 });
  let bits = newBoard().ink;
  for (let k = 0; k < 160; k += 1) bits = sweep(bits, { x: k * 0.05, y: 2.5 }, { x: (k + 1) * 0.05, y: 2.5 });
  whole.forEach((v, i) => assert.ok(Math.abs(v - bits[i]) < 0.05, `${i}: ${v} / ${bits[i]}`));
  // 가만히 톡 대면 아주 조금만
  const tap = sweep(newBoard().ink, null, { x: 0.5, y: 0.5 });
  assert.ok(tap[0] > 0 && tap[0] < 0.1);
  assert.equal(tap[9], 0);
});

test('쌓기: 1을 넘지 않는다', () => {
  assert.equal(Math.max(...rowsSwept(20)), 1);
});

test('솔질 횟수: 한 번은 흐리고, 두세 번은 고르고, 네 번은 번진다', () => {
  const rub = rowsSwept(3);
  const kinds = (n) => [...new Set(printResult({ ink: rowsSwept(n), rub }).cells)];
  assert.deepEqual([0, 1, 2, 3, 4].map(kinds), [['blank'], ['faint'], ['good'], ['good'], ['smudge']]);
});

test('가장자리: 손가락이 판 끝에서 멈춰도 두세 번이면 가장자리 칸까지 고르다', () => {
  for (const n of [2, 3]) {
    let across = newBoard().ink;
    let down = newBoard().ink;
    for (let k = 0; k < n; k += 1) {
      for (let r = 0; r < ROWS; r += 1) across = sweep(across, { x: 0.05, y: r + 0.5 }, { x: COLS - 0.05, y: r + 0.5 });
      for (let c = 0; c < COLS; c += 1) down = sweep(down, { x: c + 0.5, y: ROWS - 0.05 }, { x: c + 0.5, y: 0.05 });
    }
    assert.equal(printResult({ ink: across, rub: across }).percent, 100, `가로 ${n}번`);
    assert.equal(printResult({ ink: down, rub: down }).percent, 100, `세로 ${n}번`);
  }
});

test('찍힘: 먹 없는 곳·안 문지른 곳은 비고, 모자라면 흐리고, 먹이 많으면 번진다', () => {
  const cases = [[0, 1, 'blank'], [0.09, 1, 'blank'], [0.6, 0, 'blank'], [0.6, 0.09, 'blank'], [1, 0, 'blank'],
    [0.1, 1, 'faint'], [0.34, 1, 'faint'], [0.6, 0.34, 'faint'], [0.35, 0.35, 'good'], [0.9, 1, 'good'], [0.91, 1, 'smudge'], [1, 0.2, 'smudge']];
  for (const [ink, rub, want] of cases) assert.equal(printCell(ink, rub), want, `${ink}/${rub}`);
  near(density(0.175, 1), 0.5);
  near(density(0.6, 0.175), 0.5);
  assert.equal(density(0.05, 1), 0);
  assert.equal(density(0.9, 1), 1);
});

test('들추기: 종이는 판과 좌우가 바뀐다', () => {
  const v = Array.from({ length: N }, (_, i) => i);
  assert.deepEqual(flip(v).slice(0, 8), [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(flip(v).slice(8, 10), [15, 14]);
  assert.deepEqual(flip(flip(v)), v);
  const b = { ink: Array(N).fill(0.6), rub: Array(N).fill(0.6) };
  b.ink[0] = 0; // 판의 왼쪽 위
  const r = printResult(b);
  assert.equal(r.cells[7], 'blank'); // 종이의 오른쪽 위
  assert.equal(r.cells[0], 'good');
});

test('고른 비율과 별: 60·80·95%, 통과는 60%', () => {
  const at = (good) => printResult({ ink: Array.from({ length: N }, (_, i) => (i < good ? 0.6 : 0)), rub: Array(N).fill(1) }).percent;
  assert.deepEqual([0, 23, 24, 32, 38, 40].map(at), [0, 57, 60, 80, 95, 100]);
  assert.deepEqual([23, 24, 31, 32, 37, 38].map((n) => starsFor(at(n), STARS)), [0, 1, 1, 2, 2, 3]);
  assert.equal(PASS, 60);
  // 두 번씩 바르고, 두 번씩 문지르면 만점
  assert.equal(printResult({ ink: rowsSwept(2), rub: rowsSwept(2) }).percent, 100);
  // 위 세 줄만 하면 딱 통과
  const r = printResult({ ink: rowsSwept(2), rub: rowsSwept(2, [0, 1, 2]) });
  assert.deepEqual(r.count, { good: 24, blank: 16, faint: 0, smudge: 0 });
  assert.equal(r.percent, 60);
});

test('도움말: 가장 많은 흠을 짚어 준다', () => {
  assert.equal(worstFault({ good: 40, blank: 0, faint: 0, smudge: 0 }), null);
  assert.equal(worstFault({ good: 10, blank: 5, faint: 20, smudge: 5 }), 'faint');
  assert.equal(worstFault({ good: 10, blank: 5, faint: 5, smudge: 20 }), 'smudge');
  assert.equal(worstFault({ good: 0, blank: 30, faint: 5, smudge: 5 }), 'blank');
});

test('부드럽게 이어 읽기: 칸 가운데는 그 값, 사이는 중간값, 가장자리 밖도 안전', () => {
  const v = Array.from({ length: N }, (_, i) => (i % COLS) / 10 + Math.floor(i / COLS));
  near(smoothAt(v, 3.5, 2.5), 2.3);
  near(smoothAt(v, 4, 2.5), 2.35);
  near(smoothAt(v, 3.5, 3), 2.8);
  near(smoothAt(v, 0, 0), 0);
  near(smoothAt(v, 8, 5), 4.7);
});
