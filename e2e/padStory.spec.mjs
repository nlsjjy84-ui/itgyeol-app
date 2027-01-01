// 「진으로 막아라 · 1판」 — 자판(PC)과 터치(폰)로 실제로 조작해 본다 (2027-01-01)
import { test, expect, openHome, enterBoard, press } from './helpers.mjs';

const state = async (page) => JSON.parse(await page.getByTestId('ps-state').textContent());
const shown = (page, text) => page.getByText(text, { exact: true }).filter({ visible: true }).first();

/** 진법 판을 열면 맨 앞 놀이라 바로 이 놀이의 미션이 보인다 */
async function openGame(page) {
  await openHome(page);
  await enterBoard(page, '진법');
  await expect(shown(page, '진으로 막아라 · 1판')).toBeVisible();
  await press(page, shown(page, '시작하기'));
  await expect(page.getByTestId('ps-field')).toBeVisible();
}

/** 누르고 있을 자판을 바꿔 준다 — 안 쓰는 키는 떼고, 새 키만 누른다 */
function holder(page) {
  const down = new Set();
  return async (want) => {
    for (const k of [...down]) if (!want.includes(k)) { await page.keyboard.up(k); down.delete(k); }
    for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
  };
}
const keysTo = ([x, y], [tx, ty], e = 0.025) => [tx - x > e && 'KeyD', x - tx > e && 'KeyA', ty - y > e && 'KeyS', y - ty > e && 'KeyW'].filter(Boolean);
const nearest = (s) => [...s.spots].sort((a, b) => Math.hypot(a[0] - s.x, a[1] - s.y) - Math.hypot(b[0] - s.x, b[1] - s.y))[0];

