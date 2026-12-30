import db from './db.js';
import { modes, validateQuiz } from './modes/index.js';
import { canUseMode } from './mode-review.js';
import { rateLimit } from './auth.js';
import { fullDesign, getDesign, designRounds, designQuestions, createGameSession, copyRounds, transaction } from './designs.js';
import { ROUND_TYPES, getQuizById, getScores, getPlayers, getHostAnswers, currentContext, publicState } from './game.js';

const validTimer = value => value === undefined || value === null || Number.isInteger(value) && value >= 0 && value <= 3600;
// Een leeg puntenveld in het formulier komt binnen als lege tekst en betekent: geen eigen waarde.
const validPoints = value => value === undefined || value === null || value === '' || Number.isFinite(value) && value >= 0;
const validPenalty = value => value === undefined || value === null || typeof value === 'object' && ['wrong', 'allCorrect', 'wrongIcon', 'allCorrectIcon'].every(key => value[key] === undefined || typeof value[key] === 'string' && value[key].length <= 200);
const validRules = value => value === undefined || value === null || typeof value === 'string' && value.length <= 2000;
// Ook voor rondes: daar zijn de spelregels een lijst, dus de regeltekst wordt hier niet gekeurd.
const validDefaults = value => validTimer(value?.timerSeconds) && validPoints(value?.points) && validPenalty(value?.penalty);
const safeSettings = settings => settings && typeof settings === 'object' && !Array.isArray(settings) && validRules(settings.rules) && validDefaults(settings);
const json = value => JSON.stringify(value || {});

