import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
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
const call = (cookie, url, method = 'GET', body) => fetch(base + url, {
  method,
  headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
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

let accountA, accountB, ownerQuiz;
async function register(email) {
  const response = await call(null, '/api/register', 'POST', { name: email, email, password: 'Een-veilig-wachtwoord', role: 'maker' });
  assert.equal(response.status, 201);
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  const data = await response.json();
  assert.equal(data.user.role, 'gebruiker');
  const stored = db.prepare('SELECT * FROM users WHERE id=?').get(data.user.id);
  assert.match(stored.password_hash, /^scrypt:/);
  assert.ok(!stored.password_hash.includes('Een-veilig-wachtwoord'));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM auth_sessions WHERE token_hash=?').get(cookie.split(';')[0].split('=')[1]).n, 0);
  return { cookie: cookie.split(';')[0], user: data.user };
}

test('accounts: registration, salted passwords, login, hashed sessions and logout', async () => {
  assert.equal((await call(null, '/api/register', 'POST', { name: 'Kort', email: 'kort@example.test', password: 'kort' })).status, 400);
  accountA = await register('a@example.test');
  accountB = await register('b@example.test');
  const hashes = db.prepare('SELECT password_hash FROM users ORDER BY id').all();
  assert.notEqual(hashes[0].password_hash, hashes[1].password_hash);
  const identity = await (await call(accountA.cookie, '/api/account')).json();
  assert.equal(identity.user.id, accountA.user.id);
  assert.equal((await call(null, '/api/login', 'POST', { email: 'a@example.test', password: 'verkeerd' })).status, 401);
  const login = await call(null, '/api/login', 'POST', { email: 'A@example.test', password: 'Een-veilig-wachtwoord' });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await call(cookie, '/api/logout', 'POST')).status, 200);
  assert.equal((await (await call(cookie, '/api/account')).json()).user, null);
  assert.equal((await call(null, '/api/admin/quizzes')).status, 401);
  assert.equal((await fetch(base + '/api/logout', { method: 'POST', headers: { Origin: 'https://onbekend.example' } })).status, 403);
});

test('rights: every quiz, round, question, answer and player management route rejects foreign ids', async () => {
  ownerQuiz = await (await call(accountA.cookie, '/api/admin/quizzes', 'POST', { title: 'Van A' })).json();
  const q = ownerQuiz.id;
  const r = (await (await call(accountA.cookie, `/api/admin/quiz/${q}/rounds`, 'POST', { type: 'general', title: 'Kennis' })).json()).id;
  const x = (await (await call(accountA.cookie, `/api/admin/round/${r}/questions`, 'POST', { payload: { text: 'Test' }, answer: { text: 'Ja' } })).json()).id;
  const p = (await (await call(null, '/api/join', 'POST', { code: ownerQuiz.code, name: 'Team A' })).json()).player_id;
  const a = db.prepare('INSERT INTO answers (quiz_id,question_id,player_id) VALUES (?,?,?)').run(q, x, p).lastInsertRowid;
  const cases = [
    ['GET', `/quiz/${q}`], ['PUT', `/quiz/${q}`, { title: 'Gestolen' }], ['DELETE', `/quiz/${q}`],
    ['POST', `/quiz/${q}/rounds`, { type: 'general' }], ['PUT', '/rounds/reorder', { ids: [r] }],
    ['PUT', `/round/${r}`, { title: 'Gestolen' }], ['DELETE', `/round/${r}`],
    ['POST', `/round/${r}/questions`, {}], ['PUT', `/question/${x}`, {}], ['DELETE', `/question/${x}`],
    ['GET', `/question/${x}/answers`], ['PUT', `/answer/${a}`, { score: 100 }],
    ['POST', `/quiz/${q}/adjust`, { player_id: p, points: 100 }], ['DELETE', `/quiz/${q}/player/${p}`],
    ...['lobby', 'start', 'next', 'close', 'reveal', 'scoreboard', 'finish', 'reset', 'goto', 'top10-judge'].map(action => ['POST', `/quiz/${q}/${action}`, {}]),
  ];
  for (const [method, url, body] of cases) {
    const response = await call(accountB.cookie, '/api/admin' + url, method, body);
    assert.equal(response.status, 404, method + ' ' + url);
  }
  assert.equal((await (await call(accountB.cookie, '/api/admin/quizzes')).json()).length, 0);
  assert.equal((await call(accountA.cookie, `/api/admin/quiz/${q}`)).status, 200);
  assert.equal((await call(accountB.cookie, '/api/admin/quiz/999999')).status, 404);
});

