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

test('the phone has no switch button and no standard connection text, only the rules in the lobby', async ({ page }) => {
  await page.route('**/socket.io/**', route => route.abort());
  await page.route('**/api/state/ABCDE?token=test', route => route.fulfill({ json: { ...lobby, me: { id: 1, name: 'Team A' }, quiz_rules: { rules: ['Telefoons alleen om te antwoorden.'], penalty: { wrong: '2 slokken', wrongIcon: '🍻', allCorrect: '' }, rounds: [{ title: 'Kennis', rules: ['Een antwoord per vraag.'], penalty: null, loss: '' }] } } }));
  await page.addInitScript(() => {
    const player = { token: 'test', player_id: 1, name: 'Team A', code: 'ABCDE' };
    localStorage.setItem('pq_player_ABCDE', JSON.stringify(player));
    localStorage.setItem('pq_session', JSON.stringify(player));
    sessionStorage.setItem('pq_joined', 'ABCDE');
  });
  await page.goto('/play/ABCDE');
  await expect(page).toHaveURL('/speel/ABCDE');
  await expect(page.getByRole('heading', { name: 'De regels van vanavond' })).toBeVisible();
  await expect(page.getByText('Telefoons alleen om te antwoorden.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Straffen' })).toContainText('2 slokken');
  await expect(page.getByRole('button', { name: /wissel/i })).toHaveCount(0);
  await expect(page.getByText(/^Verbonden$/)).toHaveCount(0);
  // Nooit verbonden geweest is geen weggevallen verbinding; offline gaan wel.
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.context().setOffline(true);
  await expect(page.getByRole('alert')).toContainText('Verbinding weg');
  await page.context().setOffline(false);
  await expect(page.getByRole('alert')).toHaveCount(0);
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

// iPhone: na typen en insturen bleef de pagina omhoog geschoven staan, met een wit vlak eronder.
test('phone: after sending an answer the page is back at the top and dark all the way down', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.route('**/socket.io/**', route => route.abort());
  const open = { ...lobby, phase: 'question', status: 'active', round_idx: 0, round_count: 1, question_idx: 0, question_count: 1, question_num: 1, question_open: true, server_time: Date.now(), question_deadline: 0,
    round: { id: 1, type: 'general', title: 'Kennis', config: {} }, question: { id: 7, idx: 0, payload: { kind: 'open', text: 'Hoofdstad van Australië?' } }, me: { id: 1, name: 'Team A', score: 0 } };
  await page.route('**/api/state/ABCDE?token=test', route => route.fulfill({ json: open }));
  await page.route('**/api/answer', route => route.fulfill({ json: { ok: true } }));
  await page.addInitScript(() => localStorage.setItem('pq_player_ABCDE', JSON.stringify({ token: 'test', player_id: 1, name: 'Team A', code: 'ABCDE' })));
  await page.goto('/speel/ABCDE');
  const field = page.getByLabel('Jouw antwoord', { exact: true });
  await field.fill('Canberra');
  // Alles achter het telefoonscherm heeft dezelfde kleur als het scherm zelf.
  const colors = await page.evaluate(() => [document.documentElement, document.body, document.querySelector('.phone-root')].map(el => getComputedStyle(el).backgroundColor));
  expect(colors[0]).toBe(colors[2]);
  expect(colors[2]).not.toBe('rgb(255, 255, 255)');
  // Zoals Safari met een open toetsenbord: de pagina staat omhoog geschoven.
  await page.evaluate(() => { document.body.style.paddingBottom = '320px'; window.scrollTo(0, 300); });
  await field.press('Enter');
  await expect.poll(() => page.evaluate(() => [window.scrollY, document.activeElement?.tagName])).toEqual([0, 'BODY']);
});

// Het aliasveld nam de hele rij in, waardoor het antwoord zelf niet in te vullen was.
test('builder: every Top 10 place has a wide answer field next to the aliases', async ({ page }) => {
  const items = Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, text: 'Antwoord ' + (i + 1), aliases: [] }));
  const design = { id: 1, title: 'Lijstjes', settings: {}, theme: {}, is_owner: true, collaborators: [], rounds: [{ id: 2, idx: 0, type: 'top10', title: 'Top 10', config: {}, questions: [{ id: 3, idx: 0, payload: { title: 'Snelste dieren', count: 10 }, answer: { items } }] }] };
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname;
    const json = url === '/api/account' ? { user: { id: 1, name: 'A', role: 'maker' } } : url === '/api/modes' ? [{ id: 'top10', name: 'Top 10', status: 'actief', available: true }] : url === '/api/config' ? { name: 'Pubquiz' } : url === '/api/admin/quiz/1' ? design : url.startsWith('/api/admin') ? [] : {};
    return route.fulfill({ json });
  });
  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/quiz/1');
    await page.getByRole('button', { name: /^Vragen beheren/ }).click();
    const answer = page.getByLabel('Antwoord op plek 1', { exact: true });
    await expect(answer).toHaveValue('Antwoord 1');
    const wide = await answer.boundingBox(), alias = await page.getByLabel('Ook goed voor plek 1', { exact: true }).boundingBox();
    expect(wide.width).toBeGreaterThan(150);
    expect(wide.width).toBeGreaterThan(alias.width);
  }
});

