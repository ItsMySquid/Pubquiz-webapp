import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import multer from 'multer';
import { fileTypeFromFile } from 'file-type';
import { stripMetadata } from './strip-metadata.js';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import db from './db.js';
import * as spotify from './spotify.js';
import { identify, requireUser, requireMaker, registerAuth, sameOrigin, rateLimit } from './auth.js';
import { authorizeAdmin } from './authorization.js';
import { registerDesignApi } from './design-api.js';
import { openQuestion, expired, closeExpired, isSlide } from './timer.js';
import { modes } from './modes/index.js';
import { reviewedCatalog } from './mode-review.js';
import { registerMakerApi } from './maker-api.js';
import { APP_NAME } from './config.js';
import { displayOrigin } from './network.js';
import { getQuizById, getQuizByCode, getRounds, getQuestions, getPlayers, getScores, getAnswers, scoreQuestion, publicState, currentContext, ROUND_TYPES } from './game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const admin = requireUser;

const app = express();
app.set('trust proxy', 'loopback');
app.disable('x-powered-by');
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true } });

app.use(express.json({ limit: '5mb' }));
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); }, sameOrigin, identify);
registerAuth(app);
app.get('/api/modes', (req, res) => res.json(reviewedCatalog(req.user)));
app.get('/api/manifest.webmanifest', (_req, res) => res.type('application/manifest+json').json({ id: '/', name: APP_NAME, short_name: APP_NAME, lang: 'nl', start_url: '/', scope: '/', display: 'standalone', background_color: '#161616', theme_color: '#161616', icons: [192, 512].map(size => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' })) }));
app.get('/api/config', (_req, res) => res.json({ name: APP_NAME, publicUrl: process.env.PUBLIC_URL || '' }));
app.get('/api/health', (_req, res) => { db.prepare('SELECT 1').get(); res.json({ status: 'ok' }); });
app.use('/api/admin', admin, authorizeAdmin);

// uploads
const dataDir = process.env.DATA_DIR || __dirname;
const upDir = path.join(dataDir, 'uploads');
const incomingDir = path.join(dataDir, 'incoming');
fs.mkdirSync(upDir, { recursive: true });
fs.mkdirSync(incomingDir, { recursive: true });
const upload = multer({ storage: multer.diskStorage({
  destination: incomingDir,
  filename: (_req, _f, cb) => cb(null, crypto.randomBytes(24).toString('hex')),
}), limits: { fileSize: 100 * 1024 * 1024, files: 1, fields: 0, parts: 1 } });
app.use('/uploads', (_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); next(); }, express.static(upDir));

const room = q => 'quiz:' + q.id;
function broadcast(quiz) {
  const state = publicState(quiz);
  io.to(room(quiz)).emit('state', state);
  // per-player state
  for (const p of db.prepare('SELECT id FROM players WHERE quiz_id=?').all(quiz.id)) {
    io.to(room(quiz) + ':p' + p.id).emit('state', publicState(quiz, p.id));
  }
}

// ---------- Public API ----------
// ---------- Spotify ----------
const spotifyOrigin = req => new URL(process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`);
const spotifyRedirect = req => new URL('/api/spotify/callback', spotifyOrigin(req)).href;
// Spotify accepteert alleen https of het loopback-adres, dus niet "localhost" of een adres op het thuisnetwerk.
function spotifyLoginUrl(req) {
  const origin = spotifyOrigin(req);
  return origin.protocol === 'https:' || ['127.0.0.1', '[::1]'].includes(origin.hostname) ? null : `http://127.0.0.1:${origin.port || 80}`;
}
app.get('/api/admin/spotify', admin, async (req, res) => {
  const client = spotify.forUser(req.user.id);
  const ds = client.connected() ? await client.devices().catch(() => []) : [];
  const login = spotifyLoginUrl(req);
  res.json({ ...client.status(), devices: ds, login_url: login, redirect_uri: login ? login + '/api/spotify/callback' : spotifyRedirect(req) });
});
app.post('/api/admin/spotify/config', admin, (req, res) => { spotify.forUser(req.user.id).setClientId(String(req.body.client_id || '').trim()); res.json({ ok: true }); });
app.post('/api/admin/spotify/device', admin, (req, res) => { spotify.forUser(req.user.id).setDevice(req.body.device_id, req.body.name); res.json({ ok: true }); });
app.post('/api/admin/spotify/pause', admin, async (req, res) => { await spotify.forUser(req.user.id).pause(); res.json({ ok: true }); });
app.delete('/api/admin/spotify', admin, (req, res) => { spotify.forUser(req.user.id).disconnect(); res.json({ ok: true }); });
app.get('/api/admin/spotify/search', admin, async (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  if (!query) return res.json([]);
  try { res.json(await spotify.forUser(req.user.id).search(query)); }
  catch (e) { res.status(502).json({ error: 'Zoeken bij Spotify mislukt: ' + e.message }); }
});
app.post('/api/admin/session/:id/play', admin, requireMaker, async (req, res) => {
  const { question } = currentContext(getQuizById(req.params.id));
  if (!question?.answer?.title) return res.status(400).json({ error: 'Er is nu geen nummer om af te spelen' });
  try { await spotify.forUser(req.user.id).play(question.answer); res.json({ ok: true }); }
  catch (e) { res.status(502).json({ error: 'Afspelen mislukt: ' + e.message }); }
});
app.get('/api/spotify/auth', admin, requireMaker, (req, res) => {
  const back = /^\/(host|quiz)\/\d+(\?vragen=\d+)?$/.test(String(req.query.return)) ? req.query.return : '/quizzen';
  res.redirect(spotify.forUser(req.user.id).authUrl(spotifyRedirect(req), req.user.id, back));
});
app.get('/api/spotify/callback', admin, requireMaker, async (req, res) => {
  try {
    const back = await spotify.forUser(req.user.id).handleCallback(String(req.query.code), spotifyRedirect(req), String(req.query.state), req.user.id);
    res.redirect(back);
  } catch (e) { res.status(500).send('Spotify koppelen mislukt: ' + e.message); }
});

app.get('/api/host', (req, res) => res.json({ url: displayOrigin(`${req.protocol}://${req.get('host')}`, process.env.PUBLIC_URL, os.networkInterfaces()) }));
app.post('/api/join', rateLimit(240, 60 * 1000), (req, res) => {
  const { code: c, name } = req.body || {};
  const quiz = getQuizByCode(c);
  if (!quiz) return res.status(404).json({ error: 'Quiz niet gevonden' });
  if (quiz.status === 'finished') return res.status(400).json({ error: 'Quiz is afgelopen' });
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) return res.status(400).json({ error: 'Gebruik een naam van 1 tot 80 tekens' });
  const dup = db.prepare('SELECT id FROM players WHERE quiz_id=? AND name=? COLLATE NOCASE').get(quiz.id, name.trim());
  if (dup) return res.status(409).json({ error: 'Deze naam is al in gebruik. Kies een andere naam of verbind opnieuw met je eigen toestel.' });
  const token = crypto.randomBytes(16).toString('hex');
  const r = db.prepare('INSERT INTO players (quiz_id,name,token) VALUES (?,?,?)').run(quiz.id, name.trim(), token);
  broadcast(quiz);
  res.json({ token, player_id: r.lastInsertRowid, name: name.trim(), code: quiz.code });
});

// player state polling fallback + reconnect
app.get('/api/state/:code', (req, res) => {
  const quiz = getQuizByCode(req.params.code);
  if (!quiz) return res.status(404).json({ error: 'Quiz niet gevonden' });
  let pid = null;
  const t = req.query.token;
  if (t) {
    const p = db.prepare('SELECT id FROM players WHERE token=? AND quiz_id=?').get(t, quiz.id);
    if (!p) return res.status(401).json({ error: 'Onbekende speler' });
    pid = p.id;
  }
  res.json(publicState(quiz, pid));
});

const norm = s => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9à-ÿ ]/gi, '').replace(/\s+/g, ' ');

