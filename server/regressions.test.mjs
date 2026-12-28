import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-test-'));
process.env.DATA_DIR = dir;
const { default: db } = await import('./db.js');
const game = await import('./game.js');
const child = spawn(process.execPath, ['index.js'], {
  cwd: import.meta.dirname,
  env: { ...process.env, PORT: '0', ADMIN_KEY: 'regression-test-key' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stderr.on('data', chunk => { output += chunk; });
const base = await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Server start timeout: ' + output)), 15000);
  child.once('exit', code => { clearTimeout(timeout); reject(new Error('Server exited: ' + code + output)); });
  child.stdout.on('data', chunk => {
    output += chunk;
    const match = output.match(/http:\/\/localhost:(\d+)/);
    if (match && match[1] !== '0') { clearTimeout(timeout); resolve(match[0]); }
  });
});
after(async () => {
  child.kill();
  await once(child, 'exit');
  db.close();
  await rm(dir, { recursive: true, force: true });
});
const request = (url, method = 'GET', body) => fetch(base + url, {
  method,
  headers: { 'Content-Type': 'application/json', 'x-admin-key': 'regression-test-key' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

test('bug 2: numeric and exponent-like codes never resolve as ids; TEST00 remains valid', async () => {
  for (const code of ['482913', '12E345', 'TEST00']) {
    const { lastInsertRowid: id } = db.prepare('INSERT INTO quizzes (code,title) VALUES (?,?)').run(code, code);
    assert.equal(game.getQuizByCode(code.toLowerCase()).id, id);
    assert.equal(game.getQuizById(String(id)).code, code);
    const response = await request('/api/state/' + code);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).code, code);
  }
  assert.equal(game.getQuizById('12E345'), null);
  for (let i = 0; i < 20; i++) {
    const response = await request('/api/admin/quizzes', 'POST', { title: 'Nieuw' });
    assert.equal(response.status, 200);
    assert.match((await response.json()).code, /^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/);
  }
});

test('bug 3: editing a question without idx preserves its ordering', async () => {
  const quiz = game.getQuizByCode('TEST00');
  const { lastInsertRowid: round } = db.prepare('INSERT INTO rounds (quiz_id,idx,type,title) VALUES (?,0,?,?)').run(quiz.id, 'general', 'Test');
  const insert = db.prepare('INSERT INTO questions (round_id,idx) VALUES (?,?)');
  insert.run(round, 0);
  const { lastInsertRowid: question } = insert.run(round, 1);
  const response = await request('/api/admin/question/' + question, 'PUT', { payload: { text: 'Bewerkt' }, answer: { text: 'Ja' } });
  assert.equal(response.status, 200);
  assert.equal(db.prepare('SELECT idx FROM questions WHERE id=?').get(question).idx, 1);
  assert.equal(game.getQuestions(round)[1].payload.text, 'Bewerkt');
});