// Een nieuwe, nog lege vraag liet de bouwer vastlopen (quotes).
for (const type of ['general', 'funda', 'hitster', 'quotes', 'moments', 'top10', 'meme', 'tekenen', 'plaat', 'locatie']) {
  test(`builder: an empty ${type} question opens without errors and can be filled in`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => message.type() === 'error' && /TypeError|ReferenceError/.test(message.text()) && errors.push(message.text()));
    await page.route(/openstreetmap/, route => route.abort());
    const design = { id: 1, title: 'Leeg', settings: {}, theme: {}, is_owner: true, collaborators: [], rounds: [{ id: 2, idx: 0, type, title: 'Ronde', config: {}, questions: [{ id: 3, idx: 0, payload: {}, answer: {} }] }] };
    await page.route('**/api/**', route => {
      const url = new URL(route.request().url()).pathname;
      const json = url === '/api/account' ? { user: { id: 1, name: 'A', role: 'maker' } } : url === '/api/modes' ? [{ id: type, name: type, status: 'actief', available: true }] : url === '/api/config' ? { name: 'Pubquiz' } : url === '/api/admin/quiz/1' ? design : url.startsWith('/api/admin') ? [] : {};
      return route.fulfill({ json });
    });
    await page.goto('/quiz/1');
    await page.getByRole("button", { name: /beheren/ }).first().click();
    await page.waitForLoadState('networkidle');
    const fields = page.locator('main textarea:visible, main input:visible:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=number])');
    await expect(fields.first()).toBeVisible();
    await fields.first().pressSequentially('abc');
    await expect(fields.first()).toHaveValue(/abc/);
    if (type === 'quotes') {
      await page.getByPlaceholder('Naam B').pressSequentially('Joris');
      await page.getByRole('button', { name: 'B', exact: true }).click();
      await expect(page.getByText('Juiste afzender: Joris')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

// Media kun je vanuit een map op het veld slepen, zonder de verkenner te openen.
for (const [type, field] of [['meme', 'image'], ['plaat', null], ['locatie', null], ['moments', null]]) {
  test(`builder: a photo can be dragged onto the ${type} upload field`, async ({ page }) => {
    let uploads = 0;
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    await page.route(/openstreetmap/, route => route.abort());
    await page.route('**/uploads/**', route => route.fulfill({ contentType: 'image/png', body: png }));
    const design = { id: 1, title: 'Slepen', settings: {}, theme: {}, is_owner: true, collaborators: [], rounds: [{ id: 2, idx: 0, type, title: 'Ronde', config: {}, questions: [{ id: 3, idx: 0, payload: {}, answer: {} }] }] };
    await page.route('**/api/**', route => {
      const url = new URL(route.request().url()).pathname;
      if (url === '/api/upload') { uploads++; return route.fulfill({ json: { url: '/uploads/gesleept.png' } }); }
      const json = url === '/api/account' ? { user: { id: 1, name: 'A', role: 'maker' } } : url === '/api/modes' ? [{ id: type, name: type, status: 'actief', available: true }] : url === '/api/config' ? { name: 'Pubquiz' } : url === '/api/admin/quiz/1' ? design : url.startsWith('/api/admin') ? [] : {};
      return route.fulfill({ json });
    });
    await page.goto('/quiz/1');
    await page.getByRole('button', { name: /beheren/ }).first().click();
    const zone = page.locator('.dropzone:visible').first();
    await expect(zone).toBeVisible();
    const drag = (locator, name, mime) => locator.evaluate((element, file) => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(atob(file.base64), c => c.charCodeAt(0))], file.name, { type: file.mime }));
      const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    }, { name, mime, base64: png.toString('base64') });
    await drag(zone, 'notitie.txt', 'text/plain');
    await expect(zone.getByRole('alert')).toContainText('niet worden gebruikt');
    expect(uploads).toBe(0);
    await drag(zone, 'foto.png', 'image/png');
    await expect(zone.locator('img[src="/uploads/gesleept.png"]').first()).toBeVisible();
    expect(uploads).toBeGreaterThan(0);
    // Naast het veld loslaten mag de bouwer niet vervangen door de foto.
    expect(await drag(page.locator('h1').first(), 'foto.png', 'image/png')).toBe(true);
    if (field) await expect(zone.getByLabel('Media-URL')).toHaveValue('/uploads/gesleept.png');
  });
}