app.post('/api/answer', (req, res) => {
  const { token, payload } = req.body || {};
  const p = db.prepare('SELECT * FROM players WHERE token=?').get(token);
  if (!p) return res.status(401).json({ error: 'Onbekende speler' });
  const quiz = getQuizById(p.quiz_id);
  const { round, question } = currentContext(quiz);
  if (!quiz.question_open || quiz.phase !== 'question' || expired(quiz)) {
    const late = modes[round?.type]?.lateAnswer;
    if (late && question) {
      const error = late({ ...modeContext(quiz), player: p, payload });
      if (error) return res.status(400).json({ error });
      broadcast(getQuizById(quiz.id));
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: 'Antwoorden gesloten' });
  }
  if (!question) return res.status(400).json({ error: 'Geen actieve vraag' });

  if (modes[round.type]?.answer) {
    const error = modes[round.type].answer({ ...modeContext(quiz), player: p, payload });
    if (error) return res.status(400).json({ error });
    finishIfComplete(quiz.id);
    broadcast(getQuizById(quiz.id));
    return res.json({ ok: true });
  }

  const invalid = modes[round.type]?.check?.({ question, payload });
  if (invalid) return res.status(400).json({ error: invalid });

  if (modes[round.type]?.final && db.prepare('SELECT 1 FROM answers WHERE question_id=? AND player_id=?').get(question.id, p.id)) {
    return res.status(400).json({ error: 'Je antwoord ligt al vast.' });
  }
  db.prepare(`INSERT INTO answers (quiz_id,question_id,player_id,payload) VALUES (?,?,?,?)
    ON CONFLICT(question_id,player_id) DO UPDATE SET payload=excluded.payload`)
    .run(quiz.id, question.id, p.id, JSON.stringify(payload ?? {}));
  finishIfComplete(quiz.id);
  broadcast(getQuizById(quiz.id));
  res.json({ ok: true });
});

