import db from './db.js';
import { modes } from './modes/index.js';

export const ROUND_TYPES = Object.keys(modes);

const J = (s, fb = {}) => { try { return JSON.parse(s); } catch { return fb; } };

function parseQuiz(q) {
  return q ? { ...q, settings: J(q.settings, {}) } : null;
}

export function getQuizById(id) {
  if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) return null;
  return parseQuiz(db.prepare('SELECT * FROM quizzes WHERE id = ?').get(Number(id)));
}

export function getQuizByCode(code) {
  return parseQuiz(db.prepare('SELECT * FROM quizzes WHERE code = ?').get(String(code).trim().toUpperCase()));
}

export function getRounds(quizId) {
  return db.prepare('SELECT * FROM rounds WHERE quiz_id = ? ORDER BY idx').all(quizId)
    .map(r => ({ ...r, config: J(r.config, {}) }));
}

export function getQuestions(roundId) {
  return db.prepare('SELECT * FROM questions WHERE round_id = ? ORDER BY idx').all(roundId)
    .map(q => ({ ...q, payload: J(q.payload, {}), answer: J(q.answer, {}) }));
}

export function currentContext(quiz) {
  const rounds = getRounds(quiz.id);
  const round = rounds[quiz.round_idx] || null;
  const questions = round ? getQuestions(round.id) : [];
  const question = questions[quiz.question_idx] || null;
  return { rounds, round, questions, question };
}

export function getPlayers(quizId) {
  return db.prepare('SELECT id, name, created_at FROM players WHERE quiz_id = ? ORDER BY created_at').all(quizId);
}

export function getScores(quizId) {
  const players = getPlayers(quizId);
  const ans = db.prepare(`SELECT player_id, SUM(COALESCE(score,0)) s FROM answers WHERE quiz_id=? AND score IS NOT NULL GROUP BY player_id`).all(quizId);
  const adj = db.prepare(`SELECT player_id, SUM(points) s FROM adjustments WHERE quiz_id=? GROUP BY player_id`).all(quizId);
  const map = {};
  for (const p of players) map[p.id] = 0;
  for (const a of ans) map[a.player_id] = (map[a.player_id] || 0) + a.s;
  for (const a of adj) map[a.player_id] = (map[a.player_id] || 0) + a.s;
  const scores = players.map(p => ({ player_id: p.id, name: p.name, score: map[p.id] || 0 }));
  scores.sort((a, b) => b.score - a.score);
  let rank = 0, prev = null;
  scores.forEach((s, i) => { if (s.score !== prev) { rank = i + 1; prev = s.score; } s.rank = rank; });
  return scores;
}

export function getAnswers(questionId) {
  return db.prepare(`SELECT a.*, p.name player_name FROM answers a JOIN players p ON p.id=a.player_id WHERE a.question_id=?`)
    .all(questionId).map(a => ({ ...a, payload: J(a.payload, {}) }));
}

// ---------- Scoring ----------

export function scoreQuestion(quiz, round, question) {
  if (!question || question.payload.kind === 'slide') return;
  modes[round.type]?.score({ quiz, round, question, answers: getAnswers(question.id), db });
}

// ---------- Public state (no correct answers until revealed) ----------

const NO_ROUND = ['lobby', 'scoreboard', 'finished'];
// Straf: per veld wint de ronde van de standaard van de quiz.
function roundPenalty(settings, config) {
  const pick = (key, fallback = '') => config.penalty?.[key] || settings.penalty?.[key] || fallback;
  const wrong = pick('wrong'), allCorrect = pick('allCorrect');
  return wrong || allCorrect ? { wrong, allCorrect, wrongIcon: pick('wrongIcon', '🍻'), allCorrectIcon: pick('allCorrectIcon', '✅') } : null;
}

export function publicState(quiz, forPlayer = null) {
  const { rounds, round, questions, question } = currentContext(quiz);
  const revealed = ['reveal', 'round_end', 'finished'].includes(quiz.phase) || quiz.phase === 'scoreboard' && (!quiz.settings.scoreboardReturn || ['reveal', 'round_end'].includes(quiz.settings.scoreboardReturn));
  const sanitize = q => {
    if (!q) return null;
    const out = { id: q.id, idx: q.idx, payload: q.payload };
    if (revealed) out.answer = q.answer;
    return out;
  };
  const state = {
    code: quiz.code, title: quiz.title, status: quiz.status, phase: quiz.phase,
    round_idx: quiz.round_idx, question_idx: quiz.question_idx,
    question_open: !!quiz.question_open && (!quiz.question_deadline || Date.now() <= quiz.question_deadline + 500),
    question_ts: quiz.question_ts || 0,
    question_deadline: quiz.question_deadline || 0,
    server_time: Date.now(),
    theme: { ...quiz.settings.theme, ...(NO_ROUND.includes(quiz.phase) ? null : round?.config.theme) },
    penalty: round && !NO_ROUND.includes(quiz.phase) ? roundPenalty(quiz.settings, round.config) : null,
    team_mode: quiz.settings.teamMode || 'teams',
    round: round ? { id: round.id, type: round.type, title: round.title, config: { ...round.config, rules: round.config.rules || modes[round.type]?.rules || [] } } : null,
    question: sanitize(question),
    question_count: questions.filter(q => q.payload.kind !== 'slide').length,
    question_num: questions.slice(0, quiz.question_idx + 1).filter(q => q.payload.kind !== 'slide' && !q.payload.starter).length,
    round_count: rounds.length,
    players: getPlayers(quiz.id),
    scores: ['scoreboard', 'finished'].includes(quiz.phase) ? getScores(quiz.id) : [],
    answer_count: question ? db.prepare('SELECT COUNT(*) c FROM answers WHERE question_id=?').get(question.id).c : 0,
  };
  Object.assign(state, modes[round?.type]?.state?.({ quiz, round, questions, question, state, db }));
  if (revealed && question) {
    // per-vraag resultaten voor het publieksscherm
    const ans = getAnswers(question.id);
    const byPlayer = new Map(ans.map(a => [a.player_id, a]));
    const players = getPlayers(quiz.id);
    state.results = players.filter(p => byPlayer.has(p.id))
      .map(p => { const a = byPlayer.get(p.id); return { player_id: p.id, name: p.name, payload: a.payload, score: a.score }; });
    state.no_answer = players.filter(p => !byPlayer.has(p.id)).map(p => p.name);
  }
  if (forPlayer) {
    const pl = db.prepare('SELECT * FROM players WHERE id=?').get(forPlayer);
    state.me = pl ? { id: pl.id, name: pl.name, timeline: J(pl.timeline, []) } : null;
    if (question) {
      const mine = db.prepare('SELECT payload, score FROM answers WHERE question_id=? AND player_id=?').get(question.id, forPlayer);
      state.my_answer = mine ? { payload: J(mine.payload, {}), score: revealed ? mine.score : null } : null;
    }
    // spelers zien alleen hun eigen score tot de eindstand
    if (quiz.phase !== 'finished') state.scores = state.scores.filter(s => s.player_id === forPlayer);
  }
  return state;
}
