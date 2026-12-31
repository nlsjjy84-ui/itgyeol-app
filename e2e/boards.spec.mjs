// 판 여섯 개와 전래놀이 열두 가지가 모두 열리고 미션까지 보이는지
import { readFileSync } from 'node:fs';
import { test, expect, openHome, enterBoard, press, dismissSenses, BOARDS, FOLK_GAMES } from './helpers.mjs';

for (const name of BOARDS) {
  test(`판 열기: ${name}`, async ({ page }) => {
    await openHome(page);
    await enterBoard(page, name);
    await expect(page.getByText('이번 미션').first()).toBeVisible();
    await expect(page.getByText('시작하기', { exact: true }).first()).toBeVisible();
  });
}

for (const game of FOLK_GAMES) {
  test(`전래놀이: ${game} — 고르면 미션이 바뀌고 시작된다`, async ({ page }) => {
    await openHome(page);
    await enterBoard(page, '전래놀이');
    const tile = page.getByText(game, { exact: true }).filter({ visible: true }).first();
    if (!(await tile.isVisible().catch(() => false))) await press(page, page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first());
    await press(page, page.getByText(game, { exact: true }).filter({ visible: true }).first());
    await expect(page.getByText('이번 미션').filter({ visible: true }).first()).toBeVisible();
    await press(page, page.getByText('시작하기', { exact: true }).filter({ visible: true }).first());
    // 시작하면 미션 카드가 접히고 놀이가 돈다 — 고른 놀이 이름이 그대로 보여야 한다
    await expect(page.getByText(game, { exact: false }).filter({ visible: true }).first()).toBeVisible();
  });
}

test('판을 누르면 입구 이야기 없이 바로 그 판 화면이 뜬다 (2026-12-29)', async ({ page }) => {
  await openHome(page);
  for (const [board, title] of [['탈춤 · 가면극', '탈춤'], ['단청 · 전통 문양', '단청']]) {
    await page.getByText(board, { exact: true }).filter({ visible: true }).first().click();
    await expect(page.getByText('이번 미션').filter({ visible: true }).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('건너뛰기', { exact: true }).filter({ visible: true })).toHaveCount(0);
    await openHome(page);
  }
});

