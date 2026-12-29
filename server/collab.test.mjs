import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-collab-'));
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

test('medebouwers: uitnodigen op e-mailadres geeft bewerken en spelen, niet verwijderen of uitnodigen', async () => {
  const owner = await register('eigenaar@example.test');
  const friend = await register('vriend@example.test');
  const stranger = await register('vreemde@example.test');
  const quiz = (await call(owner.cookie, '/api/admin/quizzes', 'POST', { title: 'Samen' })).data;
  const url = `/api/admin/quiz/${quiz.id}`;
  assert.equal((await call(friend.cookie, url)).status, 404);

  assert.equal((await call(owner.cookie, url + '/collaborators', 'POST', { email: 'niemand@example.test' })).status, 404);
  assert.equal((await call(owner.cookie, url + '/collaborators', 'POST', { email: 'eigenaar@example.test' })).status, 400);
  assert.equal((await call(owner.cookie, url + '/collaborators', 'POST', { email: ' Vriend@example.test ' })).status, 200);
  assert.equal((await call(owner.cookie, url + '/collaborators', 'POST', { email: 'vriend@example.test' })).status, 200, 'nogmaals uitnodigen is onschadelijk');

  const listed = (await call(friend.cookie, '/api/admin/quizzes')).data;
  assert.deepEqual(listed.map(q => [q.title, q.isOwner]), [['Samen', false]]);
  assert.equal((await call(friend.cookie, url)).data.isOwner, false);
  assert.equal((await call(owner.cookie, url)).data.isOwner, true);
  const round = await call(friend.cookie, url + '/rounds', 'POST', { type: 'general' });
  assert.equal(round.status, 200);
  await call(friend.cookie, `/api/admin/round/${round.data.id}/questions`, 'POST', { payload: { kind: 'open', text: 'Vraag' }, answer: { text: 'Ja' } });
  const session = await call(friend.cookie, url + '/sessions', 'POST', {});
  assert.equal(session.status, 200);
  assert.equal((await call(friend.cookie, '/api/admin/session/' + session.data.id)).status, 200);
  assert.equal((await call(owner.cookie, '/api/admin/session/' + session.data.id)).status, 200);

  assert.equal((await call(friend.cookie, url, 'DELETE')).status, 403);
  assert.equal((await call(friend.cookie, url + '/collaborators', 'POST', { email: 'vreemde@example.test' })).status, 403);
  assert.equal((await call(stranger.cookie, url + '/collaborators')).status, 404);

  const people = (await call(owner.cookie, url + '/collaborators')).data;
  assert.deepEqual(people.map(p => p.email), ['vriend@example.test']);
  assert.equal((await call(friend.cookie, url + '/collaborators')).data[0].email, undefined, 'e-mailadressen alleen voor de eigenaar');

  assert.equal((await call(owner.cookie, `${url}/collaborators/${people[0].id}`, 'DELETE')).status, 200);
  assert.equal((await call(friend.cookie, url)).status, 404);
  assert.equal((await call(friend.cookie, '/api/admin/session/' + session.data.id)).status, 404);
});
