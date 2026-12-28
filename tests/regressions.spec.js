import { test, expect } from '@playwright/test';

test('bug 1: Top 10 renders found slots while playing and all answers after reveal', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(async () => {
    const { createApp, h, reactive } = await import('/node_modules/.vite/deps/vue.js');
    const { default: Top10 } = await import('/src/modes/top10/Display.vue');
    const props = reactive({
      question: { payload: { title: 'Test top tien', count: 2 }, answer: { items: [{ rank: 1, text: 'Eerste' }, { rank: 2, text: 'Tweede' }] } },
      revealed: false,
      top10: { found: [{ rank: 1, text: 'Eerste' }] },
    });
    window.revealTop10 = () => { props.revealed = true; };
    const root = document.createElement('section');
    root.id = 'top10-test';
    document.body.append(root);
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
  await page.addInitScript(() => {
    localStorage.setItem('pq_session', JSON.stringify({ token: 'test', player_id: 1, name: 'Team A' }));
    sessionStorage.setItem('pq_joined', 'TEST00');
  });
  await page.goto('/play/TEST00');
  await page.evaluate(async () => {
    const { state } = await import('/src/socket.ts');
    state.value = { phase: 'lobby', title: 'Testquiz', players: [], scores: [] };
  });
  await page.getByRole('button', { name: 'wissel', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => sessionStorage.getItem('pq_joined'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('pq_session'))).toBeNull();
});

test('bug 6: uitloggen removes the admin key and returns to the login form', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pq_admin_key', 'test'));
  await page.route('**/api/admin/quizzes', route => route.fulfill({ json: [] }));
  await page.goto('/admin');
  await page.getByRole('button', { name: 'uitloggen', exact: true }).click();
  await expect(page.getByPlaceholder('admin key')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('pq_admin_key'))).toBeNull();
});
