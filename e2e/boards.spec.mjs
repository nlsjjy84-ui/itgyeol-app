// 판 여섯 개와 전래놀이 열두 가지가 모두 열리고 미션까지 보이는지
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