test('진법 판에서 고사리꺾기·기와밟기가 빠지고 오행진·형명이 보인다 (2026-12-30)', async ({ page }) => {
  await openHome(page);
  await enterBoard(page, '진법');
  const more = page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first();
  if (await more.isVisible().catch(() => false)) await press(page, more);
  await expect(page.getByText('오행진(五行陣)', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('형명(形名)', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('고사리꺾기', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText('기와밟기', { exact: true }).filter({ visible: true })).toHaveCount(0);
});

async function openFormation(page, name) {
  await openHome(page);
  await enterBoard(page, '진법');
  const tile = page.getByText(name, { exact: true }).filter({ visible: true }).first();
  if (!(await tile.isVisible().catch(() => false))) await press(page, page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first());
  await press(page, page.getByText(name, { exact: true }).filter({ visible: true }).first());
  await press(page, page.getByText('시작하기', { exact: true }).filter({ visible: true }).first());
}

test('오행진: 상극대로 고르면 이기고, 틀리면 정답과 까닭이 나오고, 끝나면 별과 내 기록 (2026-12-30)', async ({ page }) => {
  await openFormation(page, '오행진(五行陣)');
  // 상극(자료): 예진(화)←곡진(수), 원진(금)←예진(화), 직진(목)←원진(금), 방진(토)←직진(목), 곡진(수)←방진(토)
  const COUNTER = { ye: 'gok', won: 'ye', jik: 'won', bang: 'jik', gok: 'bang' };
  const WRONG = { ye: 'bang', won: 'gok', jik: 'ye', bang: 'won', gok: 'jik' };
  const enemy = async () => (await page.getByTestId('oh-enemy').textContent({ timeout: 8000 })) || '';
  const wins = async () => parseInt(await page.getByTestId('oh-wins').innerText(), 10);
  const waitCard = async (prevWins, prevEnemy) => {
    await expect.poll(async () => {
      const c = await page.getByTestId('oh-enemy').count();
      if (!c) return false;
      return (await wins()) !== prevWins || (await enemy()) !== prevEnemy;
    }, { timeout: 8000 }).toBe(true);
  };
  // 처음 하나는 일부러 틀린다 → 정답과 까닭
  let e = await enemy();
  await page.getByTestId(`oh-pick-${WRONG[e]}`).click();
  await expect(page.getByTestId('oh-msg')).toContainText('이겨요');
  await waitCard(0, e);
  while ((await wins()) < 9) {
    const w = await wins();
    e = await enemy();
    await page.getByTestId(`oh-pick-${COUNTER[e]}`).click();
    await expect.poll(wins, { timeout: 3000 }).toBe(w + 1);
    if (w + 1 < 9) await waitCard(w + 1, e);
  }
  // 남은 기회 두 번을 일부러 틀려 판을 끝낸다
  for (let i = 0; i < 2; i += 1) {
    await expect(page.getByTestId(/oh-pick-/).first()).toBeVisible();
    await page.waitForTimeout(700);
    if (await page.getByTestId('oh-result').count()) break;
    e = await enemy();
    await page.getByTestId(`oh-pick-${WRONG[e]}`).click();
    await page.waitForTimeout(300);
  }
  await expect(page.getByTestId('oh-result')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('oh-result')).toContainText('★');
  await expect(page.getByTestId('oh-result')).toContainText('내 최고 기록!');
});

test('형명: 깃발 순서를 따라 들면 신호가 길어지고, 틀리면 끝나며 별과 내 기록 (2026-12-30)', async ({ page }) => {
  await openFormation(page, '형명(形名)');
  const done = async () => parseInt(await page.getByTestId('hm-done').innerText(), 10);
  const toInput = () => expect.poll(async () => (await page.getByTestId('hm-phase').count()) ? page.getByTestId('hm-phase').textContent() : 'none', { timeout: 20000 }).toBe('input');
  while ((await done()) < 5) {
    await toInput();
    const d = await done();
    const seq = ((await page.getByTestId('hm-seq').textContent()) || '').split(',');
    for (const k of seq) await page.getByTestId(`hm-flag-${k}`).click();
    await expect.poll(done, { timeout: 4000 }).toBe(d + 1 > seq.length ? d + 1 : seq.length);
  }
  // 두 번 틀려 끝낸다
  for (let i = 0; i < 2; i += 1) {
    if (await page.getByTestId('hm-result').count()) break;
    await toInput();
    const seq = ((await page.getByTestId('hm-seq').textContent()) || '').split(',');
    const wrong = ['hyeonmu', 'cheongnyong', 'jujak', 'baekho'].find((k) => k !== seq[0]);
    await page.getByTestId(`hm-flag-${wrong}`).click();
    await page.waitForTimeout(400);
  }
  await expect(page.getByTestId('hm-result')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('hm-result')).toContainText('★');
  await expect(page.getByTestId('hm-result')).toContainText('내 최고 기록!');
});

test('을자진: 상쇠를 끌면 치배가 줄에 붙고, 마당 끝에 세 번 닿으면 끝나며 별과 내 기록 (2026-12-30)', async ({ page }) => {
  await openFormation(page, '을자진(乙字陣)');
  const field = page.getByTestId('es-field');
  await expect(field).toBeVisible();
  const len = async () => parseInt((await page.getByTestId('es-len').innerText()).replace(/[^0-9]/g, ''), 10);
  const state = async () => JSON.parse((await page.getByTestId('es-state').textContent()) || '{}');
  const box = await field.boundingBox();
  const inner = box.width - 6;
  const at = (p) => ({ x: box.x + 3 + p.x * inner, y: box.y + 3 + p.y * inner });
  // 치배 셋을 이어 붙인다 — 손가락(마우스)을 치배 위에 대고 있으면 상쇠가 그쪽으로 돈다
  await page.mouse.move(at({ x: 0.5, y: 0.5 }).x, at({ x: 0.5, y: 0.5 }).y);
  await page.mouse.down();
  const t0 = Date.now();
  while ((await len()) < 3 && Date.now() - t0 < 40000) {
    const st = await state();
    if (st.p) { const q = at(st.p); await page.mouse.move(q.x, q.y); }
    await page.waitForTimeout(60);
  }
  await page.mouse.up();
  expect(await len()).toBeGreaterThanOrEqual(3);
  await expect(page.getByTestId('es-msg')).toContainText('줄에 붙었어요');
  // 마당 오른쪽 끝으로 세 번 몰아 부딪힌다
  for (let i = 0; i < 3; i += 1) {
    if (await page.getByTestId('es-result').count()) break;
    const st = await state();
    const edge = at({ x: 0.995, y: Math.min(0.9, Math.max(0.1, st.h.y)) });
    await page.mouse.move(edge.x, edge.y);
    await page.mouse.down();
    await expect.poll(async () => (await page.getByTestId('es-result').count()) || (await page.getByTestId('es-msg').innerText()).includes('마당 끝'), { timeout: 15000 }).toBeTruthy();
    await page.mouse.up();
    await page.waitForTimeout(1400);
  }
  await expect(page.getByTestId('es-result')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('es-result')).toContainText(/^[★☆]{3}/); // 별 세 칸(6·12·20명 기준)
  await expect(page.getByTestId('es-result')).toContainText(/가장 길게 [3-9]명을 이었어요/);
  await expect(page.getByTestId('es-result')).toContainText('내 최고 기록!');
});

test('학익진: 넓은 바다에서 숨을 놓으면 에워싸고, 끝나면 별과 내 기록 (2026-12-30)', async ({ page }) => {
  await openHome(page);
  await enterBoard(page, '진법');
  const name = '학익진(鶴翼陣)';
  const tile = page.getByText(name, { exact: true }).filter({ visible: true }).first();
  if (!(await tile.isVisible().catch(() => false))) await press(page, page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first());
  await press(page, page.getByText(name, { exact: true }).filter({ visible: true }).first());
  await press(page, page.getByText('시작하기', { exact: true }).filter({ visible: true }).first());
  const n = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const cnt = () => { const el = document.querySelector('[data-testid="hagik-count"]'); return el ? parseInt(el.innerText, 10) : -1; };
    const ey = () => { const sea = document.querySelector('[data-testid="hagik-sea"]'); if (!sea) return -1; const e = [...sea.querySelectorAll('div')].find((d) => getComputedStyle(d).backgroundColor === 'rgb(217, 83, 79)'); return e ? (parseFloat(e.style.top) + 9 - 34) / 194 : -1; };
    const kd = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
    const ku = () => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
    let holding = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) {
      const y = ey();
      if (!holding && y >= 0.22 && y < 0.5) { kd(); holding = true; }
      if (holding && y >= 0.68) { ku(); holding = false; await sleep(300); }
      if (cnt() >= 8 && !holding) break;
      await sleep(15);
    }
    return cnt();
  });
  expect(n).toBeGreaterThanOrEqual(8);
  await expect(page.getByTestId('hagik-result')).toBeVisible({ timeout: 40000 });
  await expect(page.getByTestId('hagik-result')).toContainText('내 최고 기록!');
});

// ── 글자 키우기 (2026-12-30) ──
const OLD_JAMO = ['소고', '비녀', '보물', '풍물놀이', '문화재', '한글날'];
const shown = (page, text) => page.getByText(text, { exact: true }).filter({ visible: true });

