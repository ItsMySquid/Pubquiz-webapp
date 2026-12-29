import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-maker-'));
process.env.DATA_DIR = dir;
process.env.NODE_ENV = 'test';
const { default: db } = await import('./db.js');
const child = spawn(process.execPath, ['--experimental-sqlite', 'index.js'], {
  cwd: import.meta.dirname,
  env: { ...process.env, PORT: '0', ADMIN_KEY: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const base = await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Server start timeout')), 15000);
  child.stdout.on('data', chunk => {
    const match = String(chunk).match(/http:\/\/localhost:([1-9]\d*)/);
    if (match) { clearTimeout(timeout); resolve(match[0]); }
  });
});
after(async () => {
  child.kill();
  await once(child, 'exit');
  db.close();
  await rm(dir, { recursive: true, force: true });
});

const call = async (cookie, url, method = 'GET', body) => {
  const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
};
const register = email => call(null, '/api/register', 'POST', { name: email, email, password: 'Een-veilig-wachtwoord' });

test('beheer beschrijft per spelmodus wat het doet', async () => {
  const { modes } = await import('./modes/index.js');
  for (const mode of Object.values(modes)) {
    assert.ok(mode.explanation && mode.guide?.fill && mode.guide?.score, mode.id);
  }
});

test('beheer: alleen makers beoordelen modules en zetten ze aan of uit', async () => {
  const user = await register('gebruiker@example.test');
  const maker = await register('maker@example.test');
  db.prepare("UPDATE users SET role='maker' WHERE email=?").run('maker@example.test');

  assert.equal((await call(null, '/api/maker/overview')).status, 401);
  assert.equal((await call(user.cookie, '/api/maker/overview')).status, 403);
  assert.equal((await call(user.cookie, '/api/maker/modes/funda', 'PUT', { active: true, approved: true })).status, 403);

  const start = (await call(maker.cookie, '/api/maker/overview')).data;
  assert.equal(start.modes.length, 10);
  assert.deepEqual(start.modes.filter(m => m.approved).map(m => m.id), ['general']);
  assert.ok(start.modes.every(m => m.active));
  assert.equal(start.canImport, true);

  assert.equal((await call(maker.cookie, '/api/maker/modes/onbekend', 'PUT', { active: true, approved: true })).status, 404);
  assert.equal((await call(maker.cookie, '/api/maker/modes/funda', 'PUT', { active: 'ja', approved: true })).status, 400);

  // goedgekeurd: ook gewone gebruikers mogen de module toevoegen
  assert.equal((await call(maker.cookie, '/api/maker/modes/funda', 'PUT', { active: true, approved: true, note: 'Getest' })).status, 200);
  const funda = async cookie => (await call(cookie, '/api/modes')).data.find(m => m.id === 'funda');
  assert.equal((await funda(user.cookie)).canAdd, true);
  const quiz = (await call(user.cookie, '/api/admin/quizzes', 'POST', { title: 'Met funda' })).data;
  const round = await call(user.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'funda' });
  assert.equal(round.status, 200);
  await call(user.cookie, `/api/admin/round/${round.data.id}/questions`, 'POST', { payload: { title: 'Huis' }, answer: { price: 100000 } });
  assert.equal((await call(user.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).status, 200);

  // uitgeschakeld: niemand voegt toe of start, ook een maker niet
  await call(maker.cookie, '/api/maker/modes/funda', 'PUT', { active: false, approved: true });
  assert.equal((await funda(maker.cookie)).canAdd, false);
  assert.equal((await call(user.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'funda' })).status, 403);
  assert.equal((await call(user.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).status, 403);

  const saved = (await call(maker.cookie, '/api/maker/overview')).data.modes.find(m => m.id === 'funda');
  assert.equal(saved.active, false);
  assert.equal(saved.usage, 1);
});

test('beheer: de gedeelde quiz wordt één keer geïmporteerd en nooit overschreven', async () => {
  const maker = await call(null, '/api/login', 'POST', { email: 'maker@example.test', password: 'Een-veilig-wachtwoord' });
  assert.equal((await call(maker.cookie, '/api/maker/shared/import', 'POST', {})).status, 200);
  const overview = (await call(maker.cookie, '/api/maker/overview')).data;
  assert.equal(overview.canImport, false);
  assert.equal(overview.shared[0].title, 'Vrienden Pubquiz');
  assert.equal(overview.shared[0].rounds.length, 10);
  assert.equal((await call(maker.cookie, '/api/maker/shared/import', 'POST', {})).status, 409);
});
