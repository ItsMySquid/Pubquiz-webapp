import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-testronde-'));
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

const host = await register('testronde@example.test');
db.prepare("UPDATE users SET role='maker' WHERE email='testronde@example.test'").run();
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// Een quiz met de opgegeven rondes, drie deelnemers en een lopende spelsessie in de lobby.
async function game(rounds, { names = ['An', 'Bo', 'Cas'], settings } = {}) {
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title: 'Testronde', settings })).data;
  for (const { type, config, questions } of rounds) {
    const round = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type })).data;
    if (config) await call(host.cookie, `/api/admin/round/${round.id}`, 'PUT', { config });
    for (const question of questions) await call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', question);
  }
  const session = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).data;
  const players = [];
  for (const name of names) players.push((await call(null, '/api/join', 'POST', { code: session.code, name })).data);
  return {
    session, players,
    act: (action, body = {}) => call(host.cookie, `/api/admin/session/${session.id}/${action}`, 'POST', body),
    view: async i => (await call(null, `/api/state/${session.code}` + (i === undefined ? '' : '?token=' + players[i].token))).data,
    answer: (i, payload) => call(null, '/api/answer', 'POST', { token: players[i].token, payload }),
    hostView: async () => (await call(host.cookie, `/api/admin/session/${session.id}`)).data,
    open: async () => { await call(host.cookie, `/api/admin/session/${session.id}/start`, 'POST', {}); await call(host.cookie, `/api/admin/session/${session.id}/next`, 'POST', {}); },
  };
}
const mc = (extra = {}) => ({ payload: { kind: 'mc', text: 'Welke?', options: ['Een', 'Twee'], points: 10, ...extra }, answer: { choice: 1 } });
const plate = { payload: { text: 'Wat is dit?', image: '/uploads/vaag.jpg' }, answer: { text: 'Een fiets', image: '/uploads/scherp.jpg' } };

test('iedereen geantwoord: direct onthuld, met ronde-uitslag, straf en goed/fout per speler', async () => {
  const g = await game([{ type: 'general', config: { penalty: { wrong: '2 slokken' } }, questions: [mc()] }, { type: 'general', questions: [mc()] }]);
  const lobby = await g.view(0);
  assert.equal(lobby.quiz_rules.rounds.length, 2);
  assert.equal(lobby.quiz_rules.rounds[0].penalty.wrong, '2 slokken');
  await g.open();
  await g.answer(0, { choice: 1 });
  await g.answer(1, { choice: 0 });
  assert.equal((await g.view()).phase, 'question', 'er mist nog een antwoord');
  await g.answer(2, { choice: 1 });
  assert.equal((await g.view()).phase, 'reveal');
  assert.deepEqual((await g.view(0)).verdict, { good: true, mine: 'B. Twee', right: 'B. Twee', penalty: '', points: 10 });
  assert.deepEqual((await g.view(1)).verdict, { good: false, mine: 'A. Een', right: 'B. Twee', penalty: '2 slokken', points: 0 });
  await g.act('next');
  const end = await g.view(1);
  assert.equal(end.phase, 'round_end');
  assert.deepEqual(end.round_result.me, { points: 0, rank: 3, total: 0 });
  assert.equal(end.round_result.next, 'ronde');
  assert.deepEqual((await g.view()).round_result.rows.map(row => [row.name, row.points]), [['An', 10], ['Cas', 10], ['Bo', 0]]);
});

test('tussenstand: telefoon en groot scherm krijgen dezelfde volledige stand', async () => {
  const g = await game([{ type: 'general', questions: [mc()] }]);
  await g.open();
  await g.answer(0, { choice: 1 });
  await g.act('reveal');
  await g.act('scoreboard');
  assert.deepEqual((await g.view(2)).scores, (await g.view()).scores);
  assert.equal((await g.view(2)).scores.length, 3);
});

test('raad de plaat: iedereen binnen sluit alleen de inzendingen, namen blijven weg', async () => {
  const g = await game([{ type: 'plaat', questions: [plate] }]);
  await g.open();
  for (let i = 0; i < 3; i++) await g.answer(i, { text: 'gok ' + i });
  let state = await g.view();
  assert.equal(state.phase, 'question', 'de host keurt eerst');
  assert.equal(state.question_open, false);
  await g.act('reveal');
  state = await g.view();
  assert.deepEqual(state.plaat.answers, [0, 1, 2].map(i => ({ text: 'gok ' + i, good: null })));
  assert.equal(state.results, undefined);
});