async function openPrintPicker(page, tier) {
  await openHome(page);
  await enterBoard(page, '훈민정음 · 인쇄');
  if (tier) await press(page, shown(page, tier).first());
  const more = page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first();
  if (await more.isVisible().catch(() => false)) await press(page, more);
}
async function openMerge(page, { tier, free } = {}) {
  await openPrintPicker(page, tier);
  await press(page, shown(page, '글자 키우기').first());
  await press(page, shown(page, free ? '시간 제한 없이 천천히 해볼래요' : '시작하기').first());
  await expect(page.getByTestId('jm-box')).toBeVisible();
}
const jm = async (page) => JSON.parse(await page.getByTestId('jm-state').textContent());
/** 손에 든 글자가 나오면 통의 x(0~280) 자리에 톡 눌러 떨어뜨린다 */
async function dropAt(page, x) {
  await expect.poll(async () => !!(await jm(page)).held).toBe(true);
  const box = await page.getByTestId('jm-box').boundingBox();
  await page.mouse.click(box.x + 2 + (x / 280) * (box.width - 4), box.y + box.height / 2);
}
/** 같은 글자가 위에 없는 가장 높은 자리에 쌓아 통을 넘치게 한다 */
async function fillUp(page) {
  const result = page.getByTestId('jm-result');
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    if (await result.count()) return;
    const s = await page.evaluate(() => { const e = document.querySelector('[data-testid="jm-state"]'); return e && JSON.parse(e.textContent); });
    if (s && s.held) {
      const cols = [40, 90, 140, 190, 240].map((x) => {
        const top = s.balls.filter((b) => Math.abs(b[1] - x) < 45).sort((a, b) => a[2] - b[2])[0];
        return { x, y: top ? top[2] : 350, same: !!top && top[0] === s.held };
      }).sort((a, b) => a.same - b.same || a.y - b.y);
      const box = await page.getByTestId('jm-box').boundingBox({ timeout: 1000 }).catch(() => null);
      if (box) await page.mouse.click(box.x + 2 + (cols[0].x / 280) * (box.width - 4), box.y + box.height / 2);
    }
    await page.waitForTimeout(60);
  }
}

test('인쇄 판에서 자모 배열 6개가 빠지고 글자 키우기가 보인다 (2026-12-30)', async ({ page }) => {
  await openPrintPicker(page);
  for (const tier of ['성인반', '아동반']) {
    await press(page, shown(page, tier).first());
    await expect(shown(page, '글자 키우기').first()).toBeVisible();
    await expect(shown(page, '활자 거울 찍기').first()).toBeVisible(); // 목록이 펼쳐져 있는지
    for (const n of OLD_JAMO) await expect(page.getByText(new RegExp(`(^|자모 배열 - )${n}$`)).filter({ visible: true }), `${tier} ${n}`).toHaveCount(0);
  }
});

test('글자 키우기: 첫 판은 ㄴ 두 개 — 같은 자리에 떨어뜨리면 ㄷ으로 합쳐진다 (2026-12-30)', async ({ page }) => {
  await openMerge(page, { free: true });
  await expect(page.getByTestId('jm-msg')).toHaveText('같은 글자끼리 붙여 보세요');
  const s = await jm(page);
  expect([s.held, s.next]).toEqual(['ㄴ', 'ㄴ']);
  // 「시간 제한 없이」면 가만히 두어도 저절로 떨어지지 않는다(제한이 있으면 7초)
  await page.waitForTimeout(8000);
  expect((await jm(page)).balls).toEqual([]);
  await dropAt(page, 80);
  await expect.poll(async () => { const b = (await jm(page)).balls[0]; return b && b[2]; }).toBeGreaterThan(320); // 바닥에 닿음
  const [ch, x] = (await jm(page)).balls[0];
  expect(ch).toBe('ㄴ');
  expect(Math.abs(x - 80)).toBeLessThanOrEqual(3); // 누른 자리에 떨어졌다
  await expect(page.getByTestId('jm-slot-empty')).toHaveCount(2); // 「비녀」의 ㄴ 칸으로 바로 빠지지 않는다(둘을 붙여 보게)
  await dropAt(page, 80);
  await expect.poll(async () => (await jm(page)).balls.map((b) => b[0])).toEqual(['ㄷ']);
  await expect(page.getByTestId('jm-msg')).not.toHaveText('같은 글자끼리 붙여 보세요');
});

test('글자 키우기: 시간 제한이 있으면 저절로 떨어진다 (2026-12-30)', async ({ page }) => {
  await openMerge(page);
  await expect.poll(async () => (await jm(page)).balls.length, { timeout: 12000 }).toBe(1);
});

test('글자 키우기: 낱말 칸이 채워지고, 넘치면 별과 내 기록 — 완성이 기록되고 다음 놀이도 이어진다 (2026-12-30)', async ({ page }) => {
  test.slow(); // 나오는 글자가 매번 달라 걸리는 시간이 들쭉날쭉하다
  await openMerge(page, { tier: '아동반' });
  await expect(page.getByTestId('jm-word')).toHaveText('비녀');
  await expect(page.getByTestId('jm-slot-empty')).toHaveCount(2); // ㅂ·ㄴ
  let seenOne = false; // 두 칸 가운데 한 칸만 찬 때를 보았는지
  for (let i = 0; i < 40; i += 1) {
    const s = await jm(page);
    if (!seenOne && s.need.length === 1 && s.words === 0) {
      seenOne = true;
      await expect(page.getByTestId('jm-slot-empty')).toHaveCount(1);
      await expect(page.getByTestId('jm-slot-full')).toHaveCount(1);
      expect(s.balls.map((b) => b[0]), '칸을 채운 글자는 통에서 빠진다').not.toContain(s.need[0] === 'ㅂ' ? 'ㄴ' : 'ㅂ');
    }
    if (s.words >= 1) break;
    // 같은 글자가 있으면 그 위에, 없으면 빈 곳에 — ㅁ 둘을 붙여야 ㅂ이 나온다
    const mate = s.balls.filter((b) => b[0] === s.held).sort((a, b) => a[2] - b[2])[0];
    await dropAt(page, mate ? mate[1] : 40 + (i % 5) * 50);
    await page.waitForTimeout(700); // 바닥에 닿을 때까지
  }
  expect(seenOne).toBe(true);
  expect((await jm(page)).words).toBe(1);
  await expect(page.getByTestId('jm-word')).toHaveText('소고'); // 빛난 뒤 다음 낱말로
  await fillUp(page);
  const result = page.getByTestId('jm-result');
  await expect(result).toContainText(/^[★]{1,3}[☆]{0,2}낱말 [1-9]\d*개를 완성했어요내 최고 기록!/);
  const n = Number((await result.innerText()).match(/낱말 (\d+)개/)[1]);
  expect(await page.evaluate(() => Number(localStorage.getItem('itgyeol.best.print.jamoMerge')))).toBe(n);
  // 완성 창 → 다음 놀이(세종의 글자판)로 넘어가 끝내도 완성 창이 다시 떠야 한다
  await press(page, shown(page, '다음 글자 도전!').first());
  await press(page, shown(page, '시작하기').first());
  for (const w of Object.keys(SK_WORDS)) await typeWord(page, w);
  await expect(shown(page, '다음 글자 도전!').first()).toBeVisible();
});

