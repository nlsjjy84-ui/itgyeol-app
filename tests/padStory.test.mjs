// 「진으로 막아라 · 1판」 — 진 모양 · 부딪힘 · 떼 · 장면 · 별, 그리고 처음부터 끝까지 실제로 깰 수 있는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../src/utils/padStory.js';
import { FORMATIONS } from '../src/data/formations.js';
import en from '../src/i18n/en.js';
import zh from '../src/i18n/zh.js';
import ja from '../src/i18n/ja.js';

const C = { x: 0.5, y: 0.5 };
const UP = { x: 0, y: -1 };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
const DT = 1 / 60;
const IDLE = { x: 0, y: 0, mag: 0, hold: false, pressed: [] };
const press = (...pressed) => ({ ...IDLE, pressed });
const HOLD = { ...IDLE, hold: true };

// missions.js는 폴더째 불러오는 줄(../i18n)이 있어 node가 바로 읽지 못한다 — 이 놀이의 글만 떼어 읽는다
const missionSrc = readFileSync(new URL('../src/data/missions.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MISSION = new Function(`return {${missionSrc.match(/\n  padstory1: \{[\s\S]*?\n  \},/)[0]}}.padstory1`)();

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const man = (id, x = 0.5, y = 0.5) => ({ id, x, y, mode: 'line', t: 0 });
const mob = (x, y, v = 0) => ({ id: 900 + Math.round(x * 50), kind: 'mob', v, x, y });
/** 들판 한가운데, 떼는 아직 오지 않음 */
function field(n = 6, extra = {}) {
  const men = Array.from({ length: n }, (_, i) => man(i + 1));
  return { ...P.enterScene('field', { ...P.newGame(), men, gen: { ...C }, hist: [{ ...C }] }), rest: 99, ...extra };
}
function run(s, input, sec, rnd = seeded(1)) {
  const seen = [];
  for (let t = 0; t < sec; t += DT) {
    s = P.step(s, typeof input === 'function' ? input(s) : input, DT, rnd);
    seen.push(...s.events);
    input = typeof input === 'function' ? input : { ...input, pressed: [] };
  }
  return { s, seen };
}

test('방진 자리: 여섯 명이 모두 네모 둘레에 서고, 장수가 한가운데, 서로 겹치지 않는다', () => {
  for (const n of [1, 4, 6]) {
    const p = P.bangSlots(C, n);
    assert.equal(p.length, n);
    p.forEach((q) => near(Math.max(Math.abs(q.x - C.x), Math.abs(q.y - C.y)), P.BANG_HALF));
    for (let i = 0; i < n; i += 1) for (let j = 0; j < i; j += 1) assert.ok(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y) > 0.08);
  }
  const p = P.bangSlots(C, 4);
  near(p.reduce((a, q) => a + q.x, 0) / 4, C.x);
  near(p.reduce((a, q) => a + q.y, 0) / 4, C.y);
});

test('예진 자리: 맨 앞이 한 명, 뒤로 갈수록 넓어지고, 보는 방향으로 돈다', () => {
  const p = P.yeSlots(C, UP, 6);
  const row = (y) => p.filter((q) => Math.abs(q.y - y) < 1e-9);
  const ys = [...new Set(p.map((q) => q.y.toFixed(6)))].map(Number).sort((a, b) => a - b);
  assert.deepEqual(ys.map((y) => p.filter((q) => Math.abs(q.y - y) < 1e-5).length), [1, 2, 3]);
  assert.ok(ys[0] < C.y, '꼭짓점은 위(보는 쪽)');
  near(row(p[0].y)[0].x, C.x);
  const right = P.yeSlots(C, { x: 1, y: 0 }, 6);
  assert.ok(right[0].x > C.x + 0.05);
  near(right[0].y, C.y);
  assert.ok(right.slice(1).every((q) => q.x < right[0].x));
});

test('앞·옆·뒤: 보는 방향에서 60° 안은 앞, 120° 밖은 뒤', () => {
  const at = (deg) => ({ x: C.x + Math.sin((deg * Math.PI) / 180) * 0.1, y: C.y - Math.cos((deg * Math.PI) / 180) * 0.1 });
  assert.deepEqual([0, 59, -59, 61, -90, 119, 121, 180].map((d) => P.hitSide(C, UP, at(d))), ['front', 'front', 'front', 'side', 'side', 'side', 'back', 'back']);
  assert.equal(P.hitSide(C, { x: 1, y: 0 }, { x: 0.6, y: 0.5 }), 'front');
  assert.equal(P.hitSide(C, { x: 1, y: 0 }, { x: 0.5, y: 0.4 }), 'side');
});

test('네모 부딪힘: 모서리까지 막고, 그 밖은 안 닿는다', () => {
  const h = P.BANG_HALF + P.R_FOE;
  assert.ok(P.touchesBang(C, { x: C.x + h - 0.001, y: C.y - h + 0.001 }));
  assert.ok(!P.touchesBang(C, { x: C.x + h + 0.001, y: C.y }));
  assert.ok(!P.touchesBang(C, { x: C.x, y: C.y - h - 0.001 }));
});

test('세모 부딪힘: 꼭짓점 옆 빈 곳은 안 닿고, 밑변 옆은 닿는다', () => {
  assert.ok(P.touchesYe(C, UP, { x: 0.5, y: 0.35 }));
  assert.ok(!P.touchesYe(C, UP, { x: 0.5, y: 0.32 }));
  assert.ok(!P.touchesYe(C, UP, { x: 0.59, y: 0.38 }), '꼭짓점 옆');
  assert.ok(P.touchesYe(C, UP, { x: 0.61, y: 0.57 }), '밑변 옆');
  assert.ok(!P.touchesYe(C, UP, { x: 0.5, y: 0.64 }));
  assert.ok(P.touchesYe(C, { x: 1, y: 0 }, { x: 0.65, y: 0.5 }), '방향을 돌리면 세모도 돈다');
});

test('떼: 수와 빠르기가 맞고, 모두 마당 밖에서, 정한 쪽에서만 고르게 온다', () => {
  for (const w of P.WAVES) {
    const f = P.makeWave(w, seeded(7), 10);
    assert.equal(f.length, w.n);
    assert.ok(f.every((q) => q.v === w.v));
    assert.equal(new Set(f.map((q) => q.id)).size, w.n);
    const by = Object.fromEntries(w.sides.map((d) => [d, f.filter((q) => q.side === d)]));
    assert.equal(Object.values(by).flat().length, w.n);
    const cnt = Object.values(by).map((q) => q.length);
    assert.ok(Math.max(...cnt) - Math.min(...cnt) <= 1, '고르게');
    for (const q of f) assert.ok({ n: q.y < 0, s: q.y > 1, w: q.x < 0, e: q.x > 1 }[q.side], `${q.side}쪽 밖`);
  }
});

test('떼 차례: 6 → 9 → 12, 갈수록 빠르고, 장수보다는 느리다. 마지막은 사방', () => {
  assert.deepEqual(P.WAVES.map((w) => w.n), [6, 9, 12]);
  assert.ok(P.WAVES[0].v < P.WAVES[1].v && P.WAVES[1].v < P.WAVES[2].v && P.WAVES[2].v < P.SPEED);
  assert.deepEqual([...P.WAVES[2].sides].sort(), ['e', 'n', 's', 'w']);
});

test('별: 2명 ★, 4명 ★★, 6명 ★★★', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(P.starsOf), [0, 0, 1, 1, 2, 2, 3]);
});