// Nakijken voor de onthulling werd overschreven; daarna moet Fout ook echt Fout blijven.
test('host: an open answer can be rejected after the reveal and shows as wrong', async ({ page }) => {
  let phase = 'question', score = null;
  const view = () => ({ id: 1, title: 'Quiz', code: 'ABC', status: phase, phase, question_open: phase === 'question' ? 1 : 0, design_id: 1,
    state: { phase, status: phase, question_open: phase === 'question', players: [], scores: [] }, round: { type: 'general', config: {} },
    question: { id: 1, payload: { kind: 'open', text: 'Wat?', points: 10 }, answer: { text: 'Goed antwoord' } },
    players: [{ id: 5, name: 'Lange Naam' }], scores: [{ player_id: 5, score: score || 0 }], answers: [{ id: 9, player_id: 5, player_name: 'Lange Naam', payload: { text: 'iets anders' }, score }] });
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname;
    if (url === '/api/admin/answer/9') { score = route.request().postDataJSON().score; return route.fulfill({ json: { ok: true } }); }
    return route.fulfill({ json: url === '/api/account' ? { user: { id: 1, name: 'A', role: 'maker' } } : url === '/api/admin/session/1' ? view() : url === '/api/config' ? { name: 'Pubquiz' } : {} });
  });
  await page.goto('/host/1');
  await expect(page.getByText('iets anders')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Afkeuren: Lange Naam' })).toHaveCount(0);
  phase = 'reveal'; score = 10;
  await expect(page.getByText('Goed +10')).toBeVisible();
  await page.getByRole('button', { name: 'Afkeuren: Lange Naam' }).click();
  await expect(page.getByRole('button', { name: 'Afkeuren: Lange Naam' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.host-answers .plate-status')).toHaveText('Fout');
  expect(score).toBe(0);
});

// Telefoonbediening: gelijke antwoorden in een tik, en de grote knop wacht tot alles beoordeeld is.
test('host phone: judge equal answers together and reject the rest before publishing', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  const answers = [{ id: 1, player_name: 'An', payload: { text: 'Fiets' }, score: null }, { id: 2, player_name: 'Bo', payload: { text: 'fiets!' }, score: null }, { id: 3, player_name: 'Cas', payload: { text: 'auto' }, score: null }];
  const calls = [];
  const view = () => ({ status: 'question', phase: 'question', title: 'Quiz', players: [1, 2, 3], answers, round: { type: 'plaat', title: 'Foto' },
    question: { id: 1, payload: { points: 10 }, answer: { text: 'Een fiets' } }, state: { question_open: false, question_num: 1, question_count: 2 } });
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname;
    if (url.endsWith('/mode/judge')) {
      const body = route.request().postDataJSON(); calls.push(body);
      for (const answer of answers) if (body.answer_ids.includes(answer.id)) answer.score = body.good ? 10 : 0;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: url === '/api/account' ? { user: { id: 1, name: 'A', role: 'maker' } } : url === '/api/admin/session/1' ? view() : {} });
  });
  await page.goto('/host/1/telefoon');
  await expect(page.getByRole('button', { name: 'Foto onthullen' })).toBeEnabled();
  await page.getByRole('button', { name: 'Goed: Fiets' }).click();
  await page.getByRole('button', { name: 'Rest is fout (1)' }).click();
  await expect(page.getByRole('button', { name: 'Fout: auto' })).toHaveAttribute('aria-pressed', 'true');
  expect(calls).toEqual([{ answer_ids: [1, 2], good: true }, { answer_ids: [3], good: false }]);
});

test('host phone: after logging in you land on the page from the QR code', async ({ page }) => {
  let user = null;
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname;
    if (url === '/api/login') user = { id: 1, name: 'A', role: 'maker' };
    return route.fulfill({ json: url === '/api/account' || url === '/api/login' ? { user } : url === '/api/admin/session/7' ? { status: 'lobby', phase: 'lobby', title: 'Quiz', players: [], answers: [], state: {} } : {} });
  });
  await page.goto('/host/7/telefoon');
  await page.getByLabel('E-mail').fill('a@example.test');
  await page.getByLabel('Wachtwoord').fill('test-wachtwoord-1');
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await expect(page.getByRole('button', { name: 'Quiz starten' })).toBeVisible();
});

test('host phone: the Spotify setup fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname;
    return route.fulfill({ json: url === '/api/account' ? { user: { id: 1, name: 'A', role: 'maker' } }
      : url === '/api/admin/session/1' ? { status: 'question', phase: 'question', title: 'Quiz', players: [], answers: [], round: { type: 'hitster', title: 'Hitster' }, question: { id: 1, payload: {}, answer: { year: 1975, title: 'Lied', artist: 'Band' } }, state: { question_open: true } }
      : url.includes('spotify') ? { configured: false, connected: false, redirect_uri: 'https://strafrondje.voorbeeld.invalid/api/spotify/callback' } : {} });
  });
  await page.goto('/host/1/telefoon');
  await expect(page.getByText('Muziek via Spotify')).toBeVisible();
  await expect(page.locator('.hp code')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
