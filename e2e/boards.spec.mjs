// 판 여섯 개와 전래놀이 열두 가지가 모두 열리고 미션까지 보이는지
import { test, expect, openHome, enterBoard, press, BOARDS, FOLK_GAMES } from './helpers.mjs';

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