export function registerDesignApi(app, broadcast) {
  app.get('/api/admin/quizzes', (req, res) => res.json(db.prepare(`SELECT d.*, (d.owner_id=? OR d.owner_id IS NULL AND ?='maker') AS owned FROM quiz_designs d
    WHERE d.owner_id=? OR (d.owner_id IS NULL AND ?='maker') OR EXISTS (SELECT 1 FROM quiz_collaborators c WHERE c.quiz_id=d.id AND c.user_id=?) ORDER BY d.id DESC`)
    .all(req.user.id, req.user.role, req.user.id, req.user.role, req.user.id).map(({ owned, ...q }) => ({ ...q, isOwner: !!owned, settings: JSON.parse(q.settings), theme: JSON.parse(q.theme) }))));
  const inviteLimit = rateLimit(30, 15 * 60 * 1000);
  app.get('/api/admin/quiz/:id/collaborators', (req, res) => res.json(db.prepare('SELECT u.id,u.name,u.email FROM quiz_collaborators c JOIN users u ON u.id=c.user_id WHERE c.quiz_id=? ORDER BY u.name').all(req.params.id)
    .map(({ email, ...person }) => req.isOwner ? { ...person, email } : person)));
  app.post('/api/admin/quiz/:id/collaborators', inviteLimit, (req, res) => {
    const user = db.prepare('SELECT id FROM users WHERE email=?').get(String(req.body.email || '').trim().toLowerCase());
    if (!user) return res.status(404).json({ error: 'Geen account met dit e-mailadres. Vraag diegene eerst een account te maken.' });
    if (user.id === req.quiz.owner_id) return res.status(400).json({ error: 'Deze persoon is al eigenaar van de quiz' });
    db.prepare('INSERT OR IGNORE INTO quiz_collaborators (quiz_id,user_id) VALUES (?,?)').run(req.quiz.id, user.id);
    res.json({ ok: true });
  });
  // De eigenaar haalt iedereen weg; een medebouwer alleen zichzelf.
  app.delete('/api/admin/quiz/:id/collaborators/:userId', (req, res) => {
    if (!req.isOwner && Number(req.params.userId) !== req.user.id) return res.status(403).json({ error: 'Alleen de eigenaar kan dit' });
    db.prepare('DELETE FROM quiz_collaborators WHERE quiz_id=? AND user_id=?').run(req.quiz.id, req.params.userId);
    res.json({ ok: true });
  });
  app.post('/api/admin/quizzes', (req, res) => {
    const settings = { timerSeconds: 30, teamMode: 'teams', scoreboardEvery: 2, showScoreboard: true, ...(req.body.settings || {}) };
    if (!safeSettings(settings)) return res.status(400).json({ error: 'Ongeldige instellingen: timer 0 tot 3600 seconden, punten 0 of hoger, straf maximaal 200 tekens' });
    const result = db.prepare('INSERT INTO quiz_designs (owner_id,title,settings,theme) VALUES (?,?,?,?)').run(req.user.id, String(req.body.title || 'Nieuwe quiz').slice(0, 200), json(settings), json(req.body.theme));
    res.json({ id: result.lastInsertRowid });
  });
  app.get('/api/admin/quiz/:id', (req, res) => res.json({ ...fullDesign(req.params.id), isOwner: req.isOwner }));
  app.put('/api/admin/quiz/:id', (req, res) => {
    const quiz = getDesign(req.params.id);
    if (req.body.settings && !safeSettings(req.body.settings)) return res.status(400).json({ error: 'Ongeldige instellingen' });
    db.prepare('UPDATE quiz_designs SET title=?,settings=?,theme=? WHERE id=?').run(req.body.title ?? quiz.title, json(req.body.settings ?? quiz.settings), json(req.body.theme ?? quiz.theme), quiz.id);
    res.json({ ok: true });
  });
  app.delete('/api/admin/quiz/:id', (req, res) => { db.prepare('DELETE FROM quiz_designs WHERE id=?').run(req.params.id); res.json({ ok: true }); });
  app.post('/api/admin/quiz/:id/duplicate', (req, res) => {
    const original = fullDesign(req.params.id);
    const id = transaction(() => {
      const result = db.prepare('INSERT INTO quiz_designs (owner_id,title,settings,theme) VALUES (?,?,?,?)').run(req.user.id, original.title + ' (kopie)', json(original.settings), json(original.theme));
      copyRounds(original.rounds, 'quiz_rounds', 'quiz_questions', result.lastInsertRowid);
      return result.lastInsertRowid;
    });
    res.json({ id });
  });
  app.get('/api/admin/quiz/:id/sessions', (req, res) => res.json(db.prepare('SELECT id,code,title,status,created_at FROM quizzes WHERE design_id=? ORDER BY id DESC').all(req.params.id).map(s => ({ ...s, scores: getScores(s.id) }))));
  app.get('/api/admin/quiz/:id/validation', (req, res) => res.json(validateQuiz(fullDesign(req.params.id))));
  app.post('/api/admin/quiz/:id/sessions', (req, res) => {
    const quiz = fullDesign(req.params.id);
    const issues = validateQuiz(quiz);
    if (issues.length) return res.status(400).json({ error: 'Vul de onvolledige vragen aan voordat je start', issues });
    if (quiz.rounds.some(r => !canUseMode(r.type, req.user))) return res.status(403).json({ error: 'Een spelmodus in deze quiz staat uit of is niet beschikbaar voor dit account' });
    res.json(createGameSession(quiz));
  });
  app.post('/api/admin/quiz/:id/rounds', (req, res) => {
    const { type, title, config = {} } = req.body;
    if (!ROUND_TYPES.includes(type) || !validDefaults(config)) return res.status(400).json({ error: 'Ongeldige modus of instellingen' });
    if (!canUseMode(type, req.user)) return res.status(403).json({ error: 'Deze spelmodus is niet beschikbaar voor dit account' });
    const idx = designRounds(req.params.id).length;
    const result = db.prepare('INSERT INTO quiz_rounds (quiz_id,idx,type,title,config) VALUES (?,?,?,?,?)').run(req.params.id, idx, type, title || type, json(config));
    res.json({ id: result.lastInsertRowid });
  });
  app.put('/api/admin/rounds/reorder', (req, res) => {
    transaction(() => req.body.ids.forEach((id, idx) => db.prepare('UPDATE quiz_rounds SET idx=? WHERE id=?').run(idx, id)));
    res.json({ ok: true });
  });
  app.put('/api/admin/questions/reorder', (req, res) => {
    transaction(() => req.body.ids.forEach((id, idx) => db.prepare('UPDATE quiz_questions SET idx=? WHERE id=?').run(idx, id)));
    res.json({ ok: true });
  });
  app.put('/api/admin/round/:id', (req, res) => {
    const round = db.prepare('SELECT * FROM quiz_rounds WHERE id=?').get(req.params.id);
    if (!validDefaults(req.body.config)) return res.status(400).json({ error: 'Ongeldige ronde-instellingen' });
    db.prepare('UPDATE quiz_rounds SET title=?,config=? WHERE id=?').run(req.body.title ?? round.title, req.body.config ? json(req.body.config) : round.config, round.id);
    res.json({ ok: true });
  });
  app.post('/api/admin/round/:id/duplicate', (req, res) => {
    const round = designRounds(req.quiz.id).find(r => r.id === Number(req.params.id));
    const before = designRounds(req.quiz.id).length;
    transaction(() => copyRounds([{ ...round, title: round.title + ' (kopie)', questions: designQuestions(round.id) }], 'quiz_rounds', 'quiz_questions', req.quiz.id));
    const created = db.prepare('SELECT id FROM quiz_rounds WHERE quiz_id=? ORDER BY id DESC LIMIT 1').get(req.quiz.id);
    db.prepare('UPDATE quiz_rounds SET idx=? WHERE id=?').run(before, created.id);
    res.json({ id: created.id });
  });
  app.delete('/api/admin/round/:id', (req, res) => { db.prepare('DELETE FROM quiz_rounds WHERE id=?').run(req.params.id); res.json({ ok: true }); });
  app.post('/api/admin/round/:id/questions', (req, res) => {
    if (!validTimer(req.body.payload?.timerSeconds)) return res.status(400).json({ error: 'Ongeldige timer' });
    const result = db.prepare('INSERT INTO quiz_questions (round_id,idx,payload,answer) VALUES (?,?,?,?)').run(req.params.id, designQuestions(req.params.id).length, json(req.body.payload), json(req.body.answer));
    res.json({ id: result.lastInsertRowid });
  });
  app.put('/api/admin/question/:id', (req, res) => {
    const question = db.prepare('SELECT * FROM quiz_questions WHERE id=?').get(req.params.id);
    if (!validTimer(req.body.payload?.timerSeconds)) return res.status(400).json({ error: 'Ongeldige timer' });
    db.prepare('UPDATE quiz_questions SET idx=?,payload=?,answer=? WHERE id=?').run(req.body.idx ?? question.idx, req.body.payload ? json(req.body.payload) : question.payload, req.body.answer ? json(req.body.answer) : question.answer, question.id);
    res.json({ ok: true });
  });
  app.post('/api/admin/question/:id/duplicate', (req, res) => {
    const x = db.prepare('SELECT * FROM quiz_questions WHERE id=?').get(req.params.id);
    const result = db.prepare('INSERT INTO quiz_questions (round_id,idx,payload,answer) VALUES (?,?,?,?)').run(x.round_id, designQuestions(x.round_id).length, x.payload, x.answer);
    res.json({ id: result.lastInsertRowid });
  });
  app.delete('/api/admin/question/:id', (req, res) => { db.prepare('DELETE FROM quiz_questions WHERE id=?').run(req.params.id); res.json({ ok: true }); });
  app.get('/api/admin/session/:id', (req, res) => {
    const session = getQuizById(req.params.id);
    const ctx = currentContext(session);
    const after = session.phase === 'round_intro' || session.status === 'lobby' ? -1 : session.question_idx;
    const nextIndex = modes[ctx.round?.type]?.nextQuestionIndex?.(ctx.questions, after) ?? after + 1;
    const nextRound = ctx.rounds[session.round_idx + 1] || null;
    const next = session.phase === 'finished' ? null : ['round_end', 'scoreboard'].includes(session.phase) ? nextRound : ctx.questions[nextIndex] || nextRound;
    res.json({ ...session, state: publicState(session), extra: modes[ctx.round?.type]?.hostState?.(ctx) || {}, rounds: ctx.rounds, round: ctx.round, question: ctx.question, next, answers: ctx.question ? getHostAnswers(ctx.question.id) : [], players: getPlayers(session.id), scores: getScores(session.id) });
  });
  app.get('/api/admin/session/:id/answers/:qid', (req, res) => {
    if (!db.prepare('SELECT 1 FROM questions x JOIN rounds r ON r.id=x.round_id WHERE x.id=? AND r.quiz_id=?').get(req.params.qid, req.params.id)) return res.status(404).json({ error: 'Niet gevonden' });
    res.json(getHostAnswers(req.params.qid));
  });
  app.put('/api/admin/answer/:id', (req, res) => {
    if (typeof req.body.score !== 'number' || !Number.isFinite(req.body.score)) return res.status(400).json({ error: 'Ongeldige score' });
    db.prepare('UPDATE answers SET score=? WHERE id=?').run(req.body.score, req.params.id);
    broadcast(getQuizById(db.prepare('SELECT quiz_id FROM answers WHERE id=?').get(req.params.id).quiz_id));
    res.json({ ok: true });
  });
  app.post('/api/admin/session/:id/adjust', (req, res) => {
    if (typeof req.body.points !== 'number' || !Number.isFinite(req.body.points)) return res.status(400).json({ error: 'Ongeldige punten' });
    db.prepare('INSERT INTO adjustments (quiz_id,player_id,points,reason) VALUES (?,?,?,?)').run(req.params.id, req.body.player_id, req.body.points, String(req.body.reason || '').slice(0, 200));
    broadcast(getQuizById(req.params.id));
    res.json({ ok: true });
  });
}
