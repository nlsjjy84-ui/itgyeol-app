import test from 'node:test';
import assert from 'node:assert/strict';
import { JIN, JIN_KEYS, COUNTER, counterOf, judgePick, nextEnemy, limitMs, WHY } from '../src/utils/ohaengjin.js';

// 상극: 수>화, 화>금, 금>목, 목>토, 토>수 (국가유산진흥원 「오위진법 오행원리」)
const BEATS = { 수: '화', 화: '금', 금: '목', 목: '토', 토: '수' };

test('오진의 오행은 자료대로 — 방진 토·원진 금·곡진 수·직진 목·예진 화', () => {
  assert.deepEqual(
    Object.fromEntries(JIN_KEYS.map((k) => [JIN[k].name, JIN[k].el])),
    { 직진: '목', 예진: '화', 방진: '토', 원진: '금', 곡진: '수' },
  );
});

test('이기는 진은 모두 상극 원리를 따른다(다섯 개 모두, 빠짐없이)', () => {
  assert.equal(Object.keys(COUNTER).length, 5);
  for (const enemy of JIN_KEYS) {
    const mine = counterOf(enemy);
    assert.ok(mine, `${enemy}의 짝이 없음`);
    assert.equal(BEATS[JIN[mine].el], JIN[enemy].el, `${JIN[mine].name}이 ${JIN[enemy].name}을 못 이김`);
    assert.ok(WHY[enemy], `${enemy} 이유 문구 없음`);
  }
});

test('진설문답 예시: 예진으로 돌진해 오면 곡진 — 물로 불을 이긴다', () => {
  assert.equal(counterOf('ye'), 'gok');
  assert.equal(judgePick('ye', 'gok'), true);
  assert.equal(judgePick('ye', 'bang'), false);
});

test('틀린 진·빈 값은 모두 실패', () => {
  for (const enemy of JIN_KEYS) for (const p of JIN_KEYS) if (p !== COUNTER[enemy]) assert.equal(judgePick(enemy, p), false);
  assert.equal(judgePick(null, 'gok'), false);
  assert.equal(judgePick('ye', undefined), false);
});

test('다음 적은 바로 앞과 다르다', () => {
  for (const prev of JIN_KEYS) for (const r of [0, 0.3, 0.6, 0.9999]) {
    const n = nextEnemy(prev, () => r);
    assert.notEqual(n, prev);
    assert.ok(JIN_KEYS.includes(n));
  }
});

test('생각할 시간은 줄어들되 1.8초 밑으로는 안 간다', () => {
  assert.equal(limitMs(0), 5000);
  assert.ok(limitMs(5) < limitMs(1));
  assert.equal(limitMs(100), 1800);
});