// ---------- Admin API ----------
app.post('/api/upload', admin, upload.single('file'), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'Kies een bestand' });
  try {
    const type = await fileTypeFromFile(req.file.path);
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];
    const valid = type && allowed.includes(type.mime);
    const tooLarge = valid && type.mime.startsWith('image/') && req.file.size > 10 * 1024 * 1024;
    if (!valid || tooLarge) {
      await fs.promises.unlink(req.file.path);
      return res.status(tooLarge ? 413 : 415).json({ error: tooLarge ? 'Afbeeldingen mogen maximaal 10 MB zijn' : 'Gebruik een gangbare afbeelding of video; SVG en HTML zijn niet toegestaan' });
    }
    const filename = req.file.filename + '.' + type.ext;
    if (type.mime.startsWith('image/')) await fs.promises.writeFile(req.file.path, stripMetadata(await fs.promises.readFile(req.file.path), type.mime));
    await fs.promises.rename(req.file.path, path.join(upDir, filename));
    res.json({ url: '/uploads/' + filename });
  } catch (error) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    next(error);
  }
});

registerDesignApi(app, broadcast);
registerMakerApi(app);

// ---------- Game flow ----------
const hosts = new Map(); // wie elke sessie bedient, voor de muziek als de tijd vanzelf afloopt
// Zodra iedereen die moet antwoorden dat gedaan heeft, gebeurt hetzelfde als bij een afgelopen klok.
// Alles hier is synchroon, dus de klok en het laatste antwoord kunnen niet allebei doorschakelen.
function finishIfComplete(id) {
  const q = getQuizById(id);
  if (!q || q.phase !== 'question' || !q.question_open) return;
  const { round, question } = currentContext(q);
  const mode = modes[round?.type];
  if (!question || !mode || mode.turnSeconds) return;
  const expected = mode.expected?.(modeContext(q)) ?? getPlayers(q.id).map(p => p.id);
  const done = new Set(getAnswers(question.id).map(a => a.player_id));
  if (expected.length && expected.every(player => done.has(player))) timeUp(q);
}
function revealQuestion(q) {
  const { round, question } = currentContext(q);
  // Een modus kan het onthullen zelf regelen, bijvoorbeeld pas na beoordelen.
  if (question && modes[round.type]?.reveal) return modes[round.type].reveal(modeContext(q));
  setQ(q, { question_open: 0 });
  if (!question) return;
  scoreQuestion(q, round, question);
  setQ(q, { phase: 'reveal' });
  modes[round.type]?.onReveal?.(modeContext(q));
  // Beslist deze vraag de hele ronde, dan komt meteen het slotscherm.
  if (modes[round.type]?.finishes?.(modeContext(getQuizById(q.id)))) setQ(q, { phase: 'round_end' });
}
function timeUp(q) {
  q.host_id = hosts.get(q.id);
  const mode = modes[currentContext(q).round?.type];
  if (mode?.timeout && expired(q)) return mode.timeout(modeContext(q));
  mode?.onClose?.(modeContext(q));
  if (mode?.manualReveal) {
    setQ(q, { question_open: 0 });
    mode.complete?.(modeContext(getQuizById(q.id)));
  } else revealQuestion(q);
}
function act(req, res, fn) {
  const quiz = getQuizById(req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Niet gevonden' });
  quiz.host_id = req.user.id; // muziek speelt met het account van wie nu host
  hosts.set(quiz.id, quiz.host_id);
  const err = fn(quiz);
  if (typeof err === 'string') return res.status(400).json({ error: err });
  broadcast(getQuizById(quiz.id));
  res.json({ ok: true });
}

const setQ = (quiz, fields) => db.prepare(`UPDATE quizzes SET ${Object.keys(fields).map(k => k + '=?').join(',')} WHERE id=?`)
  .run(...Object.values(fields), quiz.id);

function modeContext(quiz, round) {
  const context = currentContext(quiz);
  return { ...context, round: round || context.round, quiz, db, setQ, getScores, getPlayers, getQuestions, spotify: spotify.forUser(quiz.host_id ?? quiz.owner_id) };
}
function initializeRound(quiz, round) {
  modes[round.type]?.initializeRound?.(modeContext(quiz, round));
}
function openSlide(quiz, round, question, idx) {
  if (!isSlide(question)) {
    const context = { ...modeContext(quiz, round), question };
    modes[round.type]?.initializeQuestion?.(context);
    modes[round.type]?.onOpen?.(context);
  }
  return openQuestion(quiz, round, question, idx);
}

app.post('/api/admin/session/:id/lobby', admin, (req, res) => act(req, res, q => setQ(q, { status: 'lobby', phase: 'lobby' })));
app.post('/api/admin/session/:id/start', admin, (req, res) => act(req, res, q => {
  const { rounds } = currentContext(q);
  if (!rounds.length) return 'Geen rondes';
  initializeRound(q, rounds[0]);
  setQ(q, { status: 'live', phase: 'round_intro', round_idx: 0, question_idx: 0, question_open: 0 });
}));
app.post('/api/admin/session/:id/next', admin, (req, res) => act(req, res, q => {
  const { rounds, round, questions, question } = currentContext(q);
  if (q.phase === 'scoreboard' && q.settings.scoreboardReturn) {
    const phase = q.settings.scoreboardReturn;
    delete q.settings.scoreboardReturn;
    setQ(q, { phase, settings: JSON.stringify(q.settings) }); return;
  }
  if (q.status === 'lobby') {
    if (round) initializeRound(q, round);
    setQ(q, { status: 'live', phase: 'round_intro', question_open: 0 }); return;
  }
  if (q.phase === 'round_intro') {
    const first = modes[round?.type]?.nextQuestionIndex?.(questions) ?? 0;
    if (first < 0 || !questions.length) return 'Ronde heeft geen speelbare vragen';
    setQ(q, openSlide(q, round, questions[first], first)); return;
  }
  if (q.phase === 'question' && q.question_open) { modes[round?.type]?.onClose?.(modeContext(q)); setQ(q, { question_open: 0 }); return; }
  if (q.phase === 'question' && !q.question_open) return revealQuestion(q);
  if (q.phase === 'reveal' && modes[round?.type]?.unpublished?.({ quiz: q, question })) return modes[round.type].actions.publish(modeContext(q));
  if (q.phase === 'reveal' || q.phase === 'slide') {
    const ni = modes[round?.type]?.isOver?.(modeContext(q)) ? -1 : modes[round?.type]?.nextQuestionIndex?.(questions, q.question_idx) ?? q.question_idx + 1;
    if (ni >= 0 && ni < questions.length) setQ(q, openSlide(q, round, questions[ni], ni));
    else setQ(q, { phase: 'round_end', question_open: 0 });
    return;
  }
  if (q.phase === 'round_end' || q.phase === 'scoreboard') {
    if (q.phase === 'round_end') modes[round?.type]?.onLeaveRound?.(modeContext(q));
    const next = q.round_idx + 1;
    if (next < rounds.length) {
      initializeRound(q, rounds[next]);
      const every = q.settings.scoreboardEvery ?? 2;
      if (q.phase === 'round_end' && q.settings.showScoreboard !== false && every > 0 && next % every === 0) setQ(q, { phase: 'scoreboard' });
      else setQ(q, { phase: 'round_intro', round_idx: next, question_idx: 0 });
    } else setQ(q, { status: 'finished', phase: 'finished', question_open: 0 });
    return;
  }
  return 'Geen volgende stap';
}));
app.post('/api/admin/session/:id/close', admin, (req, res) => act(req, res, q => setQ(q, { question_open: 0 })));
app.post('/api/admin/session/:id/extend', admin, (req, res) => act(req, res, q => {
  if (q.phase !== 'question' || !q.question_open || !q.question_deadline) return 'Geen actieve timer';
  setQ(q, { question_deadline: q.question_deadline + 15000 });
}));
app.post('/api/admin/session/:id/reveal', admin, (req, res) => act(req, res, q => {
  if (!currentContext(q).question) return 'Geen vraag';
  if (q.phase === 'round_end' || q.phase === 'finished') return 'De ronde is al klaar';
  return revealQuestion(q);
}));
app.post('/api/admin/session/:id/scoreboard', admin, (req, res) => act(req, res, q => {
  if (q.phase === 'finished' || q.phase === 'scoreboard') return 'De stand is al zichtbaar';
  q.settings.scoreboardReturn = q.phase;
  setQ(q, { phase: 'scoreboard', question_open: 0, settings: JSON.stringify(q.settings) });
}));
app.post('/api/admin/session/:id/finish', admin, (req, res) => act(req, res, q => {
  const { round } = currentContext(q);
  modes[round?.type]?.onLeaveRound?.(modeContext(q));
  setQ(q, { status: 'finished', phase: 'finished', question_open: 0 });
}));
app.post('/api/admin/session/:id/reset', admin, (_req, res) => res.status(400).json({ error: 'Start een nieuwe spelsessie; de vorige uitslag blijft bewaard' }));
app.post('/api/admin/session/:id/goto', admin, (req, res) => act(req, res, q =>
  setQ(q, { phase: req.body.phase || q.phase, round_idx: req.body.round_idx ?? q.round_idx, question_idx: req.body.question_idx ?? q.question_idx, question_open: req.body.question_open ? 1 : 0, question_ts: req.body.question_open ? Date.now() : q.question_ts })));
function modeAction(req, res, action = req.params.action) {
  act(req, res, quiz => {
    const context = modeContext(quiz);
    const handler = modes[context.round?.type]?.actions?.[action];
    return handler ? handler({ ...context, body: req.body }) : 'Onbekende modusactie';
  });
}
app.post('/api/admin/session/:id/mode/:action', admin, (req, res) => modeAction(req, res));
app.post('/api/admin/session/:id/top10-judge', admin, (req, res) => modeAction(req, res, 'judge'));
app.delete('/api/admin/session/:id/player/:pid', admin, (req, res) => {
  db.prepare('DELETE FROM players WHERE id=? AND quiz_id=?').run(req.params.pid, req.params.id);
  finishIfComplete(req.params.id); // wie weg is, hoeft niet meer te antwoorden
  broadcast(getQuizById(req.params.id)); res.json({ ok: true });
});

// ---------- Socket.io ----------
io.on('connection', sock => {
  sock.on('join', ({ code: c, token }) => {
    const quiz = getQuizByCode(c);
    if (!quiz) return;
    closeExpired(broadcast, timeUp);
    let pid = null;
    if (token) {
      const p = db.prepare('SELECT id FROM players WHERE token=? AND quiz_id=?').get(token, quiz.id);
      if (!p) { sock.emit('join_error', { error: 'Onbekende speler' }); return; }
      pid = p.id;
    }
    for (const name of sock.rooms) if (name.startsWith('quiz:')) sock.leave(name);
    sock.join(pid ? room(quiz) + ':p' + pid : room(quiz));
    sock.emit('state', publicState(quiz, pid));
  });
});

// serve built client (prod) — in dev use Vite on :5173
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|uploads|socket\.io).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use('/api', (_req, res) => res.status(404).json({ error: 'Niet gevonden' }));
app.use((error, _req, res, _next) => {
  const status = error instanceof multer.MulterError ? 413 : error.status === 400 ? 400 : 500;
  res.status(status).json({ error: status === 413 ? 'Upload te groot of ongeldig; maximaal 10 MB per afbeelding en 100 MB per video' : status === 400 ? 'Ongeldig verzoek' : 'Er is iets misgegaan op de server' });
});

closeExpired(broadcast, timeUp);
setInterval(() => closeExpired(broadcast, timeUp), 100).unref();
server.listen(PORT, () => console.log(`${APP_NAME} server op http://localhost:${server.address().port}`));
