import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import multer from 'multer';
import { fileTypeFromFile } from 'file-type';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import db from './db.js';
import * as spotify from './spotify.js';
import { identify, requireUser, requireMaker, registerAuth, sameOrigin, rateLimit } from './auth.js';
import { authorizeAdmin } from './authorization.js';
import { getQuizById, getQuizByCode, getRounds, getQuestions, getPlayers, getScores, getAnswers, scoreQuestion, publicState, currentContext, ROUND_TYPES } from './game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const admin = requireUser;

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true } });

app.use(express.json({ limit: '5mb' }));
app.use('/api', sameOrigin, identify);
registerAuth(app);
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

const code = () => {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  let c;
  do { c = Array.from({ length: 5 }, () => alphabet[crypto.randomInt(alphabet.length)]).join(''); }
  while (db.prepare('SELECT 1 FROM quizzes WHERE code=?').get(c));
  return c;
};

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
app.get('/api/admin/spotify', admin, async (_req, res) => {
  const ds = spotify.connected() ? await spotify.devices().catch(() => []) : [];
  res.json({ ...spotify.status(), devices: ds });
});
app.post('/api/admin/spotify/config', admin, (req, res) => { spotify.setClientId(String(req.body.client_id || '').trim()); res.json({ ok: true }); });
app.post('/api/admin/spotify/device', admin, (req, res) => { spotify.setDevice(req.body.device_id, req.body.name); res.json({ ok: true }); });
app.post('/api/admin/spotify/pause', admin, async (_req, res) => { await spotify.pause(); res.json({ ok: true }); });
app.delete('/api/admin/spotify', admin, (_req, res) => { spotify.disconnect(); res.json({ ok: true }); });
app.get('/api/spotify/auth', admin, requireMaker, (req, res) => {
  const redirect = `${req.protocol}://${req.get('host')}/api/spotify/callback`;
  const url = spotify.authUrl(redirect, req.user.id, /^\d+$/.test(String(req.query.quiz)) ? req.query.quiz : '');
  res.redirect(url);
});
app.get('/api/spotify/callback', admin, requireMaker, async (req, res) => {
  try {
    const redirect = `${req.protocol}://${req.get('host')}/api/spotify/callback`;
    const quizId = await spotify.handleCallback(String(req.query.code), redirect, String(req.query.state), req.user.id);
    res.redirect(quizId ? '/admin/quiz/' + quizId : '/admin');
  } catch (e) { res.status(500).send('Spotify koppelen mislukt: ' + e.message); }
});

app.get('/api/host', (_req, res) => {
  const ifs = Object.values(os.networkInterfaces()).flat().filter(Boolean);
  const lan = ifs.find(i => i.family === 'IPv4' && !i.internal);
  res.json({ url: `http://${lan ? lan.address : 'localhost'}:${PORT}` });
});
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
  if (t) { const p = db.prepare('SELECT id FROM players WHERE token=?').get(t); pid = p?.id ?? null; }
  res.json(publicState(quiz, pid));
});

const norm = s => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9à-ÿ ]/gi, '').replace(/\s+/g, ' ');

app.post('/api/answer', (req, res) => {
  const { token, payload } = req.body || {};
  const p = db.prepare('SELECT * FROM players WHERE token=?').get(token);
  if (!p) return res.status(401).json({ error: 'Onbekende speler' });
  const quiz = getQuizById(p.quiz_id);
  if (!quiz.question_open || quiz.phase !== 'question') return res.status(400).json({ error: 'Antwoorden gesloten' });
  const { round, question } = currentContext(quiz);
  if (!question) return res.status(400).json({ error: 'Geen actieve vraag' });

  // ----- Top 10: beurtgebaseerd -----
  if (round.type === 'top10') {
    const s = quiz.settings; const g = s.top10;
    if (!g || g.done) return res.status(400).json({ error: 'Ronde afgelopen' });
    if (g.order[g.turn] !== p.id) return res.status(400).json({ error: 'Niet jouw beurt' });
    const guess = String(payload?.guess ?? '').trim();
    if (!guess) return res.status(400).json({ error: 'Leeg antwoord' });
    if (g.pending) return res.status(400).json({ error: 'Host beoordeelt nog een gok' });
    // gok gaat naar de host voor beoordeling
    g.pending = { player_id: p.id, name: p.name, guess };
    s.top10 = g;
    setQ(quiz, { settings: JSON.stringify(s) });
    broadcast(getQuizById(quiz.id));
    return res.json({ ok: true });
  }

  db.prepare(`INSERT INTO answers (quiz_id,question_id,player_id,payload) VALUES (?,?,?,?)
    ON CONFLICT(question_id,player_id) DO UPDATE SET payload=excluded.payload`)
    .run(quiz.id, question.id, p.id, JSON.stringify(payload ?? {}));
  broadcast(quiz);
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
    await fs.promises.rename(req.file.path, path.join(upDir, filename));
    res.json({ url: '/uploads/' + filename });
  } catch (error) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    next(error);
  }
});

