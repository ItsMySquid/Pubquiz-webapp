import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-builder-'));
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

const login = await register('bouwer@example.test');
const session = async (quizId, cookie = login.cookie) => (await call(cookie, `/api/admin/quiz/${quizId}/sessions`, 'POST', {})).data;
const act = (id, action) => call(login.cookie, `/api/admin/session/${id}/${action}`, 'POST', {});
const view = async id => (await call(login.cookie, '/api/admin/session/' + id)).data;

test('straf, kleuren en standaardpunten: standaard uit de quiz, afwijking per ronde', async () => {
  const quiz = (await call(login.cookie, '/api/admin/quizzes', 'POST', { title: 'Straf', settings: { points: 25, penalty: { wrong: '3 slokken', allCorrect: 'host neemt een shotje' } } })).data;
  const addRound = async config => (await call(login.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'general', config })).data.id;
  const addQuestion = (round, extra) => call(login.cookie, `/api/admin/round/${round}/questions`, 'POST', { payload: { kind: 'mc', text: 'V', options: ['a', 'b'], ...extra }, answer: { choice: 0 } });
  const plain = await addRound({});
  await addQuestion(plain, {});
  await addQuestion(plain, { points: 5 });
  const own = await addRound({ penalty: { wrong: '1 shotje', wrongIcon: '🥃' }, points: 3, theme: { backgroundColor: '#000000' } });
  await addQuestion(own, {});

  const { id } = await session(quiz.id);
  assert.equal((await view(id)).state.penalty, null, 'geen straf in de lobby');
  await act(id, 'start');
  let state = (await view(id)).state;
  assert.deepEqual(state.penalty, { wrong: '3 slokken', allCorrect: 'host neemt een shotje', wrongIcon: '🍻', allCorrectIcon: '✅' });
  assert.equal(state.theme.backgroundColor, undefined);
  await act(id, 'next');
  assert.equal((await view(id)).question.payload.points, 25);
  for (const step of ['close', 'reveal', 'next']) await act(id, step);
  assert.equal((await view(id)).question.payload.points, 5);
  for (const step of ['close', 'reveal', 'next', 'next']) await act(id, step);
  state = (await view(id)).state;
  assert.equal(state.phase, 'round_intro');
  assert.deepEqual(state.penalty, { wrong: '1 shotje', allCorrect: 'host neemt een shotje', wrongIcon: '🥃', allCorrectIcon: '✅' });
  assert.equal(state.theme.backgroundColor, '#000000');
  await act(id, 'next');
  assert.equal((await view(id)).question.payload.points, 3);
});

test('straf en punten: ongeldige waarden worden geweigerd', async () => {
  for (const settings of [{ points: -1 }, { points: 'veel' }, { penalty: { wrong: 5 } }, { penalty: { wrong: 'x'.repeat(201) } }]) {
    assert.equal((await call(login.cookie, '/api/admin/quizzes', 'POST', { title: 'Fout', settings })).status, 400, JSON.stringify(settings));
  }
});