test('장면 차례: 훈련장 → 들판 → 적장 → 끝', () => {
  assert.deepEqual([P.nextScene('camp'), P.nextScene('field'), P.nextScene('boss')], ['field', 'boss', null]);
});

test('받은 상태는 고치지 않는다', () => {
  const s = field(6, { foes: [mob(0.55, 0.5, 0.2)] });
  const before = JSON.stringify(s);
  P.step(s, { x: 1, y: 0, mag: 1, hold: true, pressed: ['B', 'A'] }, DT, seeded(1));
  assert.equal(JSON.stringify(s), before);
});

test('방진: 누르는 동안만 펴지고, 이동이 35%로 느려진다', () => {
  const go = (hold) => run(field(), { x: 1, y: 0, mag: 1, hold, pressed: [] }, 0.5).s;
  const a = go(false);
  const b = go(true);
  assert.equal(a.open, false);
  assert.equal(b.open, true);
  near((b.gen.x - 0.5) / (a.gen.x - 0.5), 0.35, 1e-6);
  assert.equal(P.step(b, IDLE, DT).open, false, '떼면 풀린다');
  const still = run(field(), HOLD, 1).s;
  P.bangSlots(C, 6).forEach((q, i) => near(Math.hypot(still.men[i].x - q.x, still.men[i].y - q.y), 0, 0.001));
  const half = run(field(), { x: 1, y: 0, mag: 0.5, hold: false, pressed: [] }, 0.5).s;
  near((half.gen.x - 0.5) / (a.gen.x - 0.5), 0.5, 1e-6);
});