test.describe('PC 자판', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('목록 맨 앞에 있고(성인반·아동반), 설명 아래에 기록과 놀이 규칙이 따로 적혀 있다', async ({ page }) => {
    await openHome(page);
    await enterBoard(page, '진법');
    const notes = page.getByTestId('mission-notes').filter({ visible: true });
    await expect(notes).toContainText('기록: 조선 『오위진법』(1451)');
    await expect(notes).toContainText('놀이 규칙: 「방진은 버티고 예진은 뚫는다」');
    await press(page, page.getByText(/다른 놀이 고르기/).filter({ visible: true }).first());
    const first = page.getByTestId('game-grid').filter({ visible: true }).locator(':scope > *').first();
    await expect(first).toContainText('진으로 막아라 · 1판');
    await shown(page, '아동반').click();
    await expect(first).toContainText('진으로 막아라 · 1판');
  });

  test('W A S D와 방향키로 군사 6명을 모으면 들판으로 이어진다', async ({ page }) => {
    await openGame(page);
    await expect(page.getByTestId('ps-howto')).toContainText('W A S D · Enter · Shift · Space');
    expect(await state(page)).toMatchObject({ scene: 'camp', men: 0, foes: 0 });
    const hold = holder(page);
    const ARROW = { KeyW: 'ArrowUp', KeyA: 'ArrowLeft', KeyS: 'ArrowDown', KeyD: 'ArrowRight' };
    await expect.poll(async () => {
      const s = await state(page);
      if (s.scene !== 'camp' || !s.spots.length) return s.men;
      const keys = keysTo([s.x, s.y], nearest(s));
      await hold(s.men < 3 ? keys : keys.map((k) => ARROW[k])); // 앞의 셋은 W A S D, 뒤의 셋은 방향키
      return s.men;
    }, { timeout: 40000, intervals: [30] }).toBe(6);
    await hold([]);
    await expect(page.getByTestId('ps-howto')).toHaveCount(0);
    await expect.poll(async () => (await state(page)).scene).toBe('field');
    await expect(page.getByTestId('ps-say')).toContainText('네모로 버텨!');
    await expect(page.getByTestId('ps-men')).toHaveText('군사 6/6');
  });

  test('Shift로 진이 바뀌고, Enter를 누르고 있는 동안만 방진이 된다', async ({ page }) => {
    await openGame(page);
    await expect(page.getByTestId('ps-form')).toHaveText('방진');
    await page.keyboard.press('ShiftLeft');
    await expect(page.getByTestId('ps-form')).toHaveText('예진');
    expect((await state(page)).form).toBe('ye');
    await page.keyboard.press('ShiftRight');
    await expect(page.getByTestId('ps-form')).toHaveText('방진');
    // 군사가 한 명은 있어야 진을 편다
    await page.keyboard.down('Enter');
    await page.waitForTimeout(200);
    expect((await state(page)).open).toBe(null);
    await page.keyboard.up('Enter');
    const hold = holder(page);
    await expect.poll(async () => {
      const s = await state(page);
      await hold(s.men ? [] : keysTo([s.x, s.y], nearest(s)));
      return s.men;
    }, { timeout: 20000, intervals: [30] }).toBe(1);
    await page.keyboard.down('Enter');
    await expect.poll(async () => (await state(page)).open).toBe('bang');
    await expect(page.getByTestId('ps-bang')).toBeVisible();
    await page.waitForTimeout(600);
    expect((await state(page)).open, '누르고 있는 동안 그대로').toBe('bang');
    await page.keyboard.up('Enter');
    await expect.poll(async () => (await state(page)).open).toBe(null);
  });

  test('Space와 방향키가 화면을 스크롤하지 않고, 고른 진 · 놀이판 · 버튼이 한 화면에 들어온다', async ({ page }) => {
    await openGame(page);
    // 놀이판을 품은 스크롤 칸 — 맨 위로 올려 두고(내려갈 자리가 있게) 누른다
    const top = (to) => page.getByTestId('ps-field').evaluate((el, v) => {
      let n = el.parentElement;
      while (n && !(n.scrollHeight > n.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement;
      if (v !== null) n.scrollTop = v;
      return n.scrollTop;
    }, to);
    await expect.poll(() => top(null)).toBeGreaterThan(20); // 시작하면 버튼까지 내려와 있다
    for (const id of ['ps-form', 'ps-field', 'gp-A', 'gp-B', 'gp-C']) await expect(page.getByTestId(id), id).toBeInViewport({ ratio: 0.99 });
    await page.getByTestId('ps-field').click({ position: { x: 300, y: 200 }, force: true });
    await top(0);
    for (const k of ['Space', 'ArrowDown', 'ArrowDown', 'Space']) await page.keyboard.press(k);
    await page.waitForTimeout(400);
    expect(await top(null)).toBe(0);
    // 브라우저의 기본 동작을 정말 막는지 — 놀이 키는 막고, 다른 키는 그대로 둔다
    const blocked = (code) => page.evaluate((c) => !document.body.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true, cancelable: true })), code);
    for (const k of ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) expect(await blocked(k), k).toBe(true);
    for (const k of ['Tab', 'F5', 'PageDown']) expect(await blocked(k), k).toBe(false);
  });

  test('끝까지: 세 장면을 깨면 별과 내 기록이 나오고 보따리로 이어진다', async ({ page }) => {
    test.setTimeout(200_000);
    await openGame(page);
    const hold = holder(page);
    const scenes = new Set();
    const t0 = Date.now();
    while (Date.now() - t0 < 150_000 && !(await page.getByTestId('ps-result').count())) {
      const s = await state(page);
      scenes.add(s.scene);
      const me = [s.x, s.y];
      if (s.scene === 'camp') await hold(s.spots.length ? keysTo(me, nearest(s)) : []);
      else if (s.loose) { await hold([]); await page.keyboard.press('Space'); }
      else if (s.scene === 'field' || s.mobs || s.warn) {
        if (s.form !== 'bang') { await hold([]); await page.keyboard.press('ShiftLeft'); } else await hold(['Enter']);
      } else if (s.form !== 'ye') { await hold([]); await page.keyboard.press('ShiftLeft'); }
      else if (s.open || !s.boss || s.boss.moving) await hold([]);
      else {
        // 적장과 같은 줄에 떨어져 서서, 적장 쪽을 보고 돌진한다
        const b = s.boss;
        const [spot, face] = b.x === 0.5 ? [[b.x, b.y + 0.4], 'KeyW'] : b.x > 0.5 ? [[b.x - 0.4, b.y], 'KeyD'] : [[b.x + 0.4, b.y], 'KeyA'];
        const go = keysTo(me, spot);
        await hold(go);
        if (!go.length) {
          await page.keyboard.down(face);
          await page.keyboard.press('Enter');
          await page.waitForTimeout(50);
          await page.keyboard.up(face);
        }
      }
      await page.waitForTimeout(20);
    }
    await hold([]);
    expect([...scenes]).toEqual(['camp', 'field', 'boss']);
    const result = page.getByTestId('ps-result');
    await expect(result).toContainText(/^[★☆]{3}/);
    await expect(result).toContainText('내 최고 기록!');
    const { men } = await state(page);
    await expect(result).toContainText(`남은 군사 ${men}명`);
    expect(await page.evaluate(() => localStorage.getItem('itgyeol.best.jinbeop.padStory1'))).toBe(String(men));
    await expect(shown(page, '보따리 풀기')).toBeVisible({ timeout: 10000 });
    await expect(shown(page, '다음 진법 도전!')).toBeVisible();
  });
});

