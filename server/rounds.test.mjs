import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-rounds-'));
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
  child.stdout.on('data', chunk => { if (String(chunk).includes('DEBUG')) process.stderr.write(String(chunk));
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

async function call(cookie, url, method = 'GET', body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

async function start(type, payload, answer, email, extra = []) {
  const host = await call(null, '/api/register', 'POST', { email, password: 'een-lang-wachtwoord', name: 'Host' });
  assert.equal(host.status < 300, true, JSON.stringify(host.data));
  db.prepare("UPDATE users SET role='maker' WHERE email=?").run(email);
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title: type })).data;
  const round = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type })).data;
  await call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', { payload, answer });
  for (const more of extra) await call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', { payload: more });
  const session = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).data;
  const act = (action, body = {}) => call(host.cookie, `/api/admin/session/${session.id}/${action}`, 'POST', body);
  const code = (await call(host.cookie, `/api/admin/session/${session.id}`)).data?.state?.code ?? session.code;
  const joined = await call(null, '/api/join', 'POST', { code, name: 'Team' });
  assert.equal(joined.status, 200, JSON.stringify(joined.data));
  const player = joined.data;
  await act('start'); await act('next');
  const send = async body => { const r = await call(null, '/api/answer', 'POST', { token: player.token, payload: body }); if (r.status >= 500) console.log(JSON.stringify(r.data)); return r; };
  const state = async () => (await call(null, `/api/state/${code}?token=${player.token}`)).data;
  const join = async name => (await call(null, '/api/join', 'POST', { code, name })).data;
  const vote = (who, body) => call(null, '/api/answer', 'POST', { token: who.token, payload: body });
  const hostView = async () => (await call(host.cookie, `/api/admin/session/${session.id}`)).data;
  const stateOf = async who => (await call(null, who ? `/api/state/${code}?token=${who.token}` : `/api/state/${code}`)).data;
  return { act, send, state, stateOf, join, vote, hostView };
}

test('een vastgezet antwoord kun je niet meer wijzigen', async () => {
  const game = await start('general', { kind: 'mc', text: 'Welke?', options: ['a', 'b'] }, { choice: 1 }, 'vast@example.test');
  assert.equal((await game.send({ choice: 0 })).status, 200);
  assert.equal((await game.send({ choice: 1 })).status, 400);
  assert.equal((await game.state()).my_answer.payload.choice, 0);
});

test('funda: zelf taxeren houdt de prijs verborgen en rekent het verschil af', async () => {
  const game = await start('funda', { title: 'Huis', free: true, rooms: '4' }, { price: 350000 }, 'huis@example.test');
  await game.join('Stil'); // houdt de vraag open: niet iedereen heeft geantwoord
  assert.equal((await game.send({ amount: 340000 })).status, 200);
  assert.equal((await game.state()).question.answer, undefined);
  await game.act('next'); await game.act('reveal');
  const after = await game.state();
  assert.equal(after.question.answer.price, 350000);
  assert.equal(after.question.answer.ranking[0].diff, 10000);
  assert.ok(after.my_answer.score > 0);
});

test('top 10: dezelfde eigen gok mag niet twee keer', async () => {
  const game = await start('top10', { title: 'Lijst', count: 2 }, { items: [{ rank: 1, text: 'Een' }, { rank: 2, text: 'Twee' }] }, 'lijst@example.test');
  assert.equal((await game.send({ guess: 'Drie' })).status, 200);
  await game.act('mode/judge').catch(() => {});
  const quiz = db.prepare('SELECT id, settings FROM quizzes ORDER BY id DESC').get();
  const settings = JSON.parse(quiz.settings);
  const question = db.prepare('SELECT q.id FROM questions q JOIN rounds r ON r.id=q.round_id WHERE r.quiz_id=?').get(quiz.id);
  const player = db.prepare('SELECT id FROM players WHERE quiz_id=?').get(quiz.id);
  settings.top10.pending = null;
  db.prepare('UPDATE quizzes SET settings=? WHERE id=?').run(JSON.stringify(settings), quiz.id);
  db.prepare('INSERT INTO answers (quiz_id,question_id,player_id,payload,score) VALUES (?,?,?,?,0)').run(quiz.id, question.id, player.id, JSON.stringify({ guesses: ['Drie'] }));
  const again = await game.send({ guess: ' drie ' });
  assert.equal(again.status, 400);
  assert.match(again.data.error, /al geprobeerd/);
});