test('방진: 네모에 닿은 적은 튕겨 나가고 군사는 그대로, 기운이 찬다', () => {
  const s = field(6, { foes: [mob(0.66, 0.5, 0.1), mob(0.5, 0.34, 0.1)], ki: 0.5 });
  const { s: e, seen } = run(s, HOLD, 0.5);
  assert.equal(e.foes.length, 0);
  assert.equal(e.men.length, 6);
  assert.equal(seen.filter((x) => x === 'kill').length, 2);
  assert.ok(e.ki > 0.5 + P.KI_GAIN);
  const g = P.step(s, HOLD, 0.5, seeded(1)).gone;
  assert.ok(g.length && g.every((q) => q.how === 'bounce'));
  assert.ok(g.find((q) => q.x > 0.6).vx > 0, '바깥쪽으로');
});

test('진을 펴지 않으면: 장수에 닿아도, 줄에 닿아도 군사 한 명을 잃고 그 적은 사라진다', () => {
  const hitGen = run(field(6, { foes: [mob(0.55, 0.5)] }), IDLE, 0.3);
  assert.equal(hitGen.s.men.length, 5);
  assert.equal(hitGen.s.foes.length, 0);
  assert.deepEqual(hitGen.seen.filter((x) => x === 'hurt'), ['hurt']);
  // 군사가 모두 흩어져 장수 혼자일 때 장수에 닿아도 잃는다
  const alone = field(6, { foes: [mob(0.55, 0.5)] });
  alone.men = alone.men.map((m) => ({ ...m, x: 0.1, y: 0.1, mode: 'loose', t: 9, to: { x: 0.1, y: 0.1 } }));
  assert.equal(P.step(alone, IDLE, DT, seeded(1)).men.length, 5);
  // 줄: 장수가 위로 걸어간 뒤 꼬리에만 닿는 적
  let s = run(field(), { ...IDLE, x: 0, y: -1, mag: 1 }, 1.2).s;
  const tail = s.men[3];
  assert.ok(Math.hypot(tail.x - s.gen.x, tail.y - s.gen.y) > 0.2);
  s = P.step({ ...s, foes: [mob(tail.x + 0.04, tail.y)] }, IDLE, DT, seeded(1));
  assert.equal(s.men.length, 5);
  assert.ok(!s.men.some((m) => m.id === tail.id), '닿은 바로 그 군사');
  // 아무에게도 닿지 않으면 그대로
  assert.equal(run(field(6, { foes: [mob(0.9, 0.9)] }), IDLE, 0.3).s.men.length, 6);
});

test('잃은 뒤 1초는 또 잃지 않고, 그다음에는 다시 잃는다', () => {
  const foes = [mob(0.55, 0.5), mob(0.45, 0.5), mob(0.5, 0.45)];
  assert.equal(run(field(6, { foes }), IDLE, 0.8).s.men.length, 5);
  assert.equal(run(field(6, { foes }), IDLE, 1.3).s.men.length, 4);
});

