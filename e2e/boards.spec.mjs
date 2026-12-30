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

test('기와밟기: 지나간 사람을 앞으로 보내면 공주가 계속 걷고, 끝나면 별과 내 기록이 나온다 (2026-12-29)', async ({ page }) => {
  await openHome(page);
  await enterBoard(page, '진법');
  const tile = page.getByText('기와밟기', { exact: true }).filter({ visible: true }).first();
  if (!(await tile.isVisible().catch(() => false))) await press(page, page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first());
  await press(page, page.getByText('기와밟기', { exact: true }).filter({ visible: true }).first());
  await press(page, page.getByText('시작하기', { exact: true }).filter({ visible: true }).first());
  const r = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const steps = () => { const el = document.querySelector('[data-testid="giwa-steps"]'); return el ? parseInt(el.innerText, 10) : -1; };
    const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
    let last = steps();
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) { const s = steps(); if (s !== last) { last = s; await sleep(60); press(); } if (s >= 12) break; await sleep(20); }
    return last;
  });
  expect(r).toBeGreaterThanOrEqual(12);
  await expect(page.getByTestId('giwa-result')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('giwa-result')).toContainText('★');
  await expect(page.getByTestId('giwa-result')).toContainText('내 최고 기록!');
});

test('고사리꺾기: 앞소리가 끝난 뒤 받으면 한 명씩 넘어가고, 끝나면 별과 내 기록 (2026-12-30)', async ({ page }) => {
  await openHome(page);
  await enterBoard(page, '진법');
  const tile = page.getByText('고사리꺾기', { exact: true }).filter({ visible: true }).first();
  if (!(await tile.isVisible().catch(() => false))) await press(page, page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first());
  await press(page, page.getByText('고사리꺾기', { exact: true }).filter({ visible: true }).first());
  await press(page, page.getByText('시작하기', { exact: true }).filter({ visible: true }).first());
  const n = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const cnt = () => { const el = document.querySelector('[data-testid="gosari-count"]'); return el ? parseInt(el.innerText, 10) : -1; };
    const bub = () => { const el = document.querySelector('[data-testid="gosari-bubble"]'); return el ? el.innerText : ''; };
    const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) { if (bub().includes('이제 내 차례')) { await sleep(100); press(); await sleep(250); } if (cnt() >= 10) break; await sleep(25); }
    return cnt();
  });
  expect(n).toBeGreaterThanOrEqual(10);
  await expect(page.getByTestId('gosari-result')).toBeVisible({ timeout: 40000 });
  await expect(page.getByTestId('gosari-result')).toContainText('내 최고 기록!');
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