test('de eigen puntenstand op de telefoon verraadt niets voor de onthulling', async () => {
  const game = await start('general', { kind: 'mc', text: 'Welke?', options: ['a', 'b'] }, { choice: 1 }, 'stand@example.test');
  await game.join('Stil'); // houdt de vraag open: niet iedereen heeft geantwoord
  await game.send({ choice: 1 });
  await game.act('next');
  assert.equal((await game.state()).me.score, 0);
  await game.act('reveal');
  assert.equal((await game.state()).me.score, 10);
});

test('is de tijd om, dan sluit de vraag en komt de uitslag vanzelf', async () => {
  const game = await start('general', { kind: 'mc', text: 'Snel?', options: ['a', 'b'], timerSeconds: 1 }, { choice: 1 }, 'tijd@example.test');
  await game.send({ choice: 1 });
  await new Promise(resolve => setTimeout(resolve, 2000));
  const after = await game.state();
  assert.equal(after.phase, 'reveal');
  assert.equal(after.question_open, false);
  assert.equal(after.question.answer.choice, 1);
  assert.equal(after.my_answer.score, 10);
});

const moments = { category: 'Beste verjaardag', nominees: [{ title: 'Taart op de grond' }, { title: 'Karaoke om vier uur' }, { title: 'De verkeerde trein' }] };

test('momenten: stemmen is anoniem, ligt vast en de verdeling blijft tot de uitslag verborgen', async () => {
  const game = await start('moments', moments, {}, 'stem@example.test');
  await game.join('Stil'); // houdt de vraag open: niet iedereen heeft geantwoord
  assert.equal((await game.send({ choice: 7 })).status, 400);
  assert.equal((await game.send({ choice: 1 })).status, 200);
  assert.equal((await game.send({ choice: 2 })).status, 400);
  const during = await game.state();
  assert.equal(during.answer_count, 1);
  assert.equal(during.question.answer, undefined);
  assert.equal(during.penalty, null);
  const host = await game.hostView();
  assert.equal(host.answers.length, 1);
  assert.equal(host.answers[0].payload, undefined);
  assert.equal(host.answers[0].player_name, undefined);
  await game.act('reveal');
  const after = await game.state();
  assert.equal(after.results, undefined);
  assert.deepEqual(after.question.answer.winners, [1]);
  assert.equal(after.my_answer.score, 0);
});

test('momenten: bij gelijkspel delen de hoogste momenten de winst', async () => {
  const game = await start('moments', moments, {}, 'gelijk@example.test');
  const second = await game.join('Tweede');
  await game.send({ choice: 2 });
  await game.vote(second, { choice: 0 });
  await game.act('reveal');
  assert.deepEqual((await game.state()).question.answer.winners, [0, 2]);
});

test('momenten: zonder stemmen is er geen winnaar', async () => {
  const game = await start('moments', moments, {}, 'leeg@example.test');
  await game.act('reveal');
  const { answer } = (await game.state()).question;
  assert.deepEqual(answer.winners, []);
  assert.equal(answer.winner, null);
});

const plaat = [{ image: '/uploads/vaag.jpg', points: 15 }, { image: '/uploads/scherp.jpg', text: 'Een tractor' }];