test('예진: 0.8초 동안 보는 방향으로 돌진하고, 끝나면 흩어진다', () => {
  let s = field(6, { form: 'ye', gen: { x: 0.2, y: 0.5 }, hist: [{ x: 0.2, y: 0.5 }], face: { x: 1, y: 0 } });
  s = P.step(s, press('A'), DT, seeded(1));
  let n = 1;
  // 돌진하는 동안은 조이스틱을 꺾어도 똑바로
  while (s.charge > 0 && n < 200) {
    s = P.step(s, { ...IDLE, x: 0, y: 1, mag: 1 }, DT, seeded(1));
    n += 1;
  }
  near(n * DT, 0.8, 0.03);
  near(s.gen.x, 0.2 + P.CHARGE_SPEED * 0.8, 0.03);
  near(s.gen.y, 0.5);
  assert.ok(s.events.includes('scatter'));
  assert.ok(s.men.every((m) => m.mode === 'loose'));
});

test('예진: 방향을 꺾으며 동시에 A를 눌러도 꺾은 쪽으로 돌진한다', () => {
  const s = P.step(field(6, { form: 'ye', face: { x: 1, y: 0 } }), { x: 0, y: -1, mag: 1, hold: true, pressed: ['A'] }, DT, seeded(1));
  assert.ok(s.charge > 0);
  assert.deepEqual(s.face, { x: 0, y: -1 });
  assert.ok(s.gen.y < 0.5 && s.gen.x === 0.5);
});

test('예진: 앞으로 부딪힌 적은 쓰러지고, 옆·뒤에서 닿으면 군사를 잃는다', () => {
  const go = (foe) => P.step(field(6, { form: 'ye', charge: 0.5, face: UP, foes: [foe] }), IDLE, DT, seeded(1));
  const front = go(mob(0.5, 0.4));
  assert.deepEqual([front.men.length, front.foes.length, front.gone[0].how], [6, 0, 'fall']);
  assert.equal(go(mob(0.6, 0.54)).men.length, 5, '옆');
  assert.equal(go(mob(0.5, 0.58)).men.length, 5, '뒤');
});

test('흩어진 뒤: 진을 펼 수 없고, C를 누르면 바로 모이고, 안 눌러도 3초면 돌아온다', () => {
  const loose = () => {
    let s = P.step(field(6, { form: 'ye' }), press('A'), DT, seeded(1));
    while (s.charge > 0) s = P.step(s, IDLE, DT, seeded(1));
    return s;
  };
  const no = P.step(loose(), press('A'), DT);
  assert.ok(no.events.includes('needGather') && no.charge === 0);
  assert.equal(P.step({ ...loose(), form: 'bang' }, HOLD, DT).open, false);
  const c = P.step(loose(), press('C'), DT);
  assert.deepEqual(c.events, ['gather']);
  assert.ok(c.men.every((m) => m.mode === 'line'));
  assert.equal(run(loose(), IDLE, 2.5).s.men[0].mode, 'loose');
  assert.equal(run(loose(), IDLE, 3.2).s.men[0].mode, 'line');
});

test('B: 방진 ↔ 예진', () => {
  const a = P.step(field(), press('B'), DT);
  assert.equal(a.form, 'ye');
  assert.equal(P.step(a, press('B'), DT).form, 'bang');
});

test('기운: 시간이 지나면 줄고, 0이면 이동이 느려진다', () => {
  const s = run(field(6, { ki: 1 }), IDLE, 5).s;
  near(s.ki, 1 - P.KI_DRAIN * 5, 0.001);
  const far = (ki) => run(field(6, { ki }), { ...IDLE, x: 1, y: 0, mag: 1 }, 0.5).s.gen.x - 0.5;
  near(far(0) / far(1), P.TIRED_SLOW, 1e-6);
  assert.ok(P.TIRED_SLOW <= 0.8, '느려진 것이 느껴질 만큼');
});

test('줄: 걸어가면 군사들이 장수가 지나온 자취를 간격 맞춰 따라온다', () => {
  const s = run(field(3), { ...IDLE, x: 1, y: 0, mag: 1 }, 1.2).s;
  s.men.forEach((m, i) => {
    near(m.y, 0.5, 1e-6);
    near(s.gen.x - m.x, P.GAP * (i + 1), 0.03);
  });
});

