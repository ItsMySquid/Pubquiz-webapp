import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
const { io } = createRequire(new URL('../client/package.json', import.meta.url))('socket.io-client');

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-test-'));
process.env.DATA_DIR = dir;
process.env.NODE_ENV = 'test';
process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ''} --experimental-sqlite`;
const { default: db } = await import('./db.js');
const game = await import('./game.js');
const designs = await import('./designs.js');
async function startServer() {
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
  return { child, base };
}
let { child, base } = await startServer();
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
  for (const code of ['482913', '12E345', 'OLD000']) {
    const { lastInsertRowid: id } = db.prepare('INSERT INTO quizzes (code,title) VALUES (?,?)').run(code, code);
    db.prepare('INSERT INTO quiz_designs (id,title) VALUES (?,?)').run(id, code);
    db.prepare('UPDATE quizzes SET design_id=? WHERE id=?').run(id, id);
    db.prepare('INSERT INTO quiz_legacy_codes (quiz_id,code) VALUES (?,?)').run(id, code);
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
    const quiz = await response.json();
    assert.equal(quiz.code, undefined);
    const round = await (await request(`/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'general' })).json();
    await request(`/api/admin/round/${round.id}/questions`, 'POST', { payload: { kind: 'open', text: 'Test' }, answer: { text: 'Ja' } });
    const session = await (await request(`/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).json();
    assert.match(session.code, /^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/);
  }
});

test('bug 3: editing a question without idx preserves its ordering', async () => {
  const quiz = game.getQuizByCode('OLD000');
  const { lastInsertRowid: round } = db.prepare('INSERT INTO quiz_rounds (quiz_id,idx,type,title) VALUES (?,0,?,?)').run(quiz.design_id, 'general', 'Test');
  const insert = db.prepare('INSERT INTO quiz_questions (round_id,idx) VALUES (?,?)');
  insert.run(round, 0);
  const { lastInsertRowid: question } = insert.run(round, 1);
  const response = await request('/api/admin/question/' + question, 'PUT', { payload: { text: 'Bewerkt' }, answer: { text: 'Ja' } });
  assert.equal(response.status, 200);
  assert.equal(db.prepare('SELECT idx FROM quiz_questions WHERE id=?').get(question).idx, 1);
  assert.equal(designs.designQuestions(round)[1].payload.text, 'Bewerkt');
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
  const x = (await (await call(accountA.cookie, `/api/admin/round/${r}/questions`, 'POST', { payload: { kind: 'open', text: 'Test' }, answer: { text: 'Ja' } })).json()).id;
  const session = await (await call(accountA.cookie, `/api/admin/quiz/${q}/sessions`, 'POST', {})).json();
  ownerQuiz.session = session.id;
  ownerQuiz.code = session.code;
  const runtimeQuestion = game.currentContext(game.getQuizById(session.id)).question.id;
  const p = (await (await call(null, '/api/join', 'POST', { code: ownerQuiz.code, name: 'Team A' })).json()).player_id;
  const a = db.prepare('INSERT INTO answers (quiz_id,question_id,player_id) VALUES (?,?,?)').run(session.id, runtimeQuestion, p).lastInsertRowid;
  const cases = [
    ['GET', `/quiz/${q}`], ['GET', `/quiz/${q}/validation`], ['PUT', `/quiz/${q}`, { title: 'Gestolen' }], ['DELETE', `/quiz/${q}`],
    ['POST', `/quiz/${q}/rounds`, { type: 'general' }], ['PUT', '/rounds/reorder', { ids: [r] }],
    ['PUT', `/round/${r}`, { title: 'Gestolen' }], ['DELETE', `/round/${r}`],
    ['POST', `/round/${r}/questions`, {}], ['PUT', `/question/${x}`, {}], ['DELETE', `/question/${x}`],
    ['POST', `/quiz/${q}/duplicate`, {}], ['POST', `/round/${r}/duplicate`, {}], ['POST', `/question/${x}/duplicate`, {}],
    ['PUT', '/questions/reorder', { ids: [x] }], ['POST', `/quiz/${q}/sessions`, {}], ['GET', `/quiz/${q}/sessions`],
    ['GET', `/session/${session.id}`], ['GET', `/session/${session.id}/answers/${runtimeQuestion}`], ['PUT', `/answer/${a}`, { score: 100 }],
    ['POST', `/session/${session.id}/adjust`, { player_id: p, points: 100 }], ['DELETE', `/session/${session.id}/player/${p}`],
    ...['lobby', 'start', 'next', 'close', 'extend', 'reveal', 'scoreboard', 'finish', 'reset', 'goto', 'top10-judge', 'mode/judge'].map(action => ['POST', `/session/${session.id}/${action}`, {}]),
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
  assert.equal((await call(accountA.cookie, '/api/admin/quiz/' + game.getQuizByCode('OLD000').id)).status, 404);
  for (const type of ['funda', 'hitster', 'quotes', 'moments', 'top10']) {
    assert.equal((await call(accountA.cookie, `/api/admin/quiz/${ownerQuiz.id}/rounds`, 'POST', { type })).status, 403);
  }
  for (const [method, url] of [['GET', '/api/admin/spotify'], ['POST', '/api/admin/spotify/config'], ['POST', '/api/admin/spotify/device'], ['POST', '/api/admin/spotify/pause'], ['DELETE', '/api/admin/spotify'], ['GET', '/api/spotify/auth'], ['GET', '/api/spotify/callback']]) {
    assert.equal((await call(accountA.cookie, url, method, method === 'POST' ? {} : undefined)).status, 403, url);
  }
  db.prepare("UPDATE users SET role='maker' WHERE id=?").run(accountB.user.id);
  assert.equal((await call(accountB.cookie, '/api/admin/quiz/' + game.getQuizByCode('OLD000').id)).status, 200);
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
  legacy.exec("CREATE TABLE quizzes (id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, title TEXT NOT NULL, status TEXT DEFAULT 'draft', phase TEXT DEFAULT 'lobby', round_idx INTEGER DEFAULT 0, question_idx INTEGER DEFAULT 0, question_open INTEGER DEFAULT 0, settings TEXT DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP); INSERT INTO quizzes (id,code,title) VALUES (42,'OLD000','Bewaard')");
  legacy.close();
  try {
    for (let i = 0; i < 2; i++) execFileSync(process.execPath, ['--input-type=module', '-e', "import db from './db.js'; db.close();"], { cwd: import.meta.dirname, env: { ...process.env, DATA_DIR: legacyDir } });
    legacy = new DatabaseSync(file);
    assert.equal(legacy.prepare('SELECT title FROM quizzes WHERE id=42').get().title, 'Bewaard');
    assert.equal(legacy.prepare('SELECT owner_id FROM quizzes WHERE id=42').get().owner_id, null);
    assert.equal(legacy.prepare('SELECT COUNT(*) n FROM migrations').get().n, 5);
    assert.equal(legacy.prepare('SELECT title FROM quiz_designs WHERE id=42').get().title, 'Bewaard');
    legacy.close();
  } finally { await rm(legacyDir, { recursive: true, force: true }); }
});

test('maker CLI and export: ordinary user quizzes are never exported', async () => {
  execFileSync(process.execPath, ['account.mjs', 'maker', 'b@example.test'], { cwd: import.meta.dirname, env: { ...process.env, DATA_DIR: dir } });
  assert.equal(db.prepare('SELECT role FROM users WHERE email=?').get('b@example.test').role, 'maker');
  const target = path.join(dir, 'export.json');
  execFileSync(process.execPath, ['export.mjs', target], { cwd: import.meta.dirname, env: { ...process.env, DATA_DIR: dir } });
  const exported = JSON.parse(await readFile(target, 'utf8'));
  assert.ok(exported.some(q => q.code === 'OLD000'));
  assert.ok(exported.some(q => q.title === 'Maker'));
  assert.ok(!exported.some(q => q.title === 'Van A'));
});

async function buildQuiz(title, rounds, settings = {}) {
  const quiz = await (await call(accountA.cookie, '/api/admin/quizzes', 'POST', { title, settings: { timerSeconds: 0, ...settings } })).json();
  for (const questions of rounds) {
    const round = await (await call(accountA.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'general' })).json();
    for (const question of questions) assert.equal((await call(accountA.cookie, `/api/admin/round/${round.id}/questions`, 'POST', question)).status, 200);
  }
  return quiz;
}
const action = (id, action, body = {}) => call(accountA.cookie, `/api/admin/session/${id}/${action}`, 'POST', body);
const playerState = async (session, player) => (await call(null, `/api/state/${session.code}${player ? '?token=' + player.token : ''}`)).json();
const mcQuestion = { payload: { kind: 'mc', text: 'Welke is goed?', options: ['Nee', 'Ja'], points: 10 }, answer: { choice: 1 } };

test('acceptance 1-4 and bugs 4/7: full two-round game, slides, snapshot isolation and clean replay', async () => {
  const quiz = await buildQuiz('Volledig spel', [[mcQuestion, { payload: { kind: 'slide', title: 'Pauze', text: 'Even wachten' } }], [{ payload: { kind: 'open', text: 'Zeg ja', points: 10 }, answer: { text: 'ja' } }]], { showScoreboard: false });
  const session = await (await call(accountA.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).json();
  const players = [];
  for (const name of ['A', 'B', 'C']) players.push(await (await call(null, '/api/join', 'POST', { code: session.code, name })).json());
  await action(session.id, 'start');
  await action(session.id, 'next');
  let state = await playerState(session);
  assert.equal(state.question_count, 1);
  assert.equal(state.question_num, 1);
  assert.equal(state.question.answer, undefined);
  assert.deepEqual(state.scores, []);
  const original = designs.fullDesign(quiz.id).rounds[0].questions[0];
  await call(accountA.cookie, `/api/admin/question/${original.id}`, 'PUT', { payload: { ...original.payload, text: 'Gewijzigd' }, answer: { choice: 0 } });
  state = await playerState(session);
  assert.equal(state.question.payload.text, 'Welke is goed?');
  for (let i = 0; i < players.length; i++) assert.equal((await call(null, '/api/answer', 'POST', { token: players[i].token, payload: { choice: i < 2 ? 1 : 0 } })).status, 200);
  // Met het laatste antwoord volgt de onthulling vanzelf.
  assert.equal((await call(null, '/api/answer', 'POST', { token: players[0].token, payload: { choice: 0 } })).status, 400);
  state = await playerState(session);
  assert.equal(state.question.answer.choice, 1);
  assert.deepEqual(state.scores, []);
  await action(session.id, 'next');
  state = await playerState(session);
  assert.equal(state.phase, 'slide');
  assert.equal(state.question_open, false);
  await action(session.id, 'next');
  assert.equal((await playerState(session)).phase, 'round_end');
  await action(session.id, 'next');
  await action(session.id, 'next');
  for (let i = 0; i < players.length; i++) await call(null, '/api/answer', 'POST', { token: players[i].token, payload: { text: i === 0 ? 'ja' : 'nee' } });
  await action(session.id, 'next');
  await action(session.id, 'next');
  await action(session.id, 'next');
  await action(session.id, 'next');
  state = await playerState(session);
  assert.equal(state.phase, 'finished');
  assert.deepEqual(state.scores.map(p => [p.name, p.score]), [['A', 20], ['B', 10], ['C', 0]]);
  const replay = await (await call(accountA.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).json();
  assert.notEqual(replay.code, session.code);
  assert.deepEqual((await playerState(replay)).players, []);
  assert.deepEqual((await playerState(session)).scores, state.scores);
  assert.equal((await call(accountB.cookie, `/api/admin/session/${session.id}`)).status, 404);
});

test('acceptance 7: server deadline survives a restart and rejects an answer two seconds late', async () => {
  const quiz = await buildQuiz('Timer', [[mcQuestion]], { timerSeconds: 1 });
  const session = await (await call(accountA.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).json();
  const player = await (await call(null, '/api/join', 'POST', { code: session.code, name: 'Timerteam' })).json();
  await action(session.id, 'start');
  await action(session.id, 'next');
  const before = await playerState(session);
  assert.ok(before.question_deadline > before.server_time);
  const stopped = once(child, 'exit');
  child.kill();
  await stopped;
  await delay(Math.max(0, before.question_deadline + 2000 - Date.now()));
  ({ child, base } = await startServer());
  const after = await playerState(session, player);
  assert.equal(after.question_deadline, before.question_deadline);
  assert.equal(after.question_open, false);
  assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload: { choice: 1 } })).status, 400);
});

test('timer: question and round overrides, 15 seconds per Top 10 turn, no timer for slides and host adds 15 seconds', async () => {
  const { openQuestion } = await import('./timer.js');
  const quiz = { settings: { timerSeconds: 30 } };
  const round = { type: 'general', config: { timerSeconds: 10 } };
  assert.equal(openQuestion(quiz, round, { payload: { timerSeconds: 0 } }, 0).question_deadline, 0);
  const timed = openQuestion(quiz, round, { payload: {} }, 0);
  assert.equal(timed.question_deadline - timed.question_ts, 10000);
  const turn = openQuestion(quiz, { ...round, type: 'top10' }, { payload: {} }, 0);
  assert.equal(turn.question_deadline - turn.question_ts, 15000);
  assert.equal(openQuestion(quiz, round, { payload: { kind: 'slide' } }, 0).question_deadline, 0);
  const design = await buildQuiz('Verlengen', [[mcQuestion]], { timerSeconds: 30 });
  const session = await (await call(accountA.cookie, `/api/admin/quiz/${design.id}/sessions`, 'POST', {})).json();
  await action(session.id, 'start'); await action(session.id, 'next');
  const before = await playerState(session);
  const host = await (await call(accountA.cookie, '/api/admin/session/' + session.id)).json();
  assert.equal(host.question.id, before.question.id);
  assert.equal((await action(session.id, 'extend')).status, 200);
  assert.equal((await playerState(session)).question_deadline, before.question_deadline + 15000);
  await action(session.id, 'close');
  assert.equal((await playerState(session)).question_open, false);
  await action(session.id, 'scoreboard');
  assert.equal((await playerState(session)).phase, 'scoreboard');
  assert.equal((await playerState(session)).question.answer, undefined);
  await action(session.id, 'next');
  assert.equal((await playerState(session)).phase, 'question');
});

test('bug 9 and acceptance 8: player receives only personalized socket state, no answers or secret scores', async () => {
  const quiz = await buildQuiz('Socketprivacy', [[mcQuestion]], { showScoreboard: false });
  const session = await (await call(accountA.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).json();
  const player = await (await call(null, '/api/join', 'POST', { code: session.code, name: 'Privé' })).json();
  await call(null, '/api/join', 'POST', { code: session.code, name: 'Stil' });
  const socket = io(base, { transports: ['websocket'], forceNew: true });
  try {
    await once(socket, 'connect');
    const first = once(socket, 'state');
    socket.emit('join', { code: session.code, token: player.token });
    assert.equal((await first)[0].me.id, player.player_id);
    const messages = [];
    socket.on('state', value => messages.push(value));
    await action(session.id, 'start');
    await action(session.id, 'next');
    await call(null, '/api/answer', 'POST', { token: player.token, payload: { choice: 1 } });
    await delay(150);
    assert.equal(messages.length, 3, 'een bericht per stap');
    for (const message of messages) {
      assert.equal(message.me.id, player.player_id);
      assert.deepEqual(message.scores, []);
      assert.equal(message.question?.answer, undefined);
      assert.ok(message.my_answer?.score == null);
    }
    assert.equal((await call(null, `/api/state/${ownerQuiz.code}?token=${player.token}`)).status, 401);
  } finally { socket.disconnect(); }
});

test('acceptance 12: sixty concurrent players join and answer without loss', async t => {
  const quiz = await buildQuiz('60 deelnemers', [[mcQuestion]]);
  const session = await (await call(accountA.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).json();
  const start = performance.now();
  const players = await Promise.all(Array.from({ length: 60 }, async (_, i) => {
    const response = await call(null, '/api/join', 'POST', { code: session.code, name: 'Team ' + i });
    assert.equal(response.status, 200);
    return response.json();
  }));
  const joinMs = performance.now() - start;
  await action(session.id, 'start'); await action(session.id, 'next');
  const latencies = await Promise.all(players.map(async player => {
    const started = performance.now();
    assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload: { choice: 1 } })).status, 200);
    return performance.now() - started;
  }));
  latencies.sort((a, b) => a - b);
  assert.equal((await playerState(session)).answer_count, 60);
  t.diagnostic(`60 gelijktijdige deelnemers: meedoen totaal ${joinMs.toFixed(1)} ms; antwoorden mediaan ${latencies[30].toFixed(1)} ms, p95 ${latencies[56].toFixed(1)} ms, maximum ${latencies[59].toFixed(1)} ms (lokale HTTP-test)`);
});

test('acceptance 10 and legacy e2e: TEST00 imports and plays all six modes using host-judged Top 10', async () => {
  const { importData } = await import('./import.mjs');
  assert.equal(importData(), true);
  const session = game.getQuizByCode('TEST00');
  assert.ok(session);
  const players = [];
  for (const name of ['Import A', 'Import B', 'Import C']) players.push(await (await call(null, '/api/join', 'POST', { code: 'TEST00', name })).json());
  const act = async (action, body = {}) => {
    const response = await request(`/api/admin/session/${session.id}/${action}`, 'POST', body);
    assert.equal(response.status, 200, action + ': ' + await response.text());
  };
  await act('start');
  const played = new Set();
  for (let guard = 0; guard < 600; guard++) {
    const quiz = game.getQuizById(session.id);
    if (quiz.status === 'finished') break;
    const { round, question } = game.currentContext(quiz);
    if (quiz.phase === 'question' && quiz.question_open) {
      played.add(round.type);
      const a = question.answer;
      if (round.type === 'top10') {
        const g = quiz.settings.top10;
        const rank = (a.items || []).find(item => !g.found.some(f => f.rank === item.rank)).rank;
        const player = players.find(p => p.player_id === g.order[g.turn]);
        assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload: { guess: 'Gok ' + rank } })).status, 200);
        assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload: { guess: 'Tweede gok' } })).status, 400);
        await act('mode/judge', { action: 'approve', rank });
        continue;
      }
      if (round.type === 'meme') {
        for (const player of players) assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload: { top: 'boven' } })).status, 200);
        await act('close');
        await act('next');
        await act('mode/overview');
        await act('mode/award', { answer_ids: [game.getAnswers(question.id)[0].id] });
        await act('next');
        continue;
      }
      if (round.type === 'tekenen') {
        await act('mode/start');
        const answer = async (player, payload) => assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload })).status, 200);
        const drawer = (await (await call(null, '/api/state/TEST00')).json()).sketch.drawer.id;
        const artist = players.find(p => p.player_id === drawer);
        await answer(artist, { image: 'data:image/png;base64,' + Buffer.from('\x89PNG\r\n\x1a\nnep', 'latin1').toString('base64') });
        for (const player of players.filter(p => p !== artist)) await answer(player, { text: 'gok' });
        await act('close');
        for (const row of game.getAnswers(question.id)) await act('mode/judge', { answer_id: row.id, good: true });
        await act('mode/publish');
        await act('next');
        continue;
      }
      let payload;
      if (round.type === 'general') payload = question.payload.kind === 'mc' ? { choice: a.choice } : { text: a.text };
      if (round.type === 'funda') payload = question.payload.options ? { choice: a.choice } : { amount: a.price };
      if (round.type === 'quotes') payload = { sender: a.sender };
      if (round.type === 'moments') payload = { choice: 0 };
      if (round.type === 'hitster') {
        const timeline = round.config.timeline || [];
        const position = timeline.findIndex(card => card.year >= +a.year);
        payload = { position: position < 0 ? timeline.length : position };
      }
      for (const player of players) assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload })).status, 200);
    }
    await act('next');
  }
  assert.equal(game.getQuizById(session.id).status, 'finished');
  assert.ok(played.size >= 6, 'alle standaardmodi gespeeld');
  assert.ok(game.getScores(session.id).every(p => p.score > 0));
  const before = game.getScores(session.id);
  importData();
  assert.deepEqual(game.getScores(session.id), before);
});

async function makerGame(type, questions) {
  const quiz = await (await request('/api/admin/quizzes', 'POST', { title: 'Legacy ' + type, settings: { timerSeconds: 0 } })).json();
  const round = await (await request(`/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type })).json();
  for (const question of questions) await request(`/api/admin/round/${round.id}/questions`, 'POST', question);
  const session = await (await request(`/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).json();
  const players = [];
  for (const name of ['A', 'B', 'C']) players.push(await (await call(null, '/api/join', 'POST', { code: session.code, name })).json());
  const act = (action, body = {}) => request(`/api/admin/session/${session.id}/${action}`, 'POST', body);
  await act('start'); await act('next');
  return { session, players, act };
}

test('legacy e2e_h and e2e_m: starter cards, playable numbering and majority including abstentions', async () => {
  const { session, players, act } = await makerGame('hitster', [
    { payload: { starter: true }, answer: { title: 'Oud', artist: 'X', year: 1980 } },
    { payload: { starter: true }, answer: { title: 'Ouder', artist: 'X', year: 1990 } },
    { payload: {}, answer: { title: 'Nieuw', artist: 'Y', year: 1985 } },
    { payload: { kind: 'slide', title: 'Pauze' }, answer: {} },
    { payload: {}, answer: { title: 'Nieuwer', artist: 'Y', year: 2000 } },
  ]);
  let state = await playerState(session);
  assert.equal(state.question_count, 2);
  assert.equal(state.question_num, 1);
  assert.equal(state.question_idx, 2);
  await call(null, '/api/answer', 'POST', { token: players[0].token, payload: { position: 1 } });
  await call(null, '/api/answer', 'POST', { token: players[1].token, payload: { position: 3 } });
  await act('next'); await act('next');
  assert.equal((await playerState(session)).timeline.length, 2);
  await act('next');
  assert.equal((await playerState(session)).phase, 'slide');
  await act('next');
  state = await playerState(session);
  assert.equal(state.question_num, 2);
  for (const player of players.slice(0, 2)) await call(null, '/api/answer', 'POST', { token: player.token, payload: { position: 2 } });
  await act('next'); await act('next');
  state = await playerState(session);
  assert.deepEqual(state.timeline.map(c => c.year), [1980, 1990, 2000]);
});

test('legacy e2e_j/e2e_t/e2e_t2: pending guesses, turn checks and three host rejections lose together', async () => {
  const { session, players, act } = await makerGame('top10', [{ payload: { title: 'Lijst', count: 3 }, answer: { items: [{ rank: 1, text: 'een' }, { rank: 2, text: 'twee' }, { rank: 3, text: 'drie' }] } }]);
  for (let i = 0; i < 3; i++) {
    const state = await playerState(session);
    const player = players.find(p => p.player_id === state.top10.turn_player_id);
    const other = players.find(p => p.player_id !== player.player_id);
    assert.equal((await call(null, '/api/answer', 'POST', { token: other.token, payload: { guess: 'uit beurt' } })).status, 400);
    assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload: { guess: 'fout' } })).status, 200);
    assert.equal((await call(null, '/api/answer', 'POST', { token: player.token, payload: { guess: 'nogmaals' } })).status, 400);
    assert.equal((await act('mode/judge', { action: 'reject' })).status, 200);
  }
  const state = await playerState(session);
  assert.equal(state.top10.lives, 0);
  assert.equal(state.top10.done, true);
  assert.equal(state.top10.won, false);
  assert.equal(state.question_open, false);
});

test('Spotify: maker configurations are isolated; ordinary users cannot control playback', async () => {
  assert.equal((await call(accountB.cookie, '/api/admin/spotify/config', 'POST', { client_id: 'test-client' })).status, 200);
  assert.equal((await (await call(accountB.cookie, '/api/admin/spotify')).json()).configured, true);
  assert.equal((await (await request('/api/admin/spotify')).json()).configured, false);
  assert.equal((await call(accountA.cookie, '/api/admin/spotify/pause', 'POST', {})).status, 403);
});

test('runtime: health, production web client and install manifest remain separate API endpoints', async () => {
  assert.deepEqual(await (await fetch(base + '/api/health')).json(), { status: 'ok' });
  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /api\/manifest\.webmanifest/);
  assert.equal((await fetch(base + '/api/onbekend')).status, 404);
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