test('raad de plaat: het origineel blijft verborgen en de uitslag komt pas na publiceren', async () => {
  const game = await start('plaat', ...plaat, 'plaat@example.test');
  const second = await game.join('Tweede');
  await game.join('Stil'); // houdt de vraag open: niet iedereen heeft geantwoord
  assert.equal((await game.send({ text: '  ' })).status, 400);
  assert.equal((await game.send({ text: 'Trekker' })).status, 200);
  assert.equal((await game.send({ text: 'Fiets' })).status, 400);
  await game.vote(second, { text: 'Hijskraan' });
  const open = await game.state();
  assert.equal(open.answer_count, 2);
  assert.doesNotMatch(JSON.stringify(open), /scherp|tractor/i);
  const [mine, other] = (await game.hostView()).answers;
  assert.equal((await game.act('mode/judge', { answer_id: mine.id, good: true })).status, 400);
  await game.act('close');
  assert.equal((await game.act('mode/judge', { answer_id: mine.id, good: true })).status, 200);
  assert.equal((await game.act('mode/publish')).status, 400);
  await game.act('next');
  let now = await game.state();
  assert.equal(now.phase, 'reveal');
  assert.equal(now.question.answer.image, '/uploads/scherp.jpg');
  assert.equal(now.plaat.published, false);
  assert.equal(now.results, undefined);
  assert.equal(now.my_answer.score, null);
  assert.equal(now.me.score, 0);
  assert.equal((await game.act('mode/publish')).status, 400);
  await game.act('mode/judge', { answer_id: other.id, good: false });
  await game.act('next');
  now = await game.state();
  assert.equal(now.phase, 'reveal');
  assert.equal(now.plaat.published, true);
  assert.equal(now.my_answer.score, 15);
  assert.equal(now.me.score, 15);
  assert.equal(now.results.length, 2);
  await game.act('mode/judge', { answer_id: mine.id, good: false });
  assert.equal((await game.state()).me.score, 0);
});

test('raad de plaat: is de tijd om, dan sluiten de inzendingen maar beoordeelt de host eerst', async () => {
  const game = await start('plaat', { ...plaat[0], timerSeconds: 1 }, plaat[1], 'plaattijd@example.test');
  await new Promise(resolve => setTimeout(resolve, 2000));
  const now = await game.state();
  assert.equal(now.phase, 'question');
  assert.equal(now.question_open, false);
});

test('raad de plaat: de stand tonen verklapt geen punten die nog niet gepubliceerd zijn', async () => {
  const game = await start('plaat', ...plaat, 'plaatstand@example.test');
  await game.send({ text: 'Trekker' });
  await game.act('close');
  const [mine] = (await game.hostView()).answers;
  await game.act('mode/judge', { answer_id: mine.id, good: true });
  await game.act('scoreboard');
  assert.deepEqual((await game.state()).scores.map(s => s.score), [0]);
  await game.act('next');
  await game.act('next');
  await game.act('next');
  await game.act('scoreboard');
  assert.deepEqual((await game.state()).scores.map(s => s.score), [15]);
});

const spot = [{ media: { type: 'photo', url: '/uploads/plek.jpg' }, area: 'nl', points: 100, fullKm: 1, zeroKm: 101 }, { lat: 52, lng: 5, name: 'Utrecht-Zuid' }];

