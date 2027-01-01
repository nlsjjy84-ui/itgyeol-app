// 「진으로 막아라 · 1판」 순수 계산 (2027-01-01) — 화면은 components/jinbeop/PadStoryGame.js
// 마당 좌표는 0~1(정사각형, 아래쪽이 +y). step()은 지금 상태와 입력을 받아 다음 상태를 돌려주고, 받은 상태는 고치지 않는다.
// 「방진은 버티고 예진은 뚫는다」는 진 이름의 모양에서 따온 이 놀이의 규칙이다(역사 기록이 아님).
import { placeOnPath } from './euljaSnake.js';
import { starsFor } from './bestScore.js';

export const MEN_MAX = 6;
export const STARS = [2, 4, 6]; // 남은 군사 수
export const FORMS = ['bang', 'ye']; // 방진 · 예진
export const SCENES = ['camp', 'field', 'boss']; // 훈련장 · 들판 · 적장
export const SIDES = ['n', 'e', 's', 'w'];

export const SPEED = 0.34; // 장수 빠르기(마당/초)
export const BANG_SLOW = 0.35; // 방진일 때 이동
export const TIRED_SLOW = 0.6; // 기운이 0일 때 이동
export const CHARGE_SEC = 0.8;
export const CHARGE_SPEED = 0.75;
export const LOOSE_SEC = 3; // 흩어진 군사가 스스로 돌아오기까지(C를 누르면 바로)
export const SAFE_SEC = 1; // 군사를 잃은 뒤 잠깐은 또 잃지 않는다
export const WARN_SEC = 1.5; // 떼가 오기 전 화살표
export const KI_DRAIN = 0.012; // 초당
export const KI_GAIN = 0.06; // 적 하나
export const RETRY_MIN = 3; // 다시 할 때 적어도 이만큼의 군사로 — 1명만 남아 갇히지 않게

export const GAP = 0.075; // 줄 간격
export const EDGE = 0.05;
export const R_GEN = 0.035;
export const R_MAN = 0.028;
export const R_FOE = 0.03;
export const R_BOSS = 0.055;
export const R_PICK = 0.07;
export const BANG_HALF = 0.11; // 네모 반 변
const YE_TIP = 0.13; // 세모 꼭짓점(앞)
const YE_TAIL = -0.09; // 세모 밑변(뒤)
const YE_HALF = 0.11; // 밑변 반 너비

export const WAVES = [
  { n: 6, v: 0.13, sides: ['n', 's'] },
  { n: 9, v: 0.17, sides: ['e', 'w', 'n'] },
  { n: 12, v: 0.21, sides: ['n', 'e', 's', 'w'] },
];
export const BOSS_HP = 3;
// 맞을 때마다 옮겨 가는 자리, 그 자리를 지키는 방패 수, 그 사이 오는 작은 떼
// 첫 자리는 장면이 바뀔 때 위쪽에 뜨는 말풍선에 가리지 않는 높이
export const BOSS_AT = [{ x: 0.5, y: 0.3 }, { x: 0.82, y: 0.72 }, { x: 0.18, y: 0.4 }];
export const SHIELDS = [5, 4, 3];
export const SIDE_WAVES = [{ n: 4, v: 0.19, sides: ['w'] }, { n: 5, v: 0.21, sides: ['e', 's'] }];
export const BOSS_MOVE_SEC = 0.9; // 돌진(0.8초)보다 길게 — 옮기는 동안은 안 맞으므로 한 번 돌진에 한 번만 맞는다

const CAMP_SPOTS = [[0.2, 0.36], [0.8, 0.3], [0.5, 0.24], [0.84, 0.66], [0.16, 0.72], [0.5, 0.9]];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inYard = (p) => ({ x: clamp(p.x, EDGE, 1 - EDGE), y: clamp(p.y, EDGE, 1 - EDGE) });
const toward = (a, b) => {
  const d = dist(a, b);
  return d > 1e-9 ? { x: (b.x - a.x) / d, y: (b.y - a.y) / d } : { x: 0, y: -1 };
};