// ── 세종의 글자판 (2026-12-30) ──
// 누를 단추를 규칙대로 손으로 적었다. '획'은 「획 더하기」
const SK_WORDS = {
  소고: 'ㅅ·ㅡㄱ·ㅡ',
  비녀: 'ㅁ획ㅣㄴ··ㅣ',
  보물: 'ㅁ획·ㅡㅁㅡ·ㄹ',
  한글날: 'ㅇ획획ㅣ·ㄴㄱㅡㄹㄴㅣ·ㄹ',
  문화재: 'ㅁㅡ·ㄴㅇ획획·ㅡㅣ·ㅅ획ㅣ·ㅣ',
  풍물놀이: 'ㅁ획획ㅡ·ㅇㅁㅡ·ㄹㄴ·ㅡㄹㅇㅣ',
};
const skKey = (page, k) => page.getByTestId(`sk-key-${k}`);
const skText = (page) => page.getByTestId('sk-text');
async function tapKeys(page, keys) {
  for (const k of keys) await skKey(page, k).click();
}
async function typeWord(page, word) {
  await expect(page.getByTestId('sk-word')).toHaveText(word);
  await tapKeys(page, SK_WORDS[word]);
}
async function openKeys(page, { tier, free } = {}) {
  await openPrintPicker(page, tier);
  await press(page, shown(page, '세종의 글자판').first());
  await press(page, shown(page, free ? '시간 제한 없이 천천히 해볼래요' : '시작하기').first());
  await dismissSenses(page);
  await expect(page.getByTestId('sk-word')).toHaveText('소고');
}
/** 지금 반짝이는 단추들 */
const glowing = (page) => page.locator('[data-testid^="sk-key-"]:has([data-testid="sk-glow"])').evaluateAll((els) => els.map((e) => e.dataset.testid.replace('sk-key-', '')));

test('인쇄 판: 세종의 글자판이 글자 키우기와 나란히 보인다 (2026-12-30)', async ({ page }) => {
  await openPrintPicker(page);
  for (const tier of ['성인반', '아동반']) {
    await press(page, shown(page, tier).first());
    await expect(shown(page, '글자 키우기').first()).toBeVisible();
    await expect(shown(page, '세종의 글자판').first()).toBeVisible();
  }
});

test('세종의 글자판: 첫 낱말은 반짝이는 단추를 따라 「소고」를 치면 다음 낱말로, 그 뒤로는 멈추거나 틀릴 때만 반짝인다 (2026-12-30)', async ({ page }) => {
  await openKeys(page, { tier: '아동반' });
  await expect(page.locator('[data-testid^="sk-key-"]')).toHaveCount(11);
  const seen = [];
  for (const k of SK_WORDS.소고) {
    await expect.poll(() => glowing(page)).toEqual([k]);
    await skKey(page, k).click();
    seen.push(await skText(page).getAttribute('aria-label'));
  }
  expect(seen).toEqual(['ㅅ', 'ㅅ·', '소', '속', '소ㄱ·', '소고']);
  await expect(page.getByTestId('sk-word')).toHaveText('비녀');
  await expect(skText(page)).toHaveAttribute('aria-label', '');
  expect(await glowing(page)).toEqual([]);
  await expect.poll(() => glowing(page), { timeout: 5000 }).toEqual(['ㅁ']); // 3초 멈춤
  await skKey(page, 'ㅁ').click();
  expect(await glowing(page)).toEqual([]);
  await skKey(page, 'ㅣ').click(); // 틀림 — 바로 「지우기」가 반짝인다
  await expect.poll(() => glowing(page), { timeout: 1500 }).toEqual(['지우기']);
  await expect(page.getByTestId('sk-msg')).toContainText('지우기');
  await skKey(page, '지우기').click();
  await expect(skText(page)).toHaveAttribute('aria-label', 'ㅁ');
  await tapKeys(page, '획ㅣㄴ··ㅣ');
  await expect(page.getByTestId('sk-word')).toHaveText('보물');
});

test('세종의 글자판: ㅇ에 획을 두 번 더하면 ㆆ(옛 글자)을 거쳐 ㅎ이 된다 (2026-12-30)', async ({ page }) => {
  await openKeys(page, { free: true });
  await skKey(page, 'ㅇ').click();
  await expect(page.getByTestId('sk-old')).toHaveCount(0);
  await skKey(page, '획').click();
  await expect(skText(page)).toHaveAttribute('aria-label', 'ㆆ');
  await expect(page.getByTestId('sk-old')).toHaveText('옛 글자');
  await skKey(page, '획').click();
  await expect(skText(page)).toHaveAttribute('aria-label', 'ㅎ');
  await expect(skText(page)).toHaveText('ㅎ'); // 읽어 주는 이름만이 아니라 화면 글자도
  await expect(page.getByTestId('sk-change')).toHaveText('ㆆ+획=ㅎ');
  await expect(page.getByTestId('sk-old')).toHaveCount(0);
  await skKey(page, '획').click(); // 더할 획이 없다
  await expect(skText(page)).toHaveAttribute('aria-label', 'ㅎ');
});

test('세종의 글자판: 작은 휴대폰(360×640)에서도 큰 글자와 글자판이 함께 보인다 (2026-12-30)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openKeys(page, { free: true });
  await tapKeys(page, 'ㅅ·ㅡㄱ·'); // 맨 아랫줄까지 누른다
  await expect(skText(page)).toHaveAttribute('aria-label', '소ㄱ·');
  for (const el of [skText(page), skKey(page, 'ㄱ'), skKey(page, '·')]) await expect(el).toBeInViewport({ ratio: 1 });
});

test('세종의 글자판: 여섯 낱말을 다 치면 별과 내 기록, 그 뒤 「내 이름 쳐 보기」 (2026-12-30)', async ({ page }) => {
  await openKeys(page);
  for (const w of Object.keys(SK_WORDS)) await typeWord(page, w);
  await expect(page.getByTestId('sk-result')).toContainText('★★★낱말 6개를 완성했어요내 최고 기록!');
  expect(await page.evaluate(() => localStorage.getItem('itgyeol.best.print.sejongKeys'))).toBe('6');
  await expect(shown(page, '다음 글자 도전!').first()).toBeVisible();
  await press(page, shown(page, '닫기').first());
  await page.getByTestId('sk-name').click();
  await expect(page.getByTestId('sk-free')).toBeVisible();
  await tapKeys(page, 'ㅅ획ㅣ·ㅇㅅ획ㅡ·ㅇ··ㅣㅇ');
  await expect(skText(page)).toHaveAttribute('aria-label', '장주영');
  expect(await glowing(page)).toEqual([]);
});