test('roles: only makers can edit ownerless quizzes, add test modes and access Spotify', async () => {
  assert.equal((await call(accountA.cookie, '/api/admin/quiz/' + game.getQuizByCode('TEST00').id)).status, 404);
  for (const type of ['funda', 'hitster', 'quotes', 'moments', 'top10']) {
    assert.equal((await call(accountA.cookie, `/api/admin/quiz/${ownerQuiz.id}/rounds`, 'POST', { type })).status, 403);
  }
  for (const [method, url] of [['GET', '/api/admin/spotify'], ['POST', '/api/admin/spotify/config'], ['POST', '/api/admin/spotify/device'], ['POST', '/api/admin/spotify/pause'], ['DELETE', '/api/admin/spotify'], ['GET', '/api/spotify/auth'], ['GET', '/api/spotify/callback']]) {
    assert.equal((await call(accountA.cookie, url, method, method === 'POST' ? {} : undefined)).status, 403, url);
  }
  db.prepare("UPDATE users SET role='maker' WHERE id=?").run(accountB.user.id);
  assert.equal((await call(accountB.cookie, '/api/admin/quiz/' + game.getQuizByCode('TEST00').id)).status, 200);
  assert.equal((await call(accountB.cookie, '/api/admin/quiz/' + ownerQuiz.id)).status, 404);
  const own = await (await call(accountB.cookie, '/api/admin/quizzes', 'POST', { title: 'Maker' })).json();
  for (const type of ['funda', 'hitster', 'quotes', 'moments', 'top10']) assert.equal((await call(accountB.cookie, `/api/admin/quiz/${own.id}/rounds`, 'POST', { type })).status, 200);
});

test('bug 5: duplicate names return 409, never another player token; own token reconnects', async () => {
  const join = await call(null, '/api/join', 'POST', { code: ownerQuiz.code, name: 'Uniek' });
  const player = await join.json();
  assert.ok(player.token);
  const duplicate = await call(null, '/api/join', 'POST', { code: ownerQuiz.code, name: ' uniek ' });
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).token, undefined);
  const state = await (await call(null, `/api/state/${ownerQuiz.code}?token=${player.token}`)).json();
  assert.equal(state.me.id, player.player_id);
});

test('uploads: contents, not filename or supplied MIME type, determine allowed media', async () => {
  for (const [content, filename] of [['<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'foto.png'], ['<html><script>alert(1)</script></html>', 'video.mp4']]) {
    const data = new FormData();
    data.append('file', new Blob([content], { type: 'image/png' }), filename);
    assert.equal((await fetch(base + '/api/upload', { method: 'POST', headers: { cookie: accountA.cookie }, body: data })).status, 415);
  }
  const data = new FormData();
  data.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64')]), 'verkeerde-extensie.html');
  const response = await fetch(base + '/api/upload', { method: 'POST', headers: { cookie: accountA.cookie }, body: data });
  assert.equal(response.status, 200);
  assert.match((await response.json()).url, /\.png$/);
});

test('migrations: upgrading an existing database twice preserves legacy data', async () => {
  const legacyDir = await mkdtemp(path.join(tmpdir(), 'pubquiz-legacy-'));
  const file = path.join(legacyDir, 'pubquiz.db');
  let legacy = new DatabaseSync(file);
  legacy.exec("CREATE TABLE quizzes (id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, title TEXT NOT NULL, status TEXT DEFAULT 'draft', phase TEXT DEFAULT 'lobby', round_idx INTEGER DEFAULT 0, question_idx INTEGER DEFAULT 0, question_open INTEGER DEFAULT 0, settings TEXT DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP); INSERT INTO quizzes (id,code,title) VALUES (42,'TEST00','Bewaard')");
  legacy.close();
  try {
    for (let i = 0; i < 2; i++) execFileSync(process.execPath, ['--input-type=module', '-e', "import db from './db.js'; db.close();"], { cwd: import.meta.dirname, env: { ...process.env, DATA_DIR: legacyDir } });
    legacy = new DatabaseSync(file);
    assert.equal(legacy.prepare('SELECT title FROM quizzes WHERE id=42').get().title, 'Bewaard');
    assert.equal(legacy.prepare('SELECT owner_id FROM quizzes WHERE id=42').get().owner_id, null);
    assert.equal(legacy.prepare('SELECT COUNT(*) n FROM migrations').get().n, 2);
    legacy.close();
  } finally { await rm(legacyDir, { recursive: true, force: true }); }
});

test('maker CLI and export: ordinary user quizzes are never exported', async () => {
  execFileSync(process.execPath, ['account.mjs', 'maker', 'b@example.test'], { cwd: import.meta.dirname, env: { ...process.env, DATA_DIR: dir } });
  assert.equal(db.prepare('SELECT role FROM users WHERE email=?').get('b@example.test').role, 'maker');
  const target = path.join(dir, 'export.json');
  execFileSync(process.execPath, ['export.mjs', target], { cwd: import.meta.dirname, env: { ...process.env, DATA_DIR: dir } });
  const exported = JSON.parse(await readFile(target, 'utf8'));
  assert.ok(exported.some(q => q.code === 'TEST00'));
  assert.ok(exported.some(q => q.title === 'Maker'));
  assert.ok(!exported.some(q => q.title === 'Van A'));
});

test('rate limits: registration and login attempts are bounded', async () => {
  for (let i = 0; i < 35; i++) await call(null, '/api/login', 'POST', { email: 'missing@example.test', password: 'verkeerd' });
  const login = await call(null, '/api/login', 'POST', {});
  assert.equal(login.status, 429);
  assert.ok(Number(login.headers.get('retry-after')) > 0);
  for (let i = 0; i < 21; i++) await call(null, '/api/register', 'POST', {});
  assert.equal((await call(null, '/api/register', 'POST', {})).status, 429);
  assert.equal((await fetch(base + '/api/admin/quizzes', { headers: { 'x-admin-key': 'pubquiz-admin' } })).status, 401);
});