// ── 진 모양 ───────────────────────────────────────────────
/** 방진: 장수를 가운데 두고 네모 둘레에 n명을 고르게 */
export function bangSlots(c, n, half = BANG_HALF) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const u = (i / n) * 4;
    const side = Math.floor(u);
    const k = (u - side) * 2 * half;
    if (side === 0) out.push({ x: c.x - half + k, y: c.y - half });
    else if (side === 1) out.push({ x: c.x + half, y: c.y - half + k });
    else if (side === 2) out.push({ x: c.x + half - k, y: c.y + half });
    else out.push({ x: c.x - half, y: c.y + half - k });
  }
  return out;
}

/** 예진: 보는 방향(dir, 길이 1)으로 뾰족한 세모 — 맨 앞 1명, 다음 줄 2명, 그다음 줄 3명 … */
export function yeSlots(c, dir, n) {
  const out = [];
  for (let row = 0; out.length < n; row += 1) {
    const f = 0.1 - row * 0.075;
    for (let i = 0; i <= row && out.length < n; i += 1) {
      const s = (i - row / 2) * 0.1;
      out.push({ x: c.x + dir.x * f - dir.y * s, y: c.y + dir.y * f + dir.x * s });
    }
  }
  return out;
}

// ── 부딪힘 ────────────────────────────────────────────────
/** 보는 방향에서 본 적의 자리: 앞(60° 안) · 뒤(120° 밖) · 옆 */
export function hitSide(c, dir, foe) {
  const d = dist(c, foe);
  if (d < 1e-9) return 'front';
  const cos = ((foe.x - c.x) * dir.x + (foe.y - c.y) * dir.y) / d;
  if (cos >= 0.5) return 'front';
  return cos <= -0.5 ? 'back' : 'side';
}

export function touchesBang(c, foe, r = R_FOE) {
  return Math.max(Math.abs(foe.x - c.x), Math.abs(foe.y - c.y)) <= BANG_HALF + r;
}

export function touchesYe(c, dir, foe, r = R_FOE) {
  const dx = foe.x - c.x;
  const dy = foe.y - c.y;
  const f = dx * dir.x + dy * dir.y;
  const s = Math.abs(dy * dir.x - dx * dir.y);
  if (f > YE_TIP + r || f < YE_TAIL - r) return false;
  const half = YE_HALF * clamp((YE_TIP - f) / (YE_TIP - YE_TAIL), 0, 1);
  return s <= half + r;
}

/** 진을 펴지 않았을 때 — 장수나 줄에 선 군사에 닿았나 */
export function touchesLine(c, men, foe, r = R_FOE) {
  if (dist(c, foe) <= R_GEN + r) return true;
  return men.some((m) => m.mode === 'line' && dist(m, foe) <= R_MAN + r);
}

/** 적 하나와 부딪힌 결과: null | 'bounce'(튕김) | 'fall'(쓰러짐) | 'hurt'(군사 잃음) | 'block'(서로 막힘) */
export function judge(s, foe, r = R_FOE) {
  const heavy = foe.kind !== 'mob'; // 방패·적장은 네모로 튕겨 낼 수 없다 — 예진으로 뚫어야 한다
  if (s.charge > 0) {
    if (!touchesYe(s.gen, s.face, foe, r)) return null;
    return hitSide(s.gen, s.face, foe) === 'front' ? 'fall' : 'hurt';
  }
  if (s.open) {
    if (!touchesBang(s.gen, foe, r)) return null;
    return heavy ? 'block' : 'bounce';
  }
  return touchesLine(s.gen, s.men, foe, r) ? 'hurt' : null;
}

// ── 떼 ────────────────────────────────────────────────────
/** 떼 만들기: n명을 sides에 고르게 나눠 마당 밖에 세운다 */
export function makeWave({ n, v, sides }, rnd, firstId = 1) {
  return Array.from({ length: n }, (_, i) => {
    const side = sides[i % sides.length];
    const along = 0.1 + rnd() * 0.8;
    const out = 0.05 + Math.floor(i / sides.length) * 0.06; // 한 줄로 겹치지 않게 차례로
    const p = { n: { x: along, y: -out }, s: { x: along, y: 1 + out }, w: { x: -out, y: along }, e: { x: 1 + out, y: along } }[side];
    return { id: firstId + i, kind: 'mob', side, v, ...p };
  });
}

/** 방패 자리 — 적장과 장수 사이에 가로로 한 줄. i번째 / 모두 n */
export function shieldSlot(boss, gen, i, n) {
  const d = toward(boss, gen);
  const s = (i - (n - 1) / 2) * 0.085;
  return { x: boss.x + d.x * 0.14 - d.y * s, y: boss.y + d.y * 0.14 + d.x * s };
}