test('taxatie: geen namen bij de taxaties', async () => {
  const g = await game([{ type: 'funda', questions: [{ payload: { title: 'Huis', free: true }, answer: { price: 300000 } }] }]);
  await g.open();
  for (let i = 0; i < 3; i++) await g.answer(i, { amount: 250000 + i * 10000 });
  const state = await g.view();
  assert.equal(state.phase, 'reveal');
  const shown = JSON.stringify([state.results, state.question, state.no_answer]);
  for (const name of ['An', 'Bo', 'Cas']) assert.ok(!shown.includes(`"${name}"`), name + ' staat bij de taxaties');
});

test('tekenronde: de tekenaar telt niet mee; meme: iedereen binnen start de presentatie', async () => {
  const g = await game([{ type: 'tekenen', questions: [{ payload: { text: 'Een kat' } }] }]);
  await g.open();
  await g.act('mode/start');
  // Wie tekent is geloot: die tekent, de andere twee raden.
  const drawer = (await g.view()).sketch.drawer.id;
  const artist = g.players.findIndex(p => p.player_id === drawer);
  const [one, two] = [0, 1, 2].filter(i => i !== artist);
  await g.answer(artist, { image: png });
  await g.answer(one, { text: 'kat' });
  assert.equal((await g.view()).question_open, true);
  await g.answer(two, { text: 'hond' });
  const state = await g.view();
  assert.equal(state.question_open, false);
  assert.equal(state.phase, 'question');

  const m = await game([{ type: 'meme', questions: [{ payload: { image: '/uploads/meme.jpg' } }] }]);
  await m.open();
  for (let i = 0; i < 3; i++) await m.answer(i, { top: 'boven ' + i });
  const show = await m.view();
  assert.equal(show.meme.stage, 'present');
  assert.equal(show.phase, 'question');
});

test('verwijdert de host de laatste die nog moest antwoorden, dan gaat het spel door', async () => {
  const g = await game([{ type: 'general', questions: [mc()] }]);
  await g.open();
  await g.answer(0, { choice: 1 });
  await g.answer(1, { choice: 1 });
  await call(host.cookie, `/api/admin/session/${g.session.id}/player/${g.players[2].player_id}`, 'DELETE');
  assert.equal((await g.view()).phase, 'reveal');
});

test('top 10: te laat kost een keer een leven, en een oud antwoord valt niet in de volgende beurt', async () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ text: 'Plek ' + (i + 1), rank: i + 1 }));
  const g = await game([{ type: 'top10', questions: [{ payload: { title: 'Lijst' }, answer: { items } }] }], { names: ['An'] });
  await g.open();
  let state = await g.view();
  const first = state.top10.turn_no;
  assert.ok(Math.abs(state.question_deadline - state.question_ts - 15000) < 50);
  db.prepare('UPDATE quizzes SET question_deadline=? WHERE code=?').run(Date.now() - 1000, g.session.code);
  await new Promise(resolve => setTimeout(resolve, 500));
  state = await g.view();
  assert.equal(state.top10.lives, 2);
  assert.equal(state.top10.turn_no, first + 1);
  assert.ok(state.question_deadline > Date.now() + 14000);
  assert.equal((await g.answer(0, { guess: 'Plek 1', turn: first })).status, 400, 'hoorde bij de vorige beurt');
  assert.equal((await g.answer(0, { guess: 'iets als plek 1', turn: first + 1 })).status, 200);
  assert.equal((await g.view()).question_deadline, 0, 'de klok staat stil terwijl de host kijkt');
  await g.act('mode/judge', { action: 'approve', rank: 1 });
  assert.ok((await g.view()).question_deadline > Date.now() + 14000);
});

test('hitster: beslist de kaart de ronde, dan volgt direct het slotscherm', async () => {
  const song = (title, year, starter = false) => ({ payload: { starter }, answer: { title, artist: 'A', year } });
  const g = await game([{ type: 'hitster', config: { target: 2 }, questions: [song('Start', 1980, true), song('Een', 1990), song('Twee', 2000)] }]);
  await g.open();
  for (let i = 0; i < 3; i++) await g.answer(i, { position: 1 });
  const state = await g.view();
  assert.equal(state.phase, 'round_end');
  assert.equal(state.hitster_won, true);
  assert.equal(state.timeline.length, 2);
  assert.equal(state.round_result.rows[0].points, 1);
});

