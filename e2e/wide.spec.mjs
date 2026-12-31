// 넓은 화면(가로 900px 이상): 홈은 놀이 판이 첫 화면에 다 보이고, 본문은 1120px을 넘지 않는다 (2026-12-31)
import { test, expect, openHome, dismissSenses, BOARDS } from './helpers.mjs';

const IDS = ['jinbeop', 'print', 'tbd', 'hangul', 'talchum', 'dancheong'];
const ROUTES = ['진법', '훈민정음 · 인쇄', '전래놀이', '한글 테트리스', '탈춤 · 가면극', '단청 · 전통 문양'];
const boxOf = (loc) => loc.boundingBox();
const shown = (page, text) => page.getByText(text, { exact: true }).filter({ visible: true }).first();
const cardBoxes = (page) => Promise.all(IDS.map((id) => boxOf(page.getByTestId('home-board-' + id))));
const colsOf = (boxes) => new Set(boxes.map((b) => Math.round(b.x))).size;

/** 스크롤하지 않은 첫 화면 안에 판 여섯 칸이 통째로 들어 있는지 */
async function expectAllInFirstScreen(page, msg) {
  const { width, height } = page.viewportSize();
  for (const [i, b] of (await cardBoxes(page)).entries()) {
    expect(b.y, `${msg} ${BOARDS[i]} 위`).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height, `${msg} ${BOARDS[i]} 아래`).toBeLessThanOrEqual(height);
    expect(b.x, `${msg} ${BOARDS[i]} 왼쪽`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `${msg} ${BOARDS[i]} 오른쪽`).toBeLessThanOrEqual(width);
  }
}

/** 홈 본문의 직속 칸(제목 줄·격자·유물 칸·만든 사람…)이 차지하는 왼쪽 끝과 오른쪽 끝 */
const bodySpan = (page) => page.getByTestId('home-boards').evaluate((grid) => {
  const rects = [...grid.parentElement.children].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
  return { n: rects.length, left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)) };
});

test.describe('1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('홈: 스크롤 없이 여섯 판이 모두 보이고(3열), 본문은 가운데 1120px 안', async ({ page }) => {
    await openHome(page);
    for (const n of BOARDS) await expect(shown(page, n), n).toBeInViewport({ ratio: 1 });
    await expectAllInFirstScreen(page, '1440');
    expect(colsOf(await cardBoxes(page))).toBe(3);
    const span = await bodySpan(page);
    expect(span.n).toBeGreaterThan(6);
    expect(span.right - span.left).toBeLessThanOrEqual(1120);
    expect(span.right - span.left).toBeGreaterThan(1100); // 너무 좁아지지도 않게
    expect(Math.abs(span.left - (1440 - span.right))).toBeLessThanOrEqual(1); // 가운데
  });

  test('홈: 인사는 격자 위 한 줄, 둘러보기와 QR은 격자 아래 2열, 언어 단추는 오른쪽 위', async ({ page }) => {
    await openHome(page);
    const grid = await boxOf(page.getByTestId('home-boards'));
    const hello = await boxOf(page.getByTestId('home-hello'));
    expect(hello.y + hello.height).toBeLessThanOrEqual(grid.y);
    expect(hello.height).toBeLessThan(35); // 한 줄
    const pair = page.getByTestId('home-pair').locator(':scope > *');
    await expect(pair).toHaveCount(2);
    await expect(pair.nth(0)).toContainText('3분 둘러보기');
    await expect(pair.nth(0)).toContainText('다 보고 나면 위 여섯 개의 판에서');
    await expect(pair.nth(1)).toContainText('줄 서지 말고 내 폰으로');
    const [a, b] = [await boxOf(pair.nth(0)), await boxOf(pair.nth(1))];
    expect(a.y).toBeGreaterThanOrEqual(grid.y + grid.height);
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
    expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
    for (const label of ['日本語', '다크']) {
      const c = await boxOf(shown(page, label));
      expect(c.x, label).toBeGreaterThan(1100);
      expect(c.y + c.height, label).toBeLessThan(grid.y);
    }
    // 둘러보기를 닫으면 QR 한 칸이 줄을 채운다
    await page.getByLabel('닫기').filter({ visible: true }).first().click();
    await expect(pair).toHaveCount(1);
    expect((await boxOf(pair.nth(0))).width).toBeGreaterThan(1100);
  });

  test('판 여섯 개: 위쪽 「지금 / 다른 놀이 고르기」 띠가 가운데 1120px 안', async ({ page }) => {
    test.slow();
    await openHome(page);
    for (const [i, name] of ROUTES.entries()) {
      await page.getByTestId('home-board-' + IDS[i]).filter({ visible: true }).first().click();
      await dismissSenses(page);
      const band = page.locator('[data-testid="game-bar"], [data-testid="game-grid"]').filter({ visible: true }).first();
      const check = async (what) => {
        const b = await boxOf(band);
        expect(b.width, `${name} ${what}`).toBeLessThanOrEqual(1120);
        expect(b.width, `${name} ${what}`).toBeGreaterThan(1000);
        expect(Math.abs(b.x - (1440 - b.x - b.width)), `${name} ${what} 가운데`).toBeLessThanOrEqual(2);
      };
      await expect(band).toBeVisible();
      await check('처음');
      const more = page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first();
      if (await more.count()) {
        await more.click();
        await expect(page.getByTestId('game-grid').filter({ visible: true }).first()).toBeVisible();
        await check('펼친 목록');
      }
      await page.getByText('‹ 홈').filter({ visible: true }).first().click();
      await expect(page.getByTestId('home-boards').filter({ visible: true }).first()).toBeVisible();
    }
  });
});

test('넓은 화면: 900~1119px은 2열, 1120px부터 3열이고, 네 언어 모두 첫 화면(높이 900)에 여섯 판이 다 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openHome(page);
  for (const lang of ['한국어', 'English', '中文', '日本語']) {
    await shown(page, lang).click();
    for (const [width, cols] of [[900, 2], [1119, 2], [1120, 3], [1440, 3]]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(async () => colsOf(await cardBoxes(page)), `${lang} ${width}`).toBe(cols);
      await expectAllInFirstScreen(page, `${lang} ${width}`);
      const span = await bodySpan(page);
      expect(span.right - span.left).toBeLessThanOrEqual(1120);
    }
  }
});

test('폰(420px)과 899px은 예전 차례 그대로: 인사 → 둘러보기 → 판 한 줄에 하나', async ({ page }) => {
  await openHome(page);
  for (const width of [420, 899]) {
    await page.setViewportSize({ width, height: 860 });
    await expect(page.getByTestId('home-hello')).toHaveCount(0);
    const y = async (loc) => (await boxOf(loc)).y;
    const hello = await y(page.getByText('손끝으로 만나는 여섯 가지 전통', { exact: false }));
    const tour = await y(page.getByText('다 보고 나면 아래 여섯 개의 판에서', { exact: false }));
    const boxes = await cardBoxes(page);
    expect(hello).toBeLessThan(tour);
    expect(tour).toBeLessThan(boxes[0].y);
    expect(colsOf(boxes)).toBe(1);
    expect(Math.round(boxes[0].width)).toBe(width - 44);
  }
});