test('세종의 글자판: 90초가 지나면 끝나고, 한 낱말로는 통과가 아니다 (2026-12-30)', async ({ page }) => {
  test.slow(); // 가짜 시계로 90초를 한 칸씩 돌린다
  await page.clock.install();
  await openKeys(page);
  await typeWord(page, '소고');
  await expect(page.getByTestId('sk-word')).toHaveText('비녀');
  await page.clock.runFor(70000);
  await expect(page.getByTestId('sk-word')).toBeVisible(); // 아직 끝나지 않았다
  await page.clock.runFor(22000);
  await expect(page.getByTestId('sk-result')).toContainText('☆☆☆낱말 1개를 완성했어요');
  await page.clock.runFor(3000);
  await expect(shown(page, '다음 글자 도전!')).toHaveCount(0);
  await page.getByTestId('sk-replay').click();
  await expect(page.getByTestId('sk-word')).toHaveText('소고');
});

test('세종의 글자판: 두 낱말을 치면 시간이 다 됐을 때 통과한다 (2026-12-30)', async ({ page }) => {
  test.slow();
  await page.clock.install();
  await openKeys(page);
  await typeWord(page, '소고');
  await typeWord(page, '비녀');
  await expect(page.getByTestId('sk-word')).toHaveText('보물');
  await page.clock.runFor(92000);
  await expect(page.getByTestId('sk-result')).toContainText('★☆☆낱말 2개를 완성했어요내 최고 기록!');
  await page.clock.runFor(2500);
  await expect(shown(page, '다음 글자 도전!').first()).toBeVisible();
});

test('세종의 글자판: 시간 제한 없이 하면 지우기가 적을수록 별이 많다 (2026-12-30)', async ({ page }) => {
  await openKeys(page, { tier: '아동반', free: true });
  await expect(page.getByTestId('sk-side')).toHaveText('지우기 0번');
  await tapKeys(page, ['ㄱ', '지우기', 'ㄴ', '지우기', 'ㅇ', '지우기']);
  await expect(page.getByTestId('sk-side')).toHaveText('지우기 3번');
  for (const w of Object.keys(SK_WORDS)) await typeWord(page, w);
  await expect(page.getByTestId('sk-result')).toContainText('★★☆낱말 6개를 완성했어요지우기 3번');
  await expect(shown(page, '다음 글자 도전!').first()).toBeVisible();
  // 다음 놀이(거울 찍기)로 넘어가 끝내도 완성 창이 다시 떠야 한다
  await press(page, shown(page, '다음 글자 도전!').first());
  await press(page, shown(page, '시작하기').first());
  const opts = page.getByText(/^[한글판활찍]$/).filter({ visible: true });
  for (let i = 0; i < 12 && !(await shown(page, '다음 글자 도전!').count()); i += 1) {
    await opts.nth(1 + (i % 4)).click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(200);
  }
  await expect(shown(page, '다음 글자 도전!').first()).toBeVisible();
});

// ── 창준이 부르면 활자 찾기 · 먹 바르고 문질러 찍기 (2026-12-31) ──
const TC_TEXT = '직지심체훈민정음금속활자팔만대장경';
async function openPrintGame(page, name, { free } = {}) {
  await openPrintPicker(page);
  await press(page, shown(page, name).first());
  await press(page, shown(page, free ? '시간 제한 없이 천천히 해볼래요' : '시작하기').first());
  await dismissSenses(page);
}
const tcTiles = (page) => page.locator('[data-testid^="tc-tile-"]');
const tcPlate = (page) => page.getByTestId('tc-plate');
/** 부르는 글자를 n번 찾아 누른다 */
async function setTypes(page, from, to) {
  for (let i = from; i < to; i += 1) {
    await expect(page.getByTestId('tc-call')).toHaveText(`${TC_TEXT[i]}!`);
    await page.waitForTimeout(350); // 상자가 바뀐 직후 0.3초는 누름을 받지 않는다
    await page.getByTestId(`tc-tile-${TC_TEXT[i]}`).click();
    await expect(page.getByTestId('tc-score')).toContainText(`꽂은 활자 ${i + 1}개`);
  }
}
/** 부르는 글자가 아닌 활자 하나를 누른다 */
async function wrongType(page, ch) {
  await page.waitForTimeout(350);
  const ids = await tcTiles(page).evaluateAll((els) => els.filter((e) => e.getAttribute('aria-disabled') !== 'true').map((e) => e.dataset.testid));
  await page.getByTestId(ids.find((id) => id !== `tc-tile-${ch}`)).click();
}

