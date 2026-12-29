import db from './db.js';
import { modes } from './modes/index.js';
import { isSlide } from './timer.js';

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

export function getScores(quizId, skipQuestion = null) {
  const players = getPlayers(quizId);
  const ans = db.prepare(`SELECT player_id, SUM(COALESCE(score,0)) s FROM answers WHERE quiz_id=? AND score IS NOT NULL AND question_id IS NOT ? GROUP BY player_id`).all(quizId, skipQuestion);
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

// Wat de host van de antwoorden ziet; bij anonieme rondes alleen wie er al geantwoord heeft.
export function getHostAnswers(questionId) {
  const answers = getAnswers(questionId);
  const type = db.prepare('SELECT r.type FROM questions x JOIN rounds r ON r.id=x.round_id WHERE x.id=?').get(questionId)?.type;
  return modes[type]?.anonymous ? answers.map(a => ({ id: a.id, player_id: a.player_id })) : answers;
}

// ---------- Public state (no correct answers until revealed) ----------

const NO_ROUND = ['lobby', 'scoreboard', 'finished'];
// Straf: per veld wint de ronde van de standaard van de quiz.
function roundPenalty(settings, config) {
  const pick = (key, fallback = '') => config.penalty?.[key] || settings.penalty?.[key] || fallback;
  const wrong = pick('wrong'), allCorrect = pick('allCorrect');
  return wrong || allCorrect ? { wrong, allCorrect, wrongIcon: pick('wrongIcon', '🍻'), allCorrectIcon: pick('allCorrectIcon', '✅') } : null;
}

// Regels en straffen voor wie net is aangeschoven.
function quizRules(settings, rounds) {
  return {
    rules: String(settings.rules || '').split('\n').map(line => line.trim()).filter(Boolean),
    penalty: roundPenalty(settings, {}),
    rounds: rounds.map(r => ({
      title: r.title,
      rules: r.config.rules || modes[r.type]?.rules || [],
      penalty: r.config.penalty && !modes[r.type]?.noPenalty ? roundPenalty(settings, r.config) : null,
      loss: r.config.lossPenalty || '',
    })),
  };
}

// Wie haalde hoeveel in deze ronde, en wat komt hierna.
function roundResult(quiz, rounds, round, questions, forPlayer) {
  const mode = modes[round.type];
  const totals = new Map(db.prepare('SELECT a.player_id, SUM(COALESCE(a.score,0)) s FROM answers a JOIN questions x ON x.id=a.question_id WHERE x.round_id=? GROUP BY a.player_id').all(round.id).map(r => [r.player_id, r.s]));
  const rows = getPlayers(quiz.id).map(p => ({ player_id: p.id, name: p.name, points: totals.get(p.id) || 0 })).sort((a, b) => b.points - a.points);
  const every = quiz.settings.scoreboardEvery ?? 2;
  const nextIndex = quiz.round_idx + 1;
  const next = nextIndex >= rounds.length ? 'einde' : quiz.settings.showScoreboard !== false && every > 0 && nextIndex % every === 0 ? 'tussenstand' : 'ronde';
  const result = { next, rows: mode?.anonymous ? [] : rows, summary: mode?.summary?.({ quiz, round, questions }) || [] };
  if (!forPlayer) return result;
  const total = getScores(quiz.id).find(s => s.player_id === forPlayer);
  return { ...result, rows: result.rows.filter(r => r.player_id === forPlayer), me: { points: totals.get(forPlayer) || 0, rank: total?.rank || 0, total: total?.score || 0 } };
}

export function publicState(quiz, forPlayer = null) {
  const { rounds, round, questions, question } = currentContext(quiz);
  const revealed = ['reveal', 'round_end', 'finished'].includes(quiz.phase) || quiz.phase === 'scoreboard' && (!quiz.settings.scoreboardReturn || ['reveal', 'round_end'].includes(quiz.settings.scoreboardReturn));
  const sanitize = q => {
    if (!q) return null;
    const out = { id: q.id, idx: q.idx, payload: q.payload };
    if (revealed) out.answer = modes[round?.type]?.hideNames && q.answer.ranking ? { ...q.answer, ranking: q.answer.ranking.map(({ name, ...rest }) => rest) } : q.answer;
    else if (modes[round?.type]?.secret) out.payload = Object.fromEntries(Object.entries(q.payload).filter(([key]) => !modes[round.type].secret.includes(key)));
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
    penalty: round && !NO_ROUND.includes(quiz.phase) && !modes[round.type]?.noPenalty ? roundPenalty(quiz.settings, round.config) : null,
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
  Object.assign(state, modes[round?.type]?.state?.({ quiz, round, questions, question, state, db, forPlayer }));
  // Sommige modi publiceren de uitslag pas na de onthulling.
  const hidden = !!question && (quiz.phase === 'reveal' || quiz.phase === 'scoreboard' && quiz.settings.scoreboardReturn === 'reveal') && !!modes[round?.type]?.unpublished?.({ quiz, question });
  if (quiz.phase === 'scoreboard' && question && modes[round?.type]?.unpublished?.({ quiz, question })) state.scores = getScores(quiz.id, question.id);
  if (revealed && !hidden && question && !modes[round?.type]?.anonymous) {
    // per-vraag resultaten voor het publieksscherm
    const ans = getAnswers(question.id);
    const byPlayer = new Map(ans.map(a => [a.player_id, a]));
    const players = getPlayers(quiz.id);
    const anonymous = modes[round?.type]?.hideNames;
    state.results = players.filter(p => byPlayer.has(p.id))
      .map(p => { const a = byPlayer.get(p.id); return { ...(anonymous ? null : { player_id: p.id, name: p.name }), payload: a.payload, score: a.score }; });
    // Husselen, anders verraadt de volgorde alsnog van wie iets is.
    if (anonymous) state.results.sort((a, b) => JSON.stringify(a.payload).localeCompare(JSON.stringify(b.payload)));
    state.no_answer = anonymous ? [] : players.filter(p => !byPlayer.has(p.id)).map(p => p.name);
  }
  if (quiz.phase === 'lobby') state.quiz_rules = quizRules(quiz.settings, rounds);
  if (quiz.phase === 'round_end' && round) state.round_result = roundResult(quiz, rounds, round, questions, forPlayer);
  if (forPlayer) {
    const pl = db.prepare('SELECT * FROM players WHERE id=?').get(forPlayer);
    // De stand telt de lopende vraag pas mee na de onthulling, anders verraadt hij de uitslag.
    // Top 10 is de uitzondering: daar keurt de host elke gok zichtbaar goed of fout.
    let score = getScores(quiz.id).find(s => s.player_id === forPlayer)?.score || 0;
    if ((!revealed || hidden) && question && round?.type !== 'top10') score -= db.prepare('SELECT COALESCE(score,0) s FROM answers WHERE question_id=? AND player_id=?').get(question.id, forPlayer)?.s || 0;
    state.me = pl ? { id: pl.id, name: pl.name, timeline: J(pl.timeline, []), score } : null;
    if (question) {
      const mine = db.prepare('SELECT payload, score FROM answers WHERE question_id=? AND player_id=?').get(question.id, forPlayer);
      state.my_answer = mine ? { payload: J(mine.payload, {}), score: revealed && !hidden ? mine.score : null } : null;
      // Goed of fout, alleen bij modi met een juist antwoord en pas na de onthulling.
      const verdict = quiz.phase === 'reveal' && !hidden && !isSlide(question) && modes[round?.type]?.verdict?.({ quiz, round, question, state, forPlayer, payload: state.my_answer?.payload });
      if (verdict) {
        const good = mine?.score > 0;
        state.verdict = { good, mine: verdict.mine ?? null, right: verdict.right, penalty: good ? '' : state.penalty?.wrong || '', points: mine?.score || 0 };
      }
    }
  }
  return state;
}