test('waar zijn we: de plek blijft geheim, de server rekent en even ver is even veel', async () => {
  const game = await start('locatie', ...spot, 'locatie@example.test');
  const second = await game.join('Tweede'), third = await game.join('Derde');
  await game.join('Zonder pin');
  assert.equal((await game.send({ lat: 95, lng: 5 })).status, 400);
  assert.equal((await game.send({ lat: '52', lng: 5 })).status, 400);
  assert.equal((await game.send({ lat: 52.5, lng: 5 })).status, 200);
  assert.equal((await game.send({ lat: 52, lng: 5 })).status, 400);
  await game.vote(second, { lat: 51.5, lng: 5 });
  await game.vote(third, { lat: 52, lng: 5.001 });
  const open = await game.state();
  assert.equal(open.answer_count, 3);
  assert.equal(open.locatie, undefined);
  assert.doesNotMatch(JSON.stringify(open), /Utrecht-Zuid|"answer":\{|"km"/);
  assert.deepEqual(open.my_answer.payload, { lat: 52.5, lng: 5 });
  await game.act('close');
  await game.act('reveal');
  const now = await game.state();
  assert.equal(now.question.answer.lat, 52);
  assert.deepEqual(now.locatie.guesses.map(g => [g.km, g.points]), [[0.1, 100], [55.6, 45], [55.6, 45]]);
  assert.equal(now.me.score, 45);
});

const sketch = [{ text: 'Een geheime tractor', points: 10 }, {}];
const picture = 'data:image/png;base64,' + Buffer.from('\x89PNG\r\n\x1a\nnep', 'latin1').toString('base64');
async function sketchGame(email, payload = sketch[0]) {
  const game = await start('tekenen', payload, {}, email);
  const second = await game.join('Tweede'), third = await game.join('Derde');
  const first = (await game.hostView()).players[0];
  // De loting opnieuw doen tot de gewenste deelnemer aan de beurt is.
  const pick = async id => {
    for (let i = 0; i < 40 && (await game.state()).sketch.drawer?.id !== id; i++) await game.act('mode/other');
    assert.equal((await game.state()).sketch.drawer.id, id);
  };
  return { ...game, first, second, third, pick };
}

test('tekenen: alleen de tekenaar en host kennen de opdracht, één goed antwoord is genoeg', async () => {
  const game = await sketchGame('tekenen@example.test');
  assert.equal((await game.send({ image: picture })).status, 400);
  assert.equal((await game.hostView()).extra.prompts[0], 'Een geheime tractor');
  await game.pick(game.first.id);
  assert.equal((await game.act('mode/start')).status, 200);
  assert.doesNotMatch(JSON.stringify(await game.stateOf(game.second)), /tractor/i);
  assert.doesNotMatch(JSON.stringify(await game.stateOf()), /tractor/i);
  assert.equal((await game.state()).sketch.assignment, 'Een geheime tractor');
  assert.equal((await game.vote(game.second, { image: picture })).status, 400);
  assert.equal((await game.send({ image: 'data:text/html;base64,AAAA' })).status, 400);
  assert.equal((await game.send({ image: picture })).status, 200);
  const guessing = await game.stateOf(game.second);
  assert.equal(guessing.sketch.stage, 'guess');
  assert.match(guessing.sketch.image, /^\/uploads\/[0-9a-f]+\.png$/);
  assert.doesNotMatch(JSON.stringify(guessing), /tractor/i);
  assert.equal((await game.send({ text: 'tractor' })).status, 400);
  assert.equal((await game.vote(game.second, { text: 'trekker' })).status, 200);
  assert.equal((await game.vote(game.second, { text: 'auto' })).status, 400);
  await game.vote(game.third, { text: 'fiets' });
  assert.equal((await game.act('mode/publish')).status, 400);
  await game.act('close');
  assert.equal((await game.act('mode/publish')).status, 400);
  assert.equal((await game.act('reveal')).status, 400);
  const [a, b] = (await game.hostView()).answers;
  await game.act('mode/judge', { answer_id: a.id, good: true });
  assert.equal((await game.act('next')).status, 400);
  await game.act('mode/judge', { answer_id: b.id, good: false });
  assert.equal((await game.stateOf(game.second)).me.score, 0);
  assert.equal((await game.act('next')).status, 200);
  const done = await game.stateOf(game.third);
  assert.equal(done.phase, 'reveal');
  assert.equal(done.sketch.assignment, 'Een geheime tractor');
  assert.deepEqual(done.sketch.winners, ['Tweede']);
  assert.equal((await game.stateOf(game.second)).me.score, 10);
});

test('tekenen: na de tekentijd komt de tekening alsnog binnen, en overslaan kan altijd', async () => {
  const game = await sketchGame('tekentijd@example.test', { ...sketch[0], drawSeconds: 1 });
  await game.pick(game.first.id);
  await game.act('mode/start', { text: 'Een boot' });
  await new Promise(resolve => setTimeout(resolve, 2000));
  assert.equal((await game.state()).question_open, false);
  assert.equal((await game.send({ image: picture })).status, 200);
  const now = await game.state();
  assert.equal(now.sketch.stage, 'guess');
  assert.equal(now.question_open, true);
  assert.equal((await game.act('mode/skip')).status, 200);
  const skipped = await game.state();
  assert.equal(skipped.phase, 'reveal');
  assert.equal(skipped.sketch.skipped, true);
});

test('meme: verborgen tot de presentatie, punten pas bij toekennen en nooit dubbel', async () => {
  const game = await start('meme', { image: '/media/a.jpg', points: 10 }, {}, 'meme@example.test');
  const second = await game.join('Tweede'), third = await game.join('Zonder meme');
  assert.equal((await game.send({ top: '  ', bottom: '' })).status, 400);
  assert.equal((await game.send({ top: 'x'.repeat(71) })).status, 400);
  assert.equal((await game.send({ bottom: 'Alleen onder' })).status, 200);
  assert.equal((await game.send({ top: 'Nog een' })).status, 400);
  await game.vote(second, { top: 'Geheime tekst' });
  assert.doesNotMatch(JSON.stringify(await game.stateOf(third)), /Geheime|Alleen onder/);
  assert.equal((await game.act('mode/show', { idx: 0 })).status, 400);
  await game.act('close');
  assert.equal((await game.act('next')).status, 200);
  let now = await game.stateOf(third);
  assert.equal(now.meme.stage, 'present');
  assert.equal(now.meme.entries.length, 2);
  assert.doesNotMatch(JSON.stringify(now.meme), /Tweede|Team/);
  await game.act('mode/show', { idx: 9 });
  assert.equal((await game.state()).meme.idx, 1);
  await game.act('next');
  assert.equal((await game.state()).meme.stage, 'overview');
  assert.equal((await game.act('next')).status, 400);
  assert.equal((await game.state()).me.score, 0);
  const answers = (await game.hostView()).answers;
  const mine = answers.find(a => a.player_name === 'Team'), other = answers.find(a => a.player_name === 'Tweede');
  assert.equal((await game.act('mode/award', { answer_ids: [999999] })).status, 400);
  await game.act('mode/award', { answer_ids: [mine.id] });
  await game.act('mode/award', { answer_ids: [mine.id] });
  now = await game.state();
  assert.equal(now.phase, 'reveal');
  assert.equal(now.me.score, 10);
  assert.deepEqual(now.meme.winners.map(w => [w.name, w.points]), [['Team', 10]]);
  await game.act('mode/award', { answer_ids: [other.id] });
  assert.equal((await game.state()).me.score, 0);
  assert.equal((await game.stateOf(second)).me.score, 10);
  await game.act('mode/award', { answer_ids: [mine.id, other.id] });
  assert.equal((await game.state()).me.score, 10);
  assert.equal((await game.stateOf(second)).me.score, 10);
});

test('tekenen: het systeem loot de tekenaar, iedereen komt aan de beurt en nooit twee keer achter elkaar', async () => {
  const game = await start('tekenen', sketch[0], {}, 'loting@example.test', Array(5).fill(sketch[0]));
  await game.join('Tweede');
  await game.join('Derde');
  const turns = [];
  for (let i = 0; i < 6; i++) {
    const before = await game.hostView();
    const drawer = before.state.sketch.drawer;
    assert.ok(drawer, 'er is al een tekenaar geloot bij vraag ' + (i + 1));
    assert.equal((await game.act('mode/start')).status, 200);
    assert.equal((await game.state()).sketch.drawer.id, drawer.id);
    turns.push(drawer.id);
    await game.act('mode/skip');
    if (i < 5) await game.act('next');
  }
  assert.equal(new Set(turns.slice(0, 3)).size, 3, 'eerste drie beurten: ' + turns);
  assert.equal(new Set(turns.slice(3)).size, 3, 'volgende drie beurten: ' + turns);
  turns.slice(1).forEach((id, i) => assert.notEqual(id, turns[i], 'twee keer achter elkaar: ' + turns));
});

test('tekenen: de opdracht blijft geheim tot de start, en een ander loten kan', async () => {
  const game = await sketchGame('anders@example.test');
  const drawer = async () => (await game.state()).sketch.drawer.id;
  for (const player of [null, game.second, game.third]) assert.doesNotMatch(JSON.stringify(await game.stateOf(player)), /tractor/i);
  assert.doesNotMatch(JSON.stringify(await game.state()), /tractor/i);
  const first = await drawer();
  assert.equal((await game.act('mode/other')).status, 200);
  const next = await drawer();
  assert.notEqual(next, first);
  await game.act('mode/start');
  assert.equal((await game.act('mode/other')).status, 200);
  const state = await game.state();
  assert.equal(state.sketch.stage, 'pick');
  assert.notEqual(state.sketch.drawer.id, next);
});