test('활자 찾기: 부른 활자를 누르면 판에 꽂히고, 틀리면 「오자!」, 한 줄이 차면 종이에 찍힌다 (2026-12-31)', async ({ page }) => {
  await openPrintGame(page, '창준이 부르면 활자 찾기', { free: true });
  await expect(page.getByTestId('tc-call')).toHaveText('직!');
  await expect(tcTiles(page)).toHaveCount(6);
  await expect(tcPlate(page)).toHaveAttribute('aria-label', '');
  // 상자의 활자는 거울 글자
  expect(await page.getByTestId('tc-tile-직').locator('[dir="auto"]').first().evaluate((e) => getComputedStyle(e).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)');
  await wrongType(page, '직');
  await expect(page.getByTestId('tc-flash')).toHaveText('오자!');
  await expect(page.getByTestId('tc-chances')).toHaveText('♥♥♡');
  await expect(tcPlate(page)).toHaveAttribute('aria-label', ''); // 틀린 활자는 꽂히지 않는다
  await setTypes(page, 0, 1);
  await expect(tcPlate(page)).toHaveAttribute('aria-label', '직');
  await expect(tcPlate(page)).toContainText('직');
  await setTypes(page, 1, 4);
  await expect(page.getByTestId('tc-paper')).toHaveAttribute('aria-label', '직지심체');
  await expect(page.getByTestId('tc-call')).toHaveText('훈!');
  await expect(tcTiles(page)).toHaveCount(9);
  await setTypes(page, 4, 8);
  await expect(page.getByTestId('tc-call')).toHaveText('금!');
  await expect(tcTiles(page)).toHaveCount(12);
});

test('활자 찾기: 기회 세 번을 다 쓰면 별과 내 기록 — 한 줄이면 통과하고 다음 놀이도 이어진다 (2026-12-31)', async ({ page }) => {
  await openPrintGame(page, '창준이 부르면 활자 찾기', { free: true });
  await setTypes(page, 0, 3);
  for (let i = 0; i < 3; i += 1) await wrongType(page, '체');
  const result = page.getByTestId('tc-result');
  await expect(result).toContainText('☆☆☆활자 3개를 꽂았어요내 최고 기록!');
  await page.waitForTimeout(2500);
  await expect(shown(page, '다음 글자 도전!')).toHaveCount(0); // 한 줄이 안 되면 통과가 아니다
  await page.getByTestId('tc-replay').click();
  await setTypes(page, 0, 5);
  for (let i = 0; i < 3; i += 1) await wrongType(page, '민');
  await expect(result).toContainText('★☆☆활자 5개를 꽂았어요내 최고 기록!');
  expect(await page.evaluate(() => localStorage.getItem('itgyeol.best.print.typeCall'))).toBe('5');
  await press(page, shown(page, '다음 글자 도전!').first());
  await press(page, shown(page, '시작하기').first());
  await expect(page.getByText(/활자는 글자를 거울에 비친 모양으로 새겨요/).filter({ visible: true }).first()).toBeVisible();
});

test('활자 찾기: 시간 제한이 있으면 못 찾을 때 기회가 줄고, 없으면 기다려 준다 (2026-12-31)', async ({ page }) => {
  await openPrintGame(page, '창준이 부르면 활자 찾기');
  await expect(page.getByTestId('tc-flash')).toHaveText('놓쳤어요!', { timeout: 13000 });
  await expect(page.getByTestId('tc-chances')).toHaveText('♥♥♡');
  await expect(page.getByTestId('tc-call')).toHaveText('직!'); // 같은 글자를 다시 부른다
  await openPrintGame(page, '창준이 부르면 활자 찾기', { free: true });
  await page.waitForTimeout(12000);
  await expect(page.getByTestId('tc-chances')).toHaveText('♥♥♥');
});

/** 판을 줄마다(0~4) 왼쪽 끝에서 오른쪽 끝까지 times번 쓴다 */
async function rubBoard(page, times, rows = [0, 1, 2, 3, 4]) {
  await page.getByTestId('ir-board').scrollIntoViewIfNeeded();
  const box = await page.getByTestId('ir-board').boundingBox();
  const cell = box.width / 8;
  for (let k = 0; k < times; k += 1) {
    for (const r of rows) {
      await page.mouse.move(box.x + 2, box.y + (r + 0.5) * cell);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width - 2, box.y + (r + 0.5) * cell, { steps: 12 });
      await page.mouse.up();
    }
  }
}

test('목판 찍기: 먹 바르고 종이 덮고 문지른 뒤 들추면 결과와 별·내 기록, 「한 장 더 찍기」 (2026-12-31)', async ({ page }) => {
  await openPrintGame(page, '먹 바르고 문질러 찍기');
  await page.getByTestId('ir-cover').click({ force: true });
  await expect(page.getByTestId('ir-step')).toHaveText('① 먹 바르기'); // 먹을 바르기 전에는 덮을 수 없다
  await rubBoard(page, 2);
  await page.getByTestId('ir-cover').click();
  await expect(page.getByTestId('ir-step')).toHaveText('② 문지르기');
  await rubBoard(page, 2);
  await page.getByTestId('ir-lift').click();
  const result = page.getByTestId('ir-result');
  await expect(page.getByTestId('ir-print')).toBeVisible();
  await expect(result).toContainText('★★★고르게 찍힌 곳 100%내 최고 기록!빈 칸 0 · 흐림 0 · 번짐 0');
  expect(await page.evaluate(() => localStorage.getItem('itgyeol.best.print.inkRub'))).toBe('100');
  await expect(shown(page, '다음 글자 도전!').first()).toBeVisible();
  await press(page, shown(page, '닫기').first());
  // 한 장 더: 먹을 두 줄만, 너무 많이 바르면 번지고 나머지는 빈다 — 통과가 아니다
  await page.getByTestId('ir-again').click();
  await expect(page.getByTestId('ir-step')).toHaveText('① 먹 바르기');
  await rubBoard(page, 5, [0, 1]);
  await expect(page.getByTestId('ir-msg')).toContainText('먹이 진함');
  await page.getByTestId('ir-cover').click();
  await rubBoard(page, 2);
  await page.getByTestId('ir-lift').click();
  await expect(result).toContainText('☆☆☆고르게 찍힌 곳 0%빈 칸 24 · 흐림 0 · 번짐 16');
  await expect(page.getByTestId('ir-smudge')).toHaveCount(16);
  await expect(page.getByTestId('ir-again')).toBeVisible();
});

test('목판 찍기: 문지른 자리만 찍힌다 (2026-12-31)', async ({ page }) => {
  await openPrintGame(page, '먹 바르고 문질러 찍기');
  await rubBoard(page, 2);
  await page.getByTestId('ir-cover').click();
  await rubBoard(page, 2, [0, 1, 2]);
  await rubBoard(page, 1, [3]);
  await page.getByTestId('ir-lift').click();
  await expect(page.getByTestId('ir-result')).toContainText('★☆☆고르게 찍힌 곳 60%내 최고 기록!빈 칸 8 · 흐림 8 · 번짐 0');
});

