import { test, expect } from '@playwright/test';

const lobby = { code: 'ABCDE', title: 'Testquiz', phase: 'lobby', status: 'lobby', players: [{ id: 1, name: 'Team A' }], scores: [], team_mode: 'teams' };
test.beforeEach(async ({ page }) => {
  await page.route('**/api/config', route => route.fulfill({ json: { name: 'Pubquiz', publicUrl: 'http://127.0.0.1:5178' } }));
  await page.route('**/api/account', route => route.fulfill({ json: { user: null } }));
});

test('bug 1: Top 10 renders found slots while playing and all answers after reveal', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(async () => {
    const { createApp, h, reactive } = await import('/node_modules/.vite/deps/vue.js');
    const { default: Top10 } = await import('/src/modes/top10/Display.vue');
    const props = reactive({ question: { payload: { title: 'Test top tien', count: 2 }, answer: { items: [{ rank: 1, text: 'Eerste' }, { rank: 2, text: 'Tweede' }] } }, revealed: false, top10: { found: [{ rank: 1, text: 'Eerste' }] } });
    window.revealTop10 = () => { props.revealed = true; };
    const root = document.createElement('section'); root.id = 'top10-test'; document.body.append(root);
    createApp({ render: () => h(Top10, props) }).mount(root);
  });
  const component = page.locator('#top10-test');
  await expect(component).toContainText('Eerste');
  await expect(component).toContainText('???');
  await expect(component).not.toContainText('Tweede');
  await page.evaluate(() => window.revealTop10());
  await expect(component).toContainText('Tweede');
  expect(errors).toEqual([]);
});

test('bug 6: wissel clears the player session and navigates home', async ({ page }) => {
  await page.route('**/socket.io/**', route => route.abort());
  await page.route('**/api/state/ABCDE?token=test', route => route.fulfill({ json: { ...lobby, me: { id: 1, name: 'Team A' } } }));
  await page.addInitScript(() => {
    const player = { token: 'test', player_id: 1, name: 'Team A', code: 'ABCDE' };
    localStorage.setItem('pq_player_ABCDE', JSON.stringify(player));
    localStorage.setItem('pq_session', JSON.stringify(player));
    sessionStorage.setItem('pq_joined', 'ABCDE');
  });
  await page.goto('/play/ABCDE');
  await expect(page).toHaveURL('/speel/ABCDE');
  await page.getByRole('button', { name: 'wissel', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => sessionStorage.getItem('pq_joined'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('pq_player_ABCDE'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('pq_session'))).toBeNull();
});

test('bug 6: uitloggen ends the account session and clears the obsolete admin key', async ({ page }) => {
  let loggedIn = true;
  await page.route('**/api/account', route => route.fulfill({ json: { user: loggedIn ? { id: 1, name: 'A', role: 'gebruiker' } : null } }));
  await page.route('**/api/logout', route => { loggedIn = false; return route.fulfill({ json: { ok: true } }); });
  await page.route('**/api/admin/quizzes', route => route.fulfill({ json: [] }));
  await page.addInitScript(() => localStorage.setItem('pq_admin_key', 'test'));
  await page.goto('/admin');
  await expect(page).toHaveURL('/quizzen');
  await page.getByRole('button', { name: 'uitloggen', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Inloggen' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('pq_admin_key'))).toBeNull();
});

test('timer: a wrong phone clock does not affect the server countdown', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { createApp, h } = await import('/node_modules/.vite/deps/vue.js');
    const { default: Countdown } = await import('/src/components/Countdown.vue');
    Date.now = () => 9999999999999;
    const root = document.createElement('div'); root.id = 'timer-test'; document.body.append(root);
    createApp({ render: () => h(Countdown, { state: { phase: 'question', server_time: 1000, question_deadline: 31000 } }) }).mount(root);
  });
  await expect(page.locator('#timer-test')).toContainText('30 s');
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(`bug 8: lobby with thirty participants fits ${viewport.width}x${viewport.height} without scrolling`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route('**/socket.io/**', route => route.abort());
    await page.route('**/api/state/ABCDE', route => route.fulfill({ json: { ...lobby, players: Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: 'Deelnemer ' + (i + 1) })) } }));
    await page.goto('/display/ABCDE');
    await expect(page).toHaveURL('/scherm/ABCDE');
    // Zoals in het ontwerp: twee volle rijen op de vloer, de rest staat aan de bar.
    const shown = await page.locator('.player-grid li').count();
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(30);
    await expect(page.getByText(`En nog ${30 - shown} aan de bar.`)).toBeVisible();
    await expect(page.getByText('30 teams', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Scan om mee te doen' })).toBeVisible();
    await expect.poll(() => page.locator('.guest img').evaluateAll(all => all.filter(image => image.naturalWidth > 0).length)).toBe(shown);
    const bounds = await page.locator('.pub').boundingBox();
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    const size = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
    expect(size.width).toBeLessThanOrEqual(viewport.width);
    expect(size.height).toBeLessThanOrEqual(viewport.height);
  });
}