function makeShields(at, n, firstId) {
  return Array.from({ length: n }, (_, i) => ({ id: firstId + i, kind: 'shield', v: 0.3, slot: i, of: n, x: at.x, y: at.y }));
}

// ── 장면 ──────────────────────────────────────────────────
export const nextScene = (scene) => SCENES[SCENES.indexOf(scene) + 1] || null;
export const starsOf = (men) => starsFor(men, STARS);

const START = { x: 0.5, y: 0.55 };
const newMan = (id, p) => ({ id, x: p.x, y: p.y, mode: 'line', t: 0 });

/** 장면의 처음 상태. keep: 이어지는 값(장수 자리·자취·군사·고른 진·기운)을 물려받는다 */
export function enterScene(scene, keep) {
  const s = {
    ...keep,
    scene,
    t: 0,
    entry: keep.men.length,
    spots: scene === 'camp' ? CAMP_SPOTS.map(([x, y]) => ({ x, y })) : [],
    foes: [],
    gone: [],
    wave: 0, // 몇 번째 떼까지 왔나
    warn: null, // { left, n, v, sides }
    rest: scene === 'field' ? 2.2 : 0.8, // 다음 일까지 숨 고르기(초)
    boss: null,
  };
  if (scene === 'boss') {
    s.boss = { kind: 'boss', hp: BOSS_HP, ...BOSS_AT[0], move: null };
    s.foes = makeShields(BOSS_AT[0], SHIELDS[0], s.nextId);
    s.nextId += SHIELDS[0];
    s.safe = 1.5;
  }
  return s;
}

const fresh = () => ({
  gen: { ...START },
  face: { x: 0, y: -1 },
  hist: [{ ...START }],
  men: [],
  form: 'bang',
  open: false,
  charge: 0,
  ki: 1,
  safe: 0,
  nextId: 1,
  kills: 0,
  retries: 0,
  done: false,
  events: [],
});

export const newGame = () => enterScene('camp', fresh());

/** 군사를 다 잃음 → 그 장면의 처음부터(고른 진·되풀이 횟수는 이어진다) */
export function retryScene(s) {
  const base = fresh();
  const n = clamp(s.entry, RETRY_MIN, MEN_MAX);
  base.men = Array.from({ length: n }, (_, i) => newMan(s.nextId + i, START));
  return { ...enterScene(s.scene, { ...base, form: s.form, nextId: s.nextId + n, retries: s.retries + 1, kills: s.kills }), events: s.events };
}

export function moveSpeed(s) {
  return SPEED * (s.open ? BANG_SLOW : 1) * (s.ki <= 0 ? TIRED_SLOW : 1);
}

const lineCount = (s) => s.men.filter((m) => m.mode === 'line').length;

function flyOff(s, foe, how) {
  const d = toward(s.gen, foe);
  s.gone.push({ id: foe.id, kind: foe.kind, how, x: foe.x, y: foe.y, vx: d.x * 0.7, vy: d.y * 0.7, t: 0 });
}

function loseMan(s, foe) {
  if (s.safe > 0 || !s.men.length) return false;
  // 닿은 군사, 장수에 닿았으면 맨 뒤 군사
  let at = s.men.length - 1;
  s.men.forEach((m, i) => {
    if (m.mode === 'line' && dist(m, foe) < dist(s.men[at], foe) && dist(m, foe) <= R_MAN + R_BOSS) at = i;
  });
  s.men.splice(at, 1);
  s.safe = SAFE_SEC;
  s.events.push('hurt');
  return true;
}

function pushBack(s, foe, d) {
  const k = toward(foe, s.gen);
  s.gen = inYard({ x: s.gen.x + k.x * d, y: s.gen.y + k.y * d });
}

function countWarn(s, dt, rnd) {
  if (!s.warn) return;
  s.warn.left -= dt;
  if (s.warn.left > 0) return;
  s.foes.push(...makeWave(s.warn, rnd, s.nextId));
  s.nextId += s.warn.n;
  s.warn = null;
  s.events.push('wave');
}