test('장수는 마당 밖으로 나가지 않는다', () => {
  const s = run(field(), { ...IDLE, x: -1, y: 0, mag: 1 }, 4).s;
  near(s.gen.x, P.EDGE);
});

test('훈련장: 적이 없고, 여섯 명을 모아야 들판으로 넘어간다. C로는 모이지 않는다', () => {
  const g = P.newGame();
  assert.deepEqual([g.scene, g.men.length, g.spots.length, g.foes.length], ['camp', 0, 6, 0]);
  const c = run(g, press('C'), 2);
  assert.equal(c.s.men.length, 0);
  assert.equal(c.s.scene, 'camp');
  const five = run({ ...g, spots: g.spots.slice(0, 1), men: [1, 2, 3, 4, 5].map((i) => man(i)) }, IDLE, 3).s;
  assert.equal(five.scene, 'camp');
  const at = { ...g, men: five.men, spots: [{ x: g.gen.x, y: g.gen.y }] };
  const six = run(at, IDLE, 1.5);
  assert.deepEqual([six.s.scene, six.s.men.length], ['field', 6]);
  assert.ok(six.seen.includes('pick') && six.seen.includes('scene'));
});

test('들판: 떼가 오기 1.5초 전에 오는 쪽을 알려 주고, 그 쪽에서 온다', () => {
  let s = field(6, { rest: 0 });
  s = P.step(s, HOLD, DT, seeded(3));
  assert.deepEqual(s.warn.sides, P.WAVES[0].sides);
  assert.equal(s.foes.length, 0);
  let t = 0;
  while (!s.foes.length && t < 5) {
    s = P.step(s, HOLD, DT, seeded(3));
    t += DT;
  }
  near(t, 1.5, 0.04);
  assert.equal(s.foes.length, 6);
  assert.deepEqual([...new Set(s.foes.map((f) => f.side))].sort(), ['n', 's']);
  assert.equal(s.warn, null);
});

test('들판: 세 떼를 네모로 버티면 한 명도 잃지 않고 적장으로 간다', () => {
  const { s, seen } = run(field(6, { rest: 1 }), (q) => (q.scene === 'field' ? HOLD : IDLE), 60);
  assert.equal(seen.filter((e) => e === 'kill').length, 27);
  assert.ok(seen.includes('scene'));
  assert.equal(s.scene, 'boss');
});

test('군사를 다 잃으면 그 장면의 처음부터 — 훈련장으로 돌아가지 않고, 다시 할 군사가 있다', () => {
  const { s, seen } = run(field(2, { rest: 0.1, form: 'ye' }), (q) => (q.retries ? { ...IDLE, stop: true } : IDLE), 14);
  assert.ok(seen.includes('retry'));
  assert.equal(s.scene, 'field');
  let one = field(1, { foes: [mob(0.5, 0.5)], wave: 2, entry: 5, form: 'ye' });
  one = P.step(one, IDLE, DT, seeded(1));
  assert.deepEqual([one.scene, one.men.length, one.wave, one.retries, one.foes.length, one.form], ['field', 5, 0, 1, 0, 'ye']);
  const weak = P.step(field(1, { foes: [mob(0.5, 0.5)], entry: 1 }), IDLE, DT, seeded(1));
  assert.equal(weak.men.length, P.RETRY_MIN);
});

function bossScene(extra = {}) {
  const men = Array.from({ length: 6 }, (_, i) => man(i + 1, 0.5, 0.72));
  const s = P.enterScene('boss', { ...P.newGame(), men, gen: { x: 0.5, y: 0.72 }, hist: [{ x: 0.5, y: 0.72 }], form: 'ye' });
  return { ...s, ...extra };
}

test('적장: 방패 무리가 적장과 장수 사이를 막아선다', () => {
  const s = run(bossScene(), IDLE, 1).s;
  const sh = s.foes.filter((f) => f.kind === 'shield');
  assert.equal(sh.length, P.SHIELDS[0]);
  assert.ok(sh.every((f) => f.y > s.boss.y + 0.05 && f.y < s.gen.y));
});