app.get('/api/admin/quizzes', admin, (req, res) => {
  res.json(db.prepare('SELECT id,code,title,status,created_at FROM quizzes WHERE owner_id=? OR (owner_id IS NULL AND ?=?) ORDER BY id DESC').all(req.user.id, req.user.role, 'maker'));
});

app.post('/api/admin/quizzes', admin, (req, res) => {
  const c = code();
  const r = db.prepare(`INSERT INTO quizzes (code,title,settings,owner_id) VALUES (?,?,?,?)`)
    .run(c, req.body.title || 'Pubquiz', JSON.stringify(req.body.settings || { scoreboardEvery: 2 }), req.user.id);
  res.json({ id: r.lastInsertRowid, code: c });
});

app.get('/api/admin/quiz/:id', admin, (req, res) => {
  const quiz = getQuizById(req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Niet gevonden' });
  const rounds = getRounds(quiz.id).map(r => ({ ...r, questions: getQuestions(r.id) }));
  res.json({ ...quiz, rounds, players: getPlayers(quiz.id), scores: getScores(quiz.id) });
});

app.put('/api/admin/quiz/:id', admin, (req, res) => {
  const quiz = getQuizById(req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Niet gevonden' });
  db.prepare('UPDATE quizzes SET title=?, settings=? WHERE id=?')
    .run(req.body.title ?? quiz.title, JSON.stringify(req.body.settings ?? quiz.settings), quiz.id);
  res.json({ ok: true });
});

app.post('/api/admin/quiz/:id/rounds', admin, (req, res) => {
  const { type, title, config } = req.body || {};
  if (!ROUND_TYPES.includes(type)) return res.status(400).json({ error: 'Ongeldig type' });
  if (type !== 'general' && req.user.role !== 'maker') return res.status(403).json({ error: 'Deze spelmodus is alleen voor makers beschikbaar' });
  const max = db.prepare('SELECT COALESCE(MAX(idx),-1) m FROM rounds WHERE quiz_id=?').get(req.params.id).m;
  const r = db.prepare('INSERT INTO rounds (quiz_id,idx,type,title,config) VALUES (?,?,?,?,?)')
    .run(req.params.id, max + 1, type, title || type, JSON.stringify(config || {}));
  res.json({ id: r.lastInsertRowid });
});

app.put('/api/admin/rounds/reorder', admin, (req, res) => {
  db.exec('BEGIN');
  try { (req.body.ids || []).forEach((id, i) => db.prepare('UPDATE rounds SET idx=? WHERE id=?').run(i, id)); db.exec('COMMIT'); }
  catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ ok: true });
});

app.put('/api/admin/round/:id', admin, (req, res) => {
  db.prepare('UPDATE rounds SET title=?, config=? WHERE id=?')
    .run(req.body.title, JSON.stringify(req.body.config ?? {}), req.params.id);
  res.json({ ok: true });
});
app.delete('/api/admin/round/:id', admin, (req, res) => { db.prepare('DELETE FROM rounds WHERE id=?').run(req.params.id); res.json({ ok: true }); });
app.delete('/api/admin/quiz/:id', admin, (req, res) => { db.prepare('DELETE FROM quizzes WHERE id=?').run(req.params.id); res.json({ ok: true }); });