function strikeBoss(s) {
  s.boss.hp -= 1;
  s.events.push('strike');
  s.foes.filter((f) => f.kind === 'shield').forEach((f) => flyOff(s, f, 'fall'));
  s.foes = s.foes.filter((f) => f.kind !== 'shield');
  if (s.boss.hp <= 0) {
    s.foes.forEach((f) => flyOff(s, f, 'fall'));
    s.foes = [];
    s.warn = null;
    s.done = true;
    s.events.push('clear');
    return;
  }
  const no = BOSS_HP - s.boss.hp;
  s.boss.move = { from: { x: s.boss.x, y: s.boss.y }, to: BOSS_AT[no], t: 0 };
  s.foes.push(...makeShields(BOSS_AT[no], SHIELDS[no], s.nextId));
  s.nextId += SHIELDS[no];
  s.warn = { ...SIDE_WAVES[no - 1], left: WARN_SEC };
  s.events.push('warn');
  s.safe = Math.max(s.safe, SAFE_SEC);
}

/**
 * 한 걸음. input: { x, y, mag, hold: A를 누르고 있나, pressed: 이번에 새로 눌린 버튼들 }
 * 돌려주는 상태의 events: pick · gather · needGather · swap · charge · scatter · kill · hurt · warn · wave · strike · scene · retry · clear
 */