test('적장: 네모로는 방패도 적장도 물리칠 수 없다(잃지도 않는다)', () => {
  const s0 = { ...run(bossScene({ form: 'bang' }), IDLE, 1).s, safe: 0 };
  const { s } = run(s0, { ...HOLD, x: 0, y: -1, mag: 1 }, 6);
  assert.deepEqual([s.boss.hp, s.men.length, s.foes.length], [P.BOSS_HP, 6, P.SHIELDS[0]]);
});

test('적장: 예진으로 뚫으면 한 번 돌진에 한 번만 맞고, 자리를 옮기고, 작은 떼를 예고한다', () => {
  const s0 = run(bossScene(), IDLE, 1).s;
  let s = P.step({ ...s0, face: UP }, press('A'), DT, seeded(2));
  while (s.charge > 0) s = P.step(s, IDLE, DT, seeded(2));
  assert.equal(s.boss.hp, P.BOSS_HP - 1);
  assert.ok(P.BOSS_MOVE_SEC > P.CHARGE_SEC, '돌진이 끝날 때까지는 옮기는 중');
  assert.ok(s.boss.move);
  assert.equal(s.men.length, 6);
  assert.deepEqual(s.warn.sides, P.SIDE_WAVES[0].sides);
  s = run(s, { ...IDLE, hold: false }, 1).s;
  near(s.boss.x, P.BOSS_AT[1].x);
  near(s.boss.y, P.BOSS_AT[1].y);
  assert.equal(s.foes.filter((f) => f.kind === 'shield').length, P.SHIELDS[1]);
  const after = run({ ...s, form: 'bang' }, { ...HOLD, pressed: ['C'] }, 1);
  assert.ok(after.seen.includes('wave'));
  assert.equal(after.s.foes.filter((f) => f.kind === 'mob').length, P.SIDE_WAVES[0].n);
});

test('적장: 진을 펴지 않고 닿으면 군사를 잃고 밀려난다 — 방금 맞힌 뒤라도', () => {
  let s = { ...bossScene({ gen: { x: 0.5, y: P.BOSS_AT[0].y + 0.07 } }), safe: 0, foes: [] };
  s = P.step(s, IDLE, DT, seeded(1));
  assert.deepEqual([s.men.length, s.boss.hp], [5, P.BOSS_HP]);
  assert.ok(s.gen.y > P.BOSS_AT[0].y + 0.12);
});

test('적장: 세 번째로 맞으면 끝나고, 그 뒤로는 아무 일도 일어나지 않는다', () => {
  const near1 = bossScene({ gen: { x: 0.5, y: P.BOSS_AT[0].y + 0.12 }, face: UP, charge: 0.4, foes: [] });
  const s = P.step({ ...near1, boss: { ...near1.boss, hp: 1 } }, IDLE, DT, seeded(1));
  assert.ok(s.done && s.events.includes('clear') && s.men.length === 6);
  const t = P.step(s, press('A', 'B', 'C'), 1, seeded(1));
  assert.deepEqual([t.events, t.form, t.men.length], [[], s.form, 6]);
});

// ── 처음부터 끝까지 — 사람처럼 버튼만 눌러 깨 본다 ────────────────
const aim = (a, b) => {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d, mag: 1 };
};
function bot(s) {
  if (s.scene === 'camp') {
    const p = [...s.spots].sort((a, b) => Math.hypot(a.x - s.gen.x, a.y - s.gen.y) - Math.hypot(b.x - s.gen.x, b.y - s.gen.y))[0];
    return p ? { ...IDLE, ...aim(s.gen, p) } : IDLE;
  }
  const mobs = s.foes.some((f) => f.kind === 'mob');
  if (s.men.some((m) => m.mode === 'loose')) return press('C');
  if (s.scene === 'field' || mobs || s.warn) return s.form === 'bang' ? HOLD : press('B');
  if (s.form === 'bang') return press('B');
  if (s.charge > 0 || s.boss.move) return IDLE;
  // 적장에서 알맞게 떨어진 곳(마당 가운데 쪽)에 서서, 적장을 보고 돌진
  const c = aim(s.boss, C);
  const spot = { x: s.boss.x + c.x * 0.42, y: s.boss.y + c.y * 0.42 };
  if (Math.hypot(spot.x - s.gen.x, spot.y - s.gen.y) > 0.03) return { ...IDLE, ...aim(s.gen, spot) };
  return { ...IDLE, ...aim(s.gen, s.boss), mag: 0.01, pressed: ['A'] };
}