test('een ronde met spelregels (een lijst) is gewoon op te slaan', async () => {
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title: 'Regels' })).data;
  const config = { rules: ['Een antwoord per vraag.', 'Niet googelen.'], timerSeconds: 30 };
  const round = await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'general', config });
  assert.equal(round.status, 200, JSON.stringify(round.data));
  const saved = await call(host.cookie, `/api/admin/round/${round.data.id}`, 'PUT', { title: 'Nieuwe titel', config });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  // De algemene regels van de quiz blijven een stuk tekst.
  assert.equal((await call(host.cookie, `/api/admin/quiz/${quiz.id}`, 'PUT', { settings: { rules: 'Een\nTwee' } })).status, 200);
  assert.equal((await call(host.cookie, `/api/admin/quiz/${quiz.id}`, 'PUT', { settings: { rules: ['geen tekst'] } })).status, 400);
});

test('onzin wordt geweigerd en zet je antwoord niet vast', async () => {
  const cases = [
    ['general', { payload: { kind: 'mc', text: 'Welke?', options: ['a', 'b'] }, answer: { choice: 1 } }, [{ choice: 'nee' }, { choice: 7 }, {}, { choice: -1 }], { choice: 0 }],
    ['general', { payload: { kind: 'open', text: 'Wat?' }, answer: { text: 'x' } }, [{}, { text: '  ' }, { text: 5 }], { text: 'iets' }],
    ['funda', { payload: { title: 'Huis', options: ['100', '200', '300', '400'] }, answer: { choice: 1 } }, [{ choice: 'nee' }, { choice: 4 }, {}], { choice: 2 }],
    ['funda', { payload: { title: 'Huis', free: true }, answer: { price: 100000 } }, [{}, { amount: 'veel' }, { amount: -5 }], { amount: 250000 }],
    ['quotes', { payload: { quote: 'Q', options: ['An', 'Bo'] }, answer: { sender: 'An' } }, [{}, { sender: '' }, { sender: 7 }], { sender: 'Bo' }],
  ];
  for (const [type, question, junk, good] of cases) {
    const g = await game([{ type, questions: [question] }]);
    await g.open();
    for (const body of junk) assert.equal((await g.answer(0, body)).status, 400, type + ' ' + JSON.stringify(body));
    assert.equal((await g.view()).answer_count, 0, type);
    assert.equal((await g.answer(0, good)).status, 200, type);
  }
});

test('top 10: een exacte gok of alias wordt vanzelf goedgekeurd, twijfel gaat naar de host', async () => {
  const items = [{ rank: 1, text: 'Franse frietjes', aliases: ['friet'] }, { rank: 2, text: 'Big Mac' }, { rank: 3, text: 'McFlurry' }];
  const g = await game([{ type: 'top10', questions: [{ payload: { title: 'Lijst' }, answer: { items } }] }], { names: ['An'] });
  await g.open();
  assert.equal((await g.answer(0, { guess: 'Friet!' })).status, 200);
  let state = await g.view();
  assert.equal(state.top10.pending, null);
  assert.deepEqual(state.top10.found.map(f => f.rank), [1]);
  assert.match((await g.answer(0, { guess: 'franse frietjes' })).data.error, /al op het bord/);
  assert.equal((await g.answer(0, { guess: 'bigmak' })).status, 200);
  assert.equal((await g.view()).top10.pending.guess, 'bigmak');
});

test('raad de plaat: exacte antwoorden staan alvast goed, zonder dat de telefoon het merkt, en de rest kan in een keer', async () => {
  const g = await game([{ type: 'plaat', questions: [plate] }]);
  await g.open();
  await g.answer(0, { text: 'een fiets!' });
  await g.answer(1, { text: 'auto' });
  assert.equal((await g.view(0)).me.score, 0);
  await g.answer(2, { text: 'boot' });
  await g.act('close');
  let answers = (await g.hostView()).answers;
  assert.deepEqual(answers.map(a => a.score), [10, null, null]);
  await g.act('mode/judge', { answer_ids: answers.slice(1).map(a => a.id), good: false });
  assert.deepEqual((await g.hostView()).answers.map(a => a.score), [10, 0, 0]);
});