test.describe('손가락', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });
  test('목판 찍기: 손가락으로 세로로 쓸어도 화면이 따라 움직이지 않고 먹이 발린다 (2026-12-31)', async ({ page }) => {
    await openPrintGame(page, '먹 바르고 문질러 찍기');
    const board = page.getByTestId('ir-board');
    await board.scrollIntoViewIfNeeded();
    const box = await board.boundingBox();
    const cell = box.width / 8;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    for (let c = 0; c < 8; c += 1) {
      for (let k = 0; k < 6; k += 1) { // 여섯 번 — 번질 만큼
        const x = box.x + (c + 0.5) * cell;
        await touch('touchStart', x, box.y + box.height - 3);
        for (let i = 1; i <= 8; i += 1) await touch('touchMove', x, box.y + box.height - 3 - (i / 8) * (box.height - 6));
        await touch('touchEnd');
      }
      if (c === 0) expect((await board.boundingBox()).y).toBe(box.y);
    }
    expect((await board.boundingBox()).y).toBe(box.y);
    await page.getByTestId('ir-cover').click();
    await rubBoard(page, 2);
    await page.getByTestId('ir-lift').click();
    await expect(page.getByTestId('ir-result')).toContainText('빈 칸 0 · 흐림 0 · 번짐 40'); // 손가락이 끝까지 쓸었다
  });
});