app.post('/api/admin/round/:id/questions', admin, (req, res) => {
  const max = db.prepare('SELECT COALESCE(MAX(idx),-1) m FROM questions WHERE round_id=?').get(req.params.id).m;
  const r = db.prepare('INSERT INTO questions (round_id,idx,payload,answer) VALUES (?,?,?,?)')
    .run(req.params.id, max + 1, JSON.stringify(req.body.payload || {}), JSON.stringify(req.body.answer || {}));
  res.json({ id: r.lastInsertRowid });
});

app.put('/api/admin/question/:id', admin, (req, res) => {
  const question = db.prepare('SELECT * FROM questions WHERE id=?').get(req.params.id);
  if (!question) return res.status(404).json({ error: 'Niet gevonden' });
  db.prepare('UPDATE questions SET idx=?, payload=?, answer=? WHERE id=?')
    .run(req.body.idx ?? question.idx, JSON.stringify(req.body.payload ?? JSON.parse(question.payload)), JSON.stringify(req.body.answer ?? JSON.parse(question.answer)), question.id);
  res.json({ ok: true });
});
app.delete('/api/admin/question/:id', admin, (req, res) => { db.prepare('DELETE FROM questions WHERE id=?').run(req.params.id); res.json({ ok: true }); });

app.get('/api/admin/question/:id/answers', admin, (req, res) => res.json(getAnswers(req.params.id)));

app.put('/api/admin/answer/:id', admin, (req, res) => {
  db.prepare('UPDATE answers SET score=? WHERE id=?').run(req.body.score, req.params.id);
  const a = db.prepare('SELECT quiz_id FROM answers WHERE id=?').get(req.params.id);
  if (a) broadcast(getQuizById(a.quiz_id));
  res.json({ ok: true });
});

app.post('/api/admin/quiz/:id/adjust', admin, (req, res) => {
  db.prepare('INSERT INTO adjustments (quiz_id,player_id,points,reason) VALUES (?,?,?,?)')
    .run(req.params.id, req.body.player_id, req.body.points, req.body.reason || '');
  broadcast(getQuizById(req.params.id));
  res.json({ ok: true });
});