test('한 판: 세 장면이 끊기지 않고 이어져 깨지고, 걸린 시간이 알맞다', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const rnd = seeded(seed);
    let s = P.newGame();
    let t = 0;
    const scenes = [];
    let strikes = 0;
    while (!s.done && t < 200) {
      s = P.step(s, bot(s), DT, rnd);
      if (s.events.includes('scene')) scenes.push(s.scene);
      if (s.events.includes('strike')) strikes += 1;
      t += DT;
    }
    assert.ok(s.done, `씨앗 ${seed}: 깨진다`);
    assert.deepEqual(scenes, ['field', 'boss']);
    assert.equal(strikes, 3, '적장은 정확히 세 번');
    assert.ok(s.men.length >= 4, `씨앗 ${seed}: 남은 군사 ${s.men.length}`);
    // 실수 없는 자동 놀이 — 사람은 헤매는 만큼 더 걸려 90초 안팎
    assert.ok(t > 35 && t < 90, `씨앗 ${seed}: ${t.toFixed(1)}초`);
  }
});

test('시험용 상태: 장면·군사 수·고른 진·적 수·장수 위치', () => {
  const o = P.snapshot(field(4, { foes: [mob(0.9, 0.9)] }));
  assert.deepEqual([o.scene, o.men, o.form, o.open, o.foes, o.x, o.y], ['field', 4, 'bang', null, 1, 0.5, 0.5]);
  assert.equal(P.snapshot(P.step(field(), HOLD, DT)).open, 'bang');
  assert.doesNotThrow(() => JSON.stringify(o));
});

// ── 목록·글 ──
test('목록: 맨 앞에 있고, 성인반·아동반 모두에서 보이며, 기존 놀이는 그대로 남아 있다', () => {
  assert.deepEqual([FORMATIONS[0].id, FORMATIONS[0].name, FORMATIONS[0].mechanic], ['padstory1', '진으로 막아라 · 1판', 'padStory']);
  assert.notEqual(FORMATIONS[0].level, 'hard', '아동반은 hard가 아닌 것만 보인다');
  const live = FORMATIONS.filter((f) => !f.retired).map((f) => f.id);
  for (const id of ['ohaengjin', 'hyeongmyeong', 'eulja', 'hagikjin', 'wonjin', 'iljajin', 'bangjin']) assert.ok(live.includes(id), id);
});

test('근거: 기록과 놀이 규칙을 두 줄로 나눠 적는다', () => {
  const n = MISSION.notes;
  assert.equal(n.length, 2);
  assert.match(n[0], /^기록: .*『오위진법』\(1451\)/);
  assert.match(n[1], /^놀이 규칙: .*이 놀이의 규칙입니다/);
});

test('번역: 놀이 화면과 자료의 한국어 문장이 세 언어에 모두 있다', () => {
  // 변수로 넘기는 문장(장면 이름·말풍선)은 i18n:check가 찾지 못하므로 여기서 본다
  const src = readFileSync(new URL('../src/components/jinbeop/PadStoryGame.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const said = [...src.matchAll(/'((?:[^'\\\n]|\\.)*[가-힣](?:[^'\\\n]|\\.)*)'/g)].map((m) => m[1]);
  assert.ok(said.length > 20, `찾은 문장 ${said.length}개`);
  const f = FORMATIONS[0];
  const m = MISSION;
  const all = [...said, f.name, f.tag, f.description, f.tip, m.kicker, m.title, m.story, m.mission, ...m.steps, ...m.notes];
  for (const [lang, pack] of Object.entries({ en, zh, ja })) {
    for (const s of all) {
      assert.ok(pack.ui[s], `${lang}: ${s}`);
      assert.doesNotMatch(pack.ui[s], /[가-힣]/, `${lang}에 한글이 남음: ${s}`);
    }
  }
});