// ── 을자진·형명 그림 (2026-12-31) ──
test.describe('390px 폰', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('을자진 그림: 상쇠와 악기 그림이 이름을 달고, 왼쪽으로 갈 때만 뒤집히며, 상쇠가 맨 위에 그려진다 (2026-12-31)', async ({ page }) => {
    await openFormation(page, '을자진(乙字陣)');
    const field = page.getByTestId('es-field');
    await expect(field).toBeVisible();
    const state = async () => JSON.parse((await page.getByTestId('es-state').textContent()) || '{}');
    const len = async () => parseInt((await page.getByTestId('es-len').innerText()).replace(/[^0-9]/g, ''), 10);
    const box = await field.boundingBox();
    const at = (x, y) => [box.x + 3 + x * (box.width - 6), box.y + 3 + y * (box.height - 6)];
    // 그림의 이름을 그려지는 차례대로 — 첫 그림은 주울 치배
    const drawn = () => field.locator('[role="img"][aria-label]').evaluateAll((els) => els.map((e) => ({ name: e.getAttribute('aria-label'), x: new DOMMatrix(getComputedStyle(e).transform).a, r: e.getBoundingClientRect().toJSON() })));
    await expect.poll(async () => (await drawn()).map((d) => d.name)).toEqual(['징', '상쇠']);
    await expect(field.getByText(/^(쇠|징)$/)).toHaveCount(0); // 글자는 화면에서 뺐다
    // 그림은 44px이고 발이 판정 중심 가까이에 온다 — 한 화면에서 함께 읽어 움직임의 차이를 없앤다
    const feet = await field.evaluate((f) => {
      const st = JSON.parse(f.querySelector('[data-testid="es-state"]').textContent);
      const r = f.querySelector('[aria-label="상쇠"]').getBoundingClientRect();
      const b = f.getBoundingClientRect();
      return { w: r.width, h: r.height, dx: r.x + r.width / 2 - (b.x + 3 + st.h.x * b.width), dy: r.bottom - (b.y + 3 + st.h.y * b.height) };
    });
    expect([feet.w, feet.h]).toEqual([44, 44]);
    expect(Math.abs(feet.dx)).toBeLessThan(2);
    expect(Math.abs(feet.dy)).toBeLessThan(8);
    // 오른쪽·왼쪽
    await page.mouse.move(...at(0.5, 0.5));
    await page.mouse.down();
    const headSide = async () => (await drawn()).find((d) => d.name === '상쇠').x;
    const seen = new Set();
    const t0 = Date.now();
    while (((await len()) < 3 || seen.size < 2) && Date.now() - t0 < 40000) {
      const st = await state();
      if (st.p) await page.mouse.move(...at(st.p.x, st.p.y));
      const now = await field.evaluate((f) => ({ a: JSON.parse(f.querySelector('[data-testid="es-state"]').textContent).a, x: new DOMMatrix(getComputedStyle(f.querySelector('[aria-label="상쇠"]')).transform).a }));
      if (Math.abs(Math.cos(now.a)) > 0.3) {
        expect(now.x, `방향 ${now.a}`).toBe(Math.cos(now.a) < 0 ? -1 : 1);
        seen.add(now.x);
      }
      await page.waitForTimeout(50);
    }
    expect([...seen].sort()).toEqual([-1, 1]);
    expect(Math.abs(await headSide())).toBe(1);
    // 줄 뒤쪽 → 앞쪽 → 상쇠 차례
    const names = (await drawn()).map((d) => d.name);
    expect(names.slice(-4)).toEqual(['북', '장구', '징', '상쇠']);
    await page.mouse.up();
  });

  test('을자진 그림: 마당 맨 위에 서도 그림이 잘리거나 위 글자를 가리지 않는다 (2026-12-31)', async ({ page }) => {
    await openFormation(page, '을자진(乙字陣)');
    const field = page.getByTestId('es-field');
    await expect(field).toBeVisible();
    expect(await field.evaluate((e) => getComputedStyle(e).overflowY)).toBe('visible');
    const text = await page.getByText(/이번 최고/).filter({ visible: true }).first().boundingBox();
    const box = await field.boundingBox();
    // 판정으로 설 수 있는 가장 위(3%)에서 그림 꼭대기
    expect(box.y + 3 + 0.03 * box.height - 44 * 1.1).toBeGreaterThanOrEqual(text.y + text.height - 1);
  });

  test('형명 그림: 장수와 네 깃발 그림이 보이고, 이름·방위 글자와 서로 겹치지 않는다 (2026-12-31)', async ({ page }) => {
    await openFormation(page, '형명(形名)');
    await expect.poll(async () => (await page.getByTestId('hm-phase').textContent()), { timeout: 20000 }).toBe('input');
    await page.waitForTimeout(600); // 커졌던 깃발이 제자리로 돌아온 뒤
    const general = await page.getByLabel('장수', { exact: true }).boundingBox();
    expect(Math.round(general.height)).toBe(84);
    const signal = await page.getByText(/^신호 \d+개$/).boundingBox();
    expect(signal.y).toBeGreaterThanOrEqual(general.y + general.height - 1); // 그림 아래
    const rects = [{ n: '장수', ...general }, { n: '신호', ...signal }];
    for (const [k, name] of [['hyeonmu', '현무기 · 북'], ['cheongnyong', '청룡기 · 동'], ['jujak', '주작기 · 남'], ['baekho', '백호기 · 서']]) {
      const flag = page.getByTestId(`hm-flag-${k}`);
      const f = await flag.boundingBox();
      const img = await flag.locator('img').first().evaluate((e) => ({ src: e.src, ok: e.complete && e.naturalWidth === 256, dim: Number(getComputedStyle(e.parentElement).opacity), r: e.parentElement.getBoundingClientRect().toJSON() }));
      expect([img.r.width, img.r.height, img.dim], k).toEqual([72, 72, 0.85]);
      expect(img.src).toContain(`hm_${k}`);
      expect(img.ok, k).toBe(true);
      const label = await flag.getByText(name, { exact: true }).boundingBox();
      expect(label.y, name).toBeGreaterThanOrEqual(img.r.bottom - 1); // 글자는 그림 아래
      expect(label.y + label.height, name).toBeLessThanOrEqual(f.y + f.height + 1);
      rects.push({ n: k, ...f });
    }
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const [a, b] = [rects[i], rects[j]];
        const over = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
        expect(over, `${a.n}와 ${b.n}`).toBe(false);
      }
    }
  });

  test('형명: 든 깃발은 커지고 또렷해지며 그림자가 생긴다 — 장수를 덮지 않는다 (2026-12-31)', async ({ page }) => {
    await openFormation(page, '형명(形名)');
    await expect.poll(async () => (await page.getByTestId('hm-phase').textContent()), { timeout: 20000 }).toBe('input');
    await page.waitForTimeout(600);
    // 네 깃발이 가장 커졌을 때(1.22배)의 자리를 계산해 장수 그림의 실제 몸(가운데 약 45%)과 견준다
    const g = await page.getByLabel('장수', { exact: true }).boundingBox();
    const body = { l: g.x + g.width * 0.27, r: g.x + g.width * 0.73, t: g.y, b: g.y + g.height };
    for (const k of ['hyeonmu', 'cheongnyong', 'jujak', 'baekho']) {
      const f = await page.getByTestId(`hm-flag-${k}`).boundingBox();
      const [dx, dy] = [f.width * 0.11, f.height * 0.11];
      const over = Math.min(f.x + f.width + dx, body.r) - Math.max(f.x - dx, body.l) > 0 && Math.min(f.y + f.height + dy, body.b) - Math.max(f.y - dy, body.t) > 0;
      expect(over, k).toBe(false);
    }
    // 틀려서 신호를 다시 볼 때 — 든 깃발 하나만 또렷하고(1) 그림자가 있다
    const seq = ((await page.getByTestId('hm-seq').textContent()) || '').split(',');
    await page.getByTestId(`hm-flag-${['hyeonmu', 'jujak'].find((k) => k !== seq[0])}`).click();
    const look = () => page.locator('[data-testid^="hm-flag-"]').evaluateAll((els) => els.map((e) => ({ k: e.dataset.testid.slice(8), o: getComputedStyle(e.querySelector('img').parentElement).opacity, w: e.getBoundingClientRect().width, shadow: getComputedStyle(e).boxShadow !== 'none' })).filter((x) => x.o === '1' && x.w > 108));
    await expect.poll(async () => (await look()).map((x) => `${x.k} ${x.shadow}`), { timeout: 8000, intervals: [30] }).toEqual([`${seq[0]} true`]);
  });

  /** 치배를 n명 이을 때까지 상쇠를 치배 쪽으로 끌며, 그동안 나온 안내 글을 모은다 */
  async function gather(page, n) {
    const field = page.getByTestId('es-field');
    await expect(field).toBeVisible();
    await field.scrollIntoViewIfNeeded();
    const box = await field.boundingBox();
    const seen = [];
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      const msg = await page.getByTestId('es-msg').innerText();
      if (seen[seen.length - 1] !== msg) seen.push(msg);
      if (parseInt((await page.getByTestId('es-len').innerText()).replace(/[^0-9]/g, ''), 10) >= n) break;
      const st = JSON.parse((await page.getByTestId('es-state').textContent()) || '{}');
      if (st.p) await page.mouse.move(box.x + 3 + st.p.x * (box.width - 6), box.y + 3 + st.p.y * (box.height - 6));
      await page.waitForTimeout(50);
    }
    seen.push(await page.getByTestId('es-msg').innerText());
    await page.mouse.up();
    return seen;
  }

  test('을자진: 악기 이름의 받침에 맞게 「징이·장구가·북이·소고가 줄에 붙었어요!」 (2026-12-31)', async ({ page }) => {
    await openFormation(page, '을자진(乙字陣)');
    const seen = await gather(page, 4);
    for (const w of ['징이', '장구가', '북이', '소고가']) expect(seen).toContain(`${w} 줄에 붙었어요!`);
    expect(seen.join()).not.toContain('(가)');
  });

  test('을자진(English): 악기 북은 North가 아니라 Buk, 조사 없는 문장 (2026-12-31)', async ({ page }) => {
    const src = readFileSync(new URL('../src/i18n/en.js', import.meta.url), 'utf8');
    const { default: en } = await import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`);
    const T = (ko) => { expect(en.ui[ko], `영어 번역: ${ko}`).toBeTruthy(); return en.ui[ko]; };
    await openHome(page);
    await page.getByText('English', { exact: true }).filter({ visible: true }).first().click();
    await page.getByTestId('home-board-jinbeop').filter({ visible: true }).first().click();
    const no = page.getByText(T('쓰지 않고 놀기'), { exact: true }).filter({ visible: true }).first();
    await no.click({ timeout: 4000, force: true }).catch(() => {}); // 카메라 질문이 뜨면 닫는다
    const tile = page.getByText(T('을자진(乙字陣)'), { exact: true }).filter({ visible: true }).first();
    if (!(await tile.isVisible().catch(() => false))) await page.getByText(T('다른 놀이 고르기')).filter({ visible: true }).first().click();
    await tile.click();
    await page.getByText(T('시작하기'), { exact: true }).filter({ visible: true }).first().click();
    const seen = await gather(page, 3);
    for (const w of ['Jing', 'Janggu', 'Buk']) expect(seen).toContain(`${w} joined the line!`);
    await expect(page.getByTestId('es-field').getByLabel('North')).toHaveCount(0);
  });
});