// ---------- Game flow ----------
function act(req, res, fn) {
  const quiz = getQuizById(req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Niet gevonden' });
  const err = fn(quiz);
  if (typeof err === 'string') return res.status(400).json({ error: err });
  broadcast(getQuizById(quiz.id));
  res.json({ ok: true });
}

const setQ = (quiz, fields) => db.prepare(`UPDATE quizzes SET ${Object.keys(fields).map(k => k + '=?').join(',')} WHERE id=?`)
  .run(...Object.values(fields), quiz.id);

// Hitster: gedeelde tijdlijn initialiseren met starterkaarten, starters overslaan tijdens spel
function initHitster(round) {
  const qs = getQuestions(round.id);
  const starters = qs.filter(x => x.payload.starter)
    .map(x => ({ title: x.answer.title, artist: x.answer.artist, year: +x.answer.year, image: x.answer.image }))
    .sort((a, b) => a.year - b.year);
  const cfg = { ...round.config, timeline: starters, won: false };
  db.prepare('UPDATE rounds SET config=? WHERE id=?').run(JSON.stringify(cfg), round.id);
  round.config = cfg;
}
const nextPlayable = (questions, after = -1) => questions.findIndex((x, j) => !x.payload.starter && j > after);

// Top 10: beurtspel — volgorde = huidige ranglijst (eenmalig vastgelegd), 3 levens pp
function initTop10(quiz) {
  const s = quiz.settings;
  if (!s.top10_order) {
    const ranked = getScores(quiz.id).map(x => x.player_id);
    const all = getPlayers(quiz.id).map(p => p.id);
    s.top10_order = [...ranked, ...all.filter(id => !ranked.includes(id))];
  }
  // gedeelde teamlevens: 3 foute gokken = verloren; beurt roteert over de ranglijst
  s.top10 = { order: s.top10_order, lives: 3, turn: 0, found: [], won: null, done: false, last: null };
  db.prepare('UPDATE quizzes SET settings=? WHERE id=?').run(JSON.stringify(s), quiz.id);
  quiz.settings = s;
}

app.post('/api/admin/quiz/:id/lobby', admin, (req, res) => act(req, res, q => setQ(q, { status: 'lobby', phase: 'lobby' })));
app.post('/api/admin/quiz/:id/start', admin, (req, res) => act(req, res, q => {
  const { rounds } = currentContext(q);
  if (!rounds.length) return 'Geen rondes';
  if (rounds[0].type === 'hitster') initHitster(rounds[0]);
  setQ(q, { status: 'live', phase: 'round_intro', round_idx: 0, question_idx: 0, question_open: 0 });
}));
app.post('/api/admin/quiz/:id/next', admin, (req, res) => act(req, res, q => {
  const { rounds, round, questions, question } = currentContext(q);
  if (q.status === 'lobby') {
    if (round?.type === 'hitster') initHitster(round);
    setQ(q, { status: 'live', phase: 'round_intro', question_open: 0 }); return;
  }
  if (q.phase === 'round_intro') {
    const first = round?.type === 'hitster' ? nextPlayable(questions) : 0;
    if (first < 0 || !questions.length) return 'Ronde heeft geen speelbare vragen';
    if (round?.type === 'top10') initTop10(q);
    if (round?.type === 'hitster') spotify.playQuestion(questions[first].answer);
    setQ(q, { phase: 'question', question_idx: first, question_open: 1, question_ts: Date.now() }); return;
  }
  if (q.phase === 'question' && q.question_open) { if (round?.type === 'hitster') spotify.pause(); setQ(q, { question_open: 0 }); return; }
  if (q.phase === 'question' && !q.question_open) { scoreQuestion(q, round, question); setQ(q, { phase: 'reveal' }); return; }
  if (q.phase === 'reveal') {
    const ni = round?.type === 'hitster' ? nextPlayable(questions, q.question_idx) : q.question_idx + 1;
    if (ni >= 0 && ni < questions.length) {
      if (round?.type === 'top10') initTop10(q);
      if (round?.type === 'hitster') spotify.playQuestion(questions[ni].answer);
      setQ(q, { phase: 'question', question_idx: ni, question_open: 1, question_ts: Date.now() });
    }
    else setQ(q, { phase: 'round_end', question_open: 0 });
    return;
  }
  if (q.phase === 'round_end' || q.phase === 'scoreboard') {
    const next = q.round_idx + 1;
    if (next < rounds.length) {
      if (rounds[next].type === 'hitster') initHitster(rounds[next]);
      const every = q.settings.scoreboardEvery ?? 2;
      if (q.phase === 'round_end' && next % every === 0) setQ(q, { phase: 'scoreboard' });
      else setQ(q, { phase: 'round_intro', round_idx: next, question_idx: 0 });
    } else setQ(q, { status: 'finished', phase: 'finished', question_open: 0 });
    return;
  }
  return 'Geen volgende stap';
}));
app.post('/api/admin/quiz/:id/close', admin, (req, res) => act(req, res, q => setQ(q, { question_open: 0 })));
app.post('/api/admin/quiz/:id/reveal', admin, (req, res) => act(req, res, q => {
  const { round, question } = currentContext(q);
  if (!question) return 'Geen vraag';
  setQ(q, { question_open: 0 });
  scoreQuestion(q, round, question);
  setQ(q, { phase: 'reveal' });
}));
app.post('/api/admin/quiz/:id/scoreboard', admin, (req, res) => act(req, res, q => setQ(q, { phase: 'scoreboard', question_open: 0 })));
app.post('/api/admin/quiz/:id/finish', admin, (req, res) => act(req, res, q => setQ(q, { status: 'finished', phase: 'finished', question_open: 0 })));
app.post('/api/admin/quiz/:id/reset', admin, (req, res) => act(req, res, q => {
  db.prepare('DELETE FROM answers WHERE quiz_id=?').run(q.id);
  db.prepare('DELETE FROM adjustments WHERE quiz_id=?').run(q.id);
  db.prepare("UPDATE players SET timeline='[]' WHERE quiz_id=?").run(q.id);
  for (const r of getRounds(q.id)) if (r.type === 'hitster') {
    const cfg = { ...r.config }; delete cfg.timeline; delete cfg.won;
    db.prepare('UPDATE rounds SET config=? WHERE id=?').run(JSON.stringify(cfg), r.id);
  }
  const s = { ...q.settings }; delete s.top10; delete s.top10_order;
  db.prepare('UPDATE quizzes SET settings=? WHERE id=?').run(JSON.stringify(s), q.id);
  setQ(q, { status: 'lobby', phase: 'lobby', round_idx: 0, question_idx: 0, question_open: 0 });
}));
app.post('/api/admin/quiz/:id/goto', admin, (req, res) => act(req, res, q =>
  setQ(q, { phase: req.body.phase || q.phase, round_idx: req.body.round_idx ?? q.round_idx, question_idx: req.body.question_idx ?? q.question_idx, question_open: req.body.question_open ? 1 : 0, question_ts: req.body.question_open ? Date.now() : q.question_ts })));
// Top 10: host beoordeelt een gok — goed = kies plek, fout = leven kwijt
app.post('/api/admin/quiz/:id/top10-judge', admin, (req, res) => act(req, res, q => {
  const g = q.settings.top10;
  if (!g?.pending) return 'Geen open gok';
  const { round, question } = currentContext(q);
  if (!question || round?.type !== 'top10') return 'Geen actieve top10-vraag';
  const { player_id, name, guess } = g.pending;
  const record = pts => {
    const prev = db.prepare('SELECT * FROM answers WHERE question_id=? AND player_id=?').get(question.id, player_id);
    const guesses = [...(prev ? JSON.parse(prev.payload).guesses || [] : []), guess];
    const score = (prev?.score ?? 0) + pts;
    db.prepare(`INSERT INTO answers (quiz_id,question_id,player_id,payload,score) VALUES (?,?,?,?,?)
      ON CONFLICT(question_id,player_id) DO UPDATE SET payload=excluded.payload, score=excluded.score`)
      .run(q.id, question.id, player_id, JSON.stringify({ guesses }), score);
  };
  const count = question.payload.count || (question.answer.items || []).length || 10;
  if (req.body.action === 'approve') {
    const rank = +req.body.rank;
    if (!rank || rank < 1 || rank > count) return 'Ongeldige plek';
    if (g.found.some(f => f.rank === rank)) return `Plek ${rank} is al bezet`;
    const scheme = question.payload.pointsScheme || q.settings.top10Points || [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
    const pts = scheme[rank - 1] ?? 0;
    g.found.push({ rank, text: guess });
    g.last = { guess, hit: `#${rank}`, by: name };
    record(pts);
    if (g.found.length >= count) { g.won = true; g.done = true; }
    else g.turn = (g.turn + 1) % g.order.length;
  } else {
    g.lives = Math.max(0, g.lives - 1);
    g.last = { guess, hit: null, by: name };
    record(0);
    if (g.lives <= 0) { g.won = false; g.done = true; }
    else g.turn = (g.turn + 1) % g.order.length;
  }
  g.pending = null;
  if (g.done) setQ(q, { question_open: 0 });
  q.settings.top10 = g;
  setQ(q, { settings: JSON.stringify(q.settings) });
}));
app.delete('/api/admin/quiz/:id/player/:pid', admin, (req, res) => {
  db.prepare('DELETE FROM players WHERE id=? AND quiz_id=?').run(req.params.pid, req.params.id);
  broadcast(getQuizById(req.params.id)); res.json({ ok: true });
});

// ---------- Socket.io ----------
io.on('connection', sock => {
  sock.on('join', ({ code: c, token }) => {
    const quiz = getQuizByCode(c);
    if (!quiz) return;
    sock.join(room(quiz));
    let pid = null;
    if (token) {
      const p = db.prepare('SELECT id FROM players WHERE token=?').get(token);
      if (p) { pid = p.id; sock.join(room(quiz) + ':p' + pid); }
    }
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

server.listen(PORT, () => console.log(`Pubquiz server op http://localhost:${server.address().port}`));