test.describe('폰 390픽셀 터치', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  async function touch(page) {
    const cdp = await page.context().newCDPSession(page);
    return (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
  }

  test('왼쪽을 끌면 그 자리에 조이스틱이 생겨 장수가 움직이고, 떼면 사라지고 멈춘다', async ({ page }) => {
    await openGame(page);
    await expect(page.getByTestId('ps-howto')).toContainText('왼쪽을 누르고 끌면');
    const box = await page.getByTestId('ps-field').boundingBox();
    const t = await touch(page);
    const a = await state(page);
    const [x, y] = [box.x + 80, box.y + box.height * 0.7];
    await t('touchStart', [1, x, y]);
    const stick = await page.getByTestId('gp-stick').boundingBox();
    expect(Math.abs(stick.x + stick.width / 2 - x)).toBeLessThan(2);
    expect(Math.abs(stick.y + stick.height / 2 - y)).toBeLessThan(2);
    await t('touchMove', [1, x + 50, y]);
    await expect.poll(async () => (await state(page)).x).toBeGreaterThan(a.x + 0.1);
    expect(Math.abs((await state(page)).y - a.y), '옆으로만').toBeLessThan(0.01);
    await t('touchEnd');
    await expect(page.getByTestId('gp-stick')).toHaveCount(0);
    await page.waitForTimeout(100);
    const b = await state(page);
    await page.waitForTimeout(300);
    expect((await state(page)).x, '떼면 멈춘다').toBe(b.x);
  });

  test('멀티 터치: 조이스틱을 끄는 동안 A를 누르면 방진, B를 누르면 진이 바뀐다', async ({ page }) => {
    await openGame(page);
    const box = await page.getByTestId('ps-field').boundingBox();
    const t = await touch(page);
    const at = async (id) => { const b = await page.getByTestId(id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const [A, B] = [await at('gp-A'), await at('gp-B')];
    const [x, y] = [box.x + 90, box.y + box.height + 60]; // 놀이판 아래 빈 곳에서도 된다
    // 가장 가까운 군사 한 명을 데려온다
    await t('touchStart', [1, x, y]);
    await expect.poll(async () => {
      const s = await state(page);
      if (s.men) return s.men;
      const p = nearest(s);
      const d = Math.hypot(p[0] - s.x, p[1] - s.y) || 1;
      await t('touchMove', [1, x + ((p[0] - s.x) / d) * 50, y + ((p[1] - s.y) / d) * 50]);
      return s.men;
    }, { timeout: 20000, intervals: [30] }).toBe(1);
    const mid = [1, x, y - 50];
    await t('touchMove', mid);
    await t('touchStart', mid, [2, ...A]);
    await expect.poll(async () => (await state(page)).open).toBe('bang');
    const s1 = await state(page);
    await page.waitForTimeout(400);
    const s2 = await state(page);
    expect(s2.open).toBe('bang');
    expect(s2.y, '방진인 채로 위로 움직인다').toBeLessThan(s1.y);
    await t('touchEnd', [2, ...A]); // A만 뗀다 — 조이스틱은 그대로
    await expect.poll(async () => (await state(page)).open).toBe(null);
    await expect(page.getByTestId('gp-stick')).toBeVisible();
    await t('touchStart', mid, [3, ...B]);
    await expect(page.getByTestId('ps-form')).toHaveText('예진');
    await t('touchEnd');
    await expect(page.getByTestId('gp-stick')).toHaveCount(0);
  });

  test('버튼이 놀이판을 가리지 않고, 고른 진 · 놀이판 · 버튼이 한 화면에 들어온다', async ({ page }) => {
    await openGame(page);
    const f = await page.getByTestId('ps-field').boundingBox();
    for (const id of ['gp-A', 'gp-B', 'gp-C']) {
      const b = await page.getByTestId(id).boundingBox();
      expect(b.y, id).toBeGreaterThanOrEqual(f.y + f.height);
      expect(b.x, `${id}는 오른쪽`).toBeGreaterThan(390 / 2 - 1);
    }
    for (const id of ['ps-form', 'ps-field', 'gp-A', 'gp-B', 'gp-C']) await expect(page.getByTestId(id), id).toBeInViewport({ ratio: 0.99 });
  });
});