export function step(prev, input, dt, rnd = Math.random) {
  if (prev.done) return { ...prev, events: [] };
  let s = {
    ...prev,
    events: [],
    men: prev.men.map((m) => ({ ...m })),
    foes: prev.foes.map((f) => ({ ...f })),
    gone: prev.gone.map((g) => ({ ...g, x: g.x + g.vx * dt, y: g.y + g.vy * dt, t: g.t + dt })).filter((g) => g.t < 0.5),
    spots: prev.spots.slice(),
    warn: prev.warn && { ...prev.warn },
    boss: prev.boss && { ...prev.boss, move: prev.boss.move && { ...prev.boss.move } },
    t: prev.t + dt,
    safe: Math.max(0, prev.safe - dt),
    ki: Math.max(0, prev.ki - KI_DRAIN * dt),
  };

  // 1. 보는 방향 → 버튼 (방향을 꺾으며 동시에 A를 눌러도 꺾은 쪽으로 돌진하게, 방향을 먼저 본다)
  if (s.charge <= 0 && input.mag > 0) s.face = { x: input.x, y: input.y };
  for (const b of input.pressed || []) {
    if (b === 'B') {
      s.form = FORMS[(FORMS.indexOf(s.form) + 1) % FORMS.length];
      s.events.push('swap');
    } else if (b === 'C') {
      s.men.forEach((m) => { m.mode = 'line'; });
      s.events.push('gather');
    } else if (b === 'A' && s.charge <= 0) {
      if (!lineCount(s)) s.events.push('needGather');
      else if (s.form === 'ye') {
        s.charge = CHARGE_SEC;
        s.events.push('charge');
      }
    }
  }

  // 2. 장수
  const from = s.gen;
  if (s.charge > 0) {
    s.open = false;
    s.gen = inYard({ x: from.x + s.face.x * CHARGE_SPEED * dt, y: from.y + s.face.y * CHARGE_SPEED * dt });
  } else {
    s.open = s.form === 'bang' && !!input.hold && lineCount(s) > 0;
    if (input.mag > 0) {
      const v = moveSpeed(s) * input.mag * dt;
      s.gen = inYard({ x: from.x + input.x * v, y: from.y + input.y * v });
    }
  }

  // 3. 적 움직임
  if (s.boss && s.boss.move) {
    const m = s.boss.move;
    m.t += dt / BOSS_MOVE_SEC;
    const u = Math.min(1, m.t);
    s.boss.x = m.from.x + (m.to.x - m.from.x) * u;
    s.boss.y = m.from.y + (m.to.y - m.from.y) * u;
    if (u >= 1) s.boss.move = null;
  }
  s.foes.forEach((f) => {
    const goal = f.kind === 'shield' ? shieldSlot(s.boss, s.gen, f.slot, f.of) : s.gen;
    const d = toward(f, goal);
    const v = Math.min(f.v * dt, dist(f, goal));
    f.x += d.x * v;
    f.y += d.y * v;
  });

  // 4. 부딪힘
  const left = [];
  for (const f of s.foes) {
    const r = judge(s, f);
    if (r === 'fall' || r === 'bounce') {
      flyOff(s, f, r);
      s.kills += 1;
      s.ki = Math.min(1, s.ki + KI_GAIN);
      s.events.push('kill');
    } else if (r === 'hurt' && loseMan(s, f)) {
      if (f.kind === 'mob') flyOff(s, f, 'bounce');
      else {
        pushBack(s, f, 0.08);
        left.push(f);
      }
    } else {
      if (r === 'block') pushBack(s, f, 0.012);
      left.push(f);
    }
  }
  s.foes = left;
  if (s.boss && !s.boss.move) {
    const r = judge(s, s.boss, R_BOSS);
    if (r === 'fall') strikeBoss(s);
    else if (r === 'hurt' && loseMan(s, s.boss)) pushBack(s, s.boss, 0.08);
    else if (r === 'block') pushBack(s, s.boss, 0.012);
  }

  // 5. 군사 자리
  if (dist(s.gen, s.hist[0]) > 0.002) s.hist = [s.gen, ...s.hist].slice(0, 500);
  const line = s.men.filter((m) => m.mode === 'line');
  let slots;
  if (s.charge > 0) slots = yeSlots(s.gen, s.face, line.length);
  else if (s.open) slots = bangSlots(s.gen, line.length);
  else slots = placeOnPath(s.hist, line.length, GAP);
  const k = Math.min(1, dt * 16);
  line.forEach((m, i) => {
    m.x += (slots[i].x - m.x) * k;
    m.y += (slots[i].y - m.y) * k;
  });
  s.men.forEach((m) => {
    if (m.mode !== 'loose') return;
    m.x += (m.to.x - m.x) * Math.min(1, dt * 6);
    m.y += (m.to.y - m.y) * Math.min(1, dt * 6);
    m.t -= dt;
    if (m.t <= 0) m.mode = 'line';
  });

  // 6. 돌진이 끝나면 흩어진다
  if (s.charge > 0) {
    s.charge = Math.max(0, s.charge - dt);
    if (s.charge === 0 && !s.done) {
      const n = s.men.length;
      s.men.forEach((m, i) => {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.6;
        const far = 0.12 + rnd() * 0.06;
        m.mode = 'loose';
        m.t = LOOSE_SEC;
        m.to = inYard({ x: s.gen.x + Math.cos(a) * far, y: s.gen.y + Math.sin(a) * far });
      });
      s.events.push('scatter');
    }
  }

  // 7. 장면
  if (s.done) return s;
  if (s.scene !== 'camp' && !s.men.length) {
    s = retryScene(s);
    s.events.push('retry');
    return s;
  }
  let over = false;
  if (s.scene === 'camp') {
    const near = s.spots.filter((p) => dist(p, s.gen) <= R_PICK);
    near.forEach((p) => {
      s.men.push(newMan(s.nextId, p));
      s.nextId += 1;
      s.events.push('pick');
    });
    if (near.length) s.spots = s.spots.filter((p) => !near.includes(p));
    if (!s.spots.length) s.rest -= dt;
    over = s.rest <= 0;
  } else if (s.scene === 'field') {
    if (s.warn) countWarn(s, dt, rnd);
    else if (!s.foes.length) {
      s.rest -= dt;
      if (s.rest <= 0) {
        if (s.wave >= WAVES.length) over = true;
        else {
          s.warn = { ...WAVES[s.wave], left: WARN_SEC };
          s.wave += 1;
          s.rest = 0.8;
          s.events.push('warn');
        }
      }
    }
  } else countWarn(s, dt, rnd);
  if (over) {
    const events = s.events;
    s = enterScene(nextScene(s.scene), s);
    s.events = [...events, 'scene'];
  }
  return s;
}

/** 시험(e2e)이 읽는 상태 */
export function snapshot(s) {
  const r = (v) => Math.round(v * 1000) / 1000;
  return {
    scene: s.scene,
    men: s.men.length,
    form: s.form,
    open: s.charge > 0 ? 'ye' : s.open ? 'bang' : null,
    foes: s.foes.length,
    x: r(s.gen.x),
    y: r(s.gen.y),
    spots: s.spots.map((p) => [p.x, p.y]),
    boss: s.boss ? { hp: s.boss.hp, x: r(s.boss.x), y: r(s.boss.y), moving: !!s.boss.move } : null,
    warn: s.warn ? s.warn.sides : null,
    loose: s.men.filter((m) => m.mode === 'loose').length,
    mobs: s.foes.filter((f) => f.kind === 'mob').length,
    retries: s.retries,
    done: s.done,
  };
}
