import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-hitster-'));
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

test('hitster: alleen met meerderheid komt een kaart erbij, een keer, en vooraf lekt niets', async () => {
  const host = await register('hitster@example.test');
  db.prepare("UPDATE users SET role='maker' WHERE email='hitster@example.test'").run();
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title: 'Platen' })).data;
  const round = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'hitster' })).data;
  const add = (title, year, starter = false) => call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', { payload: { starter }, answer: { title, artist: 'Artiest', year, image: `/uploads/${title}.jpg` } });
  await add('Start', 1980, true);
  await add('Gelijk', 1980);
  await add('Verdeeld', 1990);
  const session = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).data;
  const players = [];
  for (const name of ['An', 'Bo', 'Cas']) players.push((await call(null, '/api/join', 'POST', { code: session.code, name })).data);
  const act = action => call(host.cookie, `/api/admin/session/${session.id}/${action}`, 'POST', {});
  const view = async () => (await call(null, '/api/state/' + session.code)).data;
  const answer = positions => Promise.all(positions.map((position, i) => position === null ? null : call(null, '/api/answer', 'POST', { token: players[i].token, payload: { position } })));
  await act('start');
  await act('next');

  let state = await view();
  assert.deepEqual(state.timeline.map(card => card.title), ['Start']);
  assert.ok(!JSON.stringify(state).includes('Gelijk'), 'titel en cover van het nummer blijven verborgen');
  // Zelfde jaar: links en rechts zijn allebei goed.
  await answer([0, 1, null]);
  await act('reveal');
  await act('reveal');
  state = await view();
  assert.deepEqual(state.timeline.map(card => [card.title, card.year]), [['Gelijk', 1980], ['Start', 1980]], 'twee van drie goed: precies een keer erbij');

  await act('next');
  await answer([2, 0, null]);
  await act('reveal');
  state = await view();
  
  assert.equal(state.question.answer.title, 'Verdeeld');
  assert.equal(state.timeline.length, 2, 'een van drie is geen meerderheid');
});
