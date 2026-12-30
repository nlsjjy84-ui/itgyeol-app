import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPOS, PER_TEMPO, tempoIndex, judgeAnswer } from '../src/utils/gosariCall.js';

test('장단은 진양 → 중모리 → 중중모리 → 자진모리로 점점 빨라진다', () => {
  assert.deepEqual(TEMPOS.map((t) => t.name), ['진양', '중모리', '중중모리', '자진모리']);
  for (let i = 1; i < TEMPOS.length; i += 1) {
    assert.ok(TEMPOS[i].mekim < TEMPOS[i - 1].mekim);
    assert.ok(TEMPOS[i].win < TEMPOS[i - 1].win);
  }
});

test('다섯 사람마다 한 단계, 마지막 장단에서 멈춘다', () => {
  assert.equal(PER_TEMPO, 5);
  assert.deepEqual([0, 4, 5, 9, 10, 15, 40].map(tempoIndex), [0, 0, 1, 1, 2, 3, 3]);
});

test('받는 때: 메김 중엔 끼어듦, 끝난 뒤 창 안이면 맞음, 늦으면 놓침', () => {
  assert.equal(judgeAnswer(500, 1000, 600), 'early');
  assert.equal(judgeAnswer(999, 1000, 600), 'early');
  assert.equal(judgeAnswer(1000, 1000, 600), 'ok');
  assert.equal(judgeAnswer(1600, 1000, 600), 'ok');
  assert.equal(judgeAnswer(1601, 1000, 600), 'late');
  assert.equal(judgeAnswer(NaN, 1000, 600), 'early');
});
