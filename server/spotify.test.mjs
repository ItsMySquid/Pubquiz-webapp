import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';

const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-spotify-'));
process.env.DATA_DIR = dir;
process.env.NODE_ENV = 'test';
const { default: db } = await import('./db.js');
const child = spawn(process.execPath, ['--experimental-sqlite', '--import', './fake-spotify.mjs', 'index.js'], {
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

// Spotify wordt nagebootst door fake-spotify.mjs in het serverproces.
const base127 = base.replace('localhost', '127.0.0.1');
const spotifyCalls = () => readFileSync(path.join(dir, 'spotify-calls.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));

test('spotify: de host speelt af met het eigen account, ziet fouten en kan nummers zoeken', async () => {
  const host = await register('dj@example.test');
  db.prepare("UPDATE users SET role='maker' WHERE email='dj@example.test'").run();
  await call(host.cookie, '/api/admin/spotify/config', 'POST', { client_id: 'mijn-client' });

  const auth = await fetch(base127 + '/api/spotify/auth?return=' + encodeURIComponent('/host/7'), { headers: { Cookie: host.cookie }, redirect: 'manual' });
  const target = new URL(auth.headers.get('location'));
  assert.match(target.searchParams.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+\/api\/spotify\/callback$/);
  const back = await fetch(`${base127}/api/spotify/callback?code=c&state=${target.searchParams.get('state')}`, { headers: { Cookie: host.cookie }, redirect: 'manual' });
  assert.equal(back.headers.get('location'), '/host/7', 'terug naar waar je vandaan kwam');

  const status = await (await fetch(base127 + '/api/admin/spotify', { headers: { Cookie: host.cookie } })).json();
  assert.equal(status.connected, true);
  assert.equal(status.login_url, null, 'op 127.0.0.1 kan inloggen direct');
  assert.match((await call(host.cookie, '/api/admin/spotify')).data.login_url, /^http:\/\/127\.0\.0\.1:\d+$/, 'Spotify weigert localhost');

  const found = (await call(host.cookie, '/api/admin/spotify/search?q=dreams')).data;
  assert.deepEqual(found, [{ url: 'https://open.spotify.com/track/abc123', title: 'Dreams', artist: 'Fleetwood Mac', year: 1977, album: 'Rumours', image: 'https://i.scdn.co/image/x' }]);

  // Quiz zonder eigenaar, zoals de gedeelde quiz van Dirk.
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title: 'Muziek' })).data;
  const round = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'hitster' })).data;
  await call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', { payload: {}, answer: { title: 'Dreams', artist: 'Fleetwood Mac', year: 1977, spotifyUrl: found[0].url } });
  db.prepare('UPDATE quiz_designs SET owner_id=NULL WHERE id=?').run(quiz.id);
  const session = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).data;
  const played = () => spotifyCalls().filter(c => c.address.includes('/play?'));
  await call(host.cookie, `/api/admin/session/${session.id}/start`, 'POST', {});
  await call(host.cookie, `/api/admin/session/${session.id}/next`, 'POST', {});
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(played().length, 1);
  assert.equal(played()[0].auth, 'Bearer token-host');

  writeFileSync(path.join(dir, 'spotify-play-fails'), '');
  const replay = await call(host.cookie, `/api/admin/session/${session.id}/play`, 'POST', {});
  assert.equal(replay.status, 502);
  assert.match(replay.data.error, /Geen actief apparaat/);
  assert.match((await call(host.cookie, '/api/admin/spotify')).data.error, /Geen actief apparaat/);
});

test('spotify: na een goed geraden plaat speelt het nummer zachter door, anders stopt het', async () => {
  const host = (await call(null, '/api/login', 'POST', { email: 'dj@example.test', password: 'Een-veilig-wachtwoord' }));
  writeFileSync(path.join(dir, 'spotify-play-ok'), '');
  const quiz = (await call(host.cookie, '/api/admin/quizzes', 'POST', { title: 'Zacht' })).data;
  const round = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/rounds`, 'POST', { type: 'hitster' })).data;
  for (const [i, year] of [1970, 1980, 1990].entries()) await call(host.cookie, `/api/admin/round/${round.id}/questions`, 'POST', { payload: { starter: i === 0 }, answer: { title: 'N' + i, artist: 'A', year, spotifyUrl: 'https://open.spotify.com/track/n' + i } });
  const session = (await call(host.cookie, `/api/admin/quiz/${quiz.id}/sessions`, 'POST', {})).data;
  const player = (await call(null, '/api/join', 'POST', { code: session.code, name: 'An' })).data;
  const act = action => call(host.cookie, `/api/admin/session/${session.id}/${action}`, 'POST', {});
  const before = spotifyCalls().length;
  const since = () => spotifyCalls().slice(before).map(c => c.address.match(/\/(play|pause|volume)\?(?:volume_percent=(\d+))?/)).filter(Boolean).map(m => m[2] ? m[1] + ' ' + m[2] : m[1]);
  const settle = () => new Promise(resolve => setTimeout(resolve, 150));
  await act('start');
  await act('next');
  await call(null, '/api/answer', 'POST', { token: player.token, payload: { position: 1 } });
  await act('next'); // antwoorden sluiten: de muziek loopt door
  await settle();
  assert.deepEqual(since(), ['play']);
  await act('next'); // onthullen: goed geraden
  await settle();
  assert.deepEqual(since(), ['play', 'volume 28']);
  await act('next'); // volgend nummer: eerst weer op volle sterkte
  await settle();
  assert.deepEqual(since(), ['play', 'volume 28', 'volume 80', 'play']);
  await call(null, '/api/answer', 'POST', { token: player.token, payload: { position: 0 } });
  await act('reveal');
  await settle();
  assert.deepEqual(since(), ['play', 'volume 28', 'volume 80', 'play', 'pause']);
});
