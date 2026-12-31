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

async function setup(title, { target, songs, silent }) {
  const host = await register(title + '@example.test');
  db.prepare("UPDATE users SET role='maker' WHERE email=?").run(title + '@example.test');
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title })).data;
  const round = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'hitster' })).data;
  await call(host.cookie, '/api/admin/round/' + round.id, 'PUT', { config: { target } });
  for (let i = 0; i <= songs; i++) await call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', { payload: { starter: i === 0 }, answer: { title: 'Plaat ' + i, artist: 'Artiest', year: 1980 + i } });
  const session = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).data;
  const player = (await call(null, '/api/join', 'POST', { code: session.code, name: 'An' })).data;
  if (silent) await call(null, '/api/join', 'POST', { code: session.code, name: 'Stil' });
  const act = action => call(host.cookie, `/api/admin/session/${session.id}/${action}`, 'POST', {});
  const view = async () => (await call(null, '/api/state/' + session.code)).data;
  const answer = position => call(null, '/api/answer', 'POST', { token: player.token, payload: { position } });
  await act('start');
  await act('next');
  return { act, view, answer };
}

test('hitster: een neergelegde kaart ligt vast', async () => {
  const game = await setup('vast', { target: 3, songs: 3, silent: true });
  assert.equal((await game.answer(9)).status, 400, 'die plek bestaat niet');
  assert.equal((await game.answer(1)).status, 200);
  const again = await game.answer(0);
  assert.equal(again.status, 400);
  assert.match(again.data.error, /niet meer/);
});

test('hitster: doel gehaald, dan is de ronde klaar', async () => {
  const game = await setup('winst', { target: 2, songs: 3 });
  await game.answer(1);
  const state = await game.view();
  assert.equal(state.phase, 'round_end', 'meteen het slotscherm; de overige twee nummers vervallen');
  assert.equal(state.hitster_won, true);
  assert.equal((await game.act('reveal')).status, 400);
});

test('hitster: niet meer haalbaar is meteen zichtbaar en beeindigt de ronde', async () => {
  const game = await setup('verlies', { target: 3, songs: 3 });
  let state = await game.view();
  assert.deepEqual([state.hitster_needed, state.hitster_remaining, state.hitster_lost], [2, 3, false]);
  await game.answer(0);
  await game.act('reveal');
  state = await game.view();
  assert.deepEqual([state.hitster_needed, state.hitster_remaining, state.hitster_lost], [2, 2, false], 'nog net haalbaar');
  await game.act('next');
  await game.answer(0);
  await game.act('reveal');
  state = await game.view();
  assert.deepEqual([state.hitster_needed, state.hitster_remaining, state.hitster_lost], [2, 1, true]);
  assert.equal(state.phase, 'round_end');
});

test('hitster: met shuffle komen de nummers in een andere volgorde, zonder shuffle niet', async () => {
  const host = await register('shuffle@example.test');
  db.prepare("UPDATE users SET role='maker' WHERE email='shuffle@example.test'").run();
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title: 'Shuffle' })).data;
  const round = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'hitster' })).data;
  for (let i = 0; i <= 12; i++) await call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', { payload: { starter: i === 0 }, answer: { title: 'Plaat ' + i, artist: 'A', year: 1980 + i } });
  const order = async () => {
    const session = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).data;
    await call(host.cookie, `/api/admin/session/${session.id}/start`, 'POST', {});
    return db.prepare('SELECT answer FROM questions WHERE round_id IN (SELECT id FROM rounds WHERE quiz_id=?) ORDER BY idx,id').all(session.id).map(q => JSON.parse(q.answer).title);
  };
  const made = Array.from({ length: 13 }, (_, i) => 'Plaat ' + i);
  assert.deepEqual(await order(), made);
  await call(host.cookie, '/api/admin/round/' + round.id, 'PUT', { config: { shuffle: true } });
  const shuffled = await order();
  assert.equal(shuffled[0], 'Plaat 0', 'de startkaart blijft staan');
  assert.deepEqual([...shuffled].sort(), [...made].sort(), 'elk nummer precies een keer');
  assert.notDeepEqual(shuffled, made);
});

test('hitster: wie niet antwoordde krijgt bij de onthulling gewoon de uitslag', async () => {
  const { default: hitster } = await import('./modes/hitster/index.js');
  const round = { config: { timeline: [{ year: 1980 }, { year: 2000 }] } }, question = { id: 1, answer: { year: 1990, title: 'T', artist: 'A' } };
  for (const payload of [undefined, {}, { position: 'nee' }]) assert.equal(hitster.verdict({ round, question, payload }).mine, null);
  assert.equal(hitster.verdict({ round, question, payload: { position: 1 } }).mine, 'Tussen 1980 en 2000');
});
