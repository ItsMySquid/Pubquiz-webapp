import db from './db.js';

export const ROUND_TYPES = ['general', 'funda', 'hitster', 'quotes', 'moments', 'top10'];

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

const norm = s => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9à-ÿ ]/gi, '').replace(/\s+/g, ' ');

export function scoreQuestion(quiz, round, question) {
  const settings = quiz.settings;
  const answers = getAnswers(question.id);
  const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
  const p = question.payload, a = question.answer;

  if (round.type === 'general') {
    const pts = p.points ?? 10;
    for (const an of answers) {
      let s = an.score;
      if (s === null || s === undefined) {
        if (p.kind === 'mc') s = an.payload.choice === a.choice ? pts : 0;
        else {
          const accepted = [a.text, ...(a.aliases || [])].map(norm);
          s = accepted.includes(norm(an.payload.text)) ? pts : 0;
        }
      }
      upd.run(s, an.id);
    }
  }

  if (round.type === 'funda' && Array.isArray(p.options) && p.options.length === 4) {
    const pts = p.points ?? 10;
    for (const an of answers) upd.run(+an.payload.choice === +a.choice ? pts : 0, an.id);
  } else if (round.type === 'funda') {
    const target = +a.price;
    const ranked = answers
      .map(an => ({ an, diff: Math.abs((+an.payload.amount || 0) - target) }))
      .sort((x, y) => x.diff - y.diff);
    const awards = p.points || [10, 8, 6, 5, 4, 3, 2, 1];
    ranked.forEach((r, i) => upd.run(r.diff === 0 ? (awards[0] || 10) + (p.exactBonus ?? 5) : (awards[i] ?? 1), r.an.id));
    db.prepare('UPDATE questions SET answer=? WHERE id=?')
      .run(JSON.stringify({ ...a, ranking: ranked.map(r => ({ name: r.an.player_name, amount: +r.an.payload.amount, diff: r.diff })) }), question.id);
  }

  if (round.type === 'hitster') {
    // coöperatief: één gedeelde tijdlijn; kaart komt erbij zodra iemand 'm goed plaatst
    const pts = round.config.pointsPerCorrect ?? quiz.settings.hitsterPoints ?? 1;
    const tl = [...(round.config.timeline || [])];
    const target = round.config.target ?? 10;
    const totalPlayers = db.prepare('SELECT COUNT(*) c FROM players WHERE quiz_id=?').get(quiz.id).c;
    let correct = 0, insertAt = null;
    for (const an of answers) {
      const pos = an.payload.position;
      const year = +a.year;
      const ok = tl.slice(0, pos).every(t => t.year <= year) && tl.slice(pos).every(t => t.year >= year);
      upd.run(ok ? pts : 0, an.id);
      if (ok) { correct++; if (insertAt === null) insertAt = pos; }
    }
    // kaartje erbij alleen als de meerderheid goed zat: goed > fout + niet ingevuld
    const wrong = answers.length - correct + (totalPlayers - answers.length);
    if (insertAt !== null && correct > wrong) {
      tl.splice(insertAt, 0, { title: a.title, artist: a.artist, year: +a.year, image: a.image });
      const cfg = { ...round.config, timeline: tl };
      if (tl.length >= target) cfg.won = true;
      db.prepare('UPDATE rounds SET config=? WHERE id=?').run(JSON.stringify(cfg), round.id);
    }
  }

  if (round.type === 'quotes') {
    const pts = p.points ?? 10;
    for (const an of answers) upd.run(norm(an.payload.sender) === norm(a.sender) ? pts : 0, an.id);
  }

  if (round.type === 'moments') {
    // votes: winner gets no quiz points by default; award nominee owner bonus optionally
    const votes = {};
    for (const an of answers) { const c = an.payload.choice; votes[c] = (votes[c] || 0) + 1; upd.run(0, an.id); }
    let win = null, max = -1;
    for (const [c, n] of Object.entries(votes)) if (n > max) { max = n; win = +c; }
    db.prepare('UPDATE questions SET answer=? WHERE id=?')
      .run(JSON.stringify({ ...a, votes, winner: win }), question.id);
  }

  if (round.type === 'top10' && quiz.settings.top10) {
    // beurtspel: scores zijn al incrementeel toegekend
  } else if (round.type === 'top10') {
    const items = (a.items || []).map(it => ({ ...it, _n: [it.text, ...(it.aliases || [])].map(norm) }));
    const scheme = p.pointsScheme || quiz.settings.top10Points || [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
    for (const an of answers) {
      const guesses = (an.payload.guesses || []).map(norm).filter(Boolean);
      const used = new Set(); let s = 0;
      for (const g of guesses) {
        const hit = items.findIndex((it, i) => !used.has(i) && it._n.includes(g));
        if (hit >= 0) { used.add(hit); s += scheme[items[hit].rank - 1] ?? 0; }
      }
      upd.run(s, an.id);
    }
  }
}

// ---------- Public state (no correct answers until revealed) ----------

export function publicState(quiz, forPlayer = null) {
  const { rounds, round, questions, question } = currentContext(quiz);
  const revealed = quiz.phase === 'reveal' || quiz.phase === 'round_end' || quiz.phase === 'scoreboard' || quiz.phase === 'finished';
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
    theme: quiz.settings.theme || {},
    team_mode: quiz.settings.teamMode || 'teams',
    round: round ? { id: round.id, type: round.type, title: round.title, config: round.config } : null,
    question: sanitize(question),
    question_count: questions.filter(q => q.payload.kind !== 'slide').length,
    question_num: questions.slice(0, quiz.question_idx + 1).filter(q => q.payload.kind !== 'slide' && !q.payload.starter).length,
    round_count: rounds.length,
    players: getPlayers(quiz.id),
    scores: ['scoreboard', 'finished'].includes(quiz.phase) ? getScores(quiz.id) : [],
    answer_count: question ? db.prepare('SELECT COUNT(*) c FROM answers WHERE question_id=?').get(question.id).c : 0,
  };
  if (round?.type === 'hitster') {
    // coöperatieve gedeelde tijdlijn + winstatus
    const playable = questions.filter(x => !x.payload.starter && x.payload.kind !== 'slide');
    state.timeline = round.config.timeline || [];
    state.hitster_won = !!round.config.won;
    state.hitster_target = round.config.target ?? 10;
    state.question_count = playable.length;
    if (question) state.question_num = playable.findIndex(x => x.id === question.id) + 1;
  }
  if (revealed && question) {
    // per-vraag resultaten voor het publieksscherm
    const ans = getAnswers(question.id);
    const byPlayer = new Map(ans.map(a => [a.player_id, a]));
    const players = getPlayers(quiz.id);
    state.results = players.filter(p => byPlayer.has(p.id))
      .map(p => { const a = byPlayer.get(p.id); return { name: p.name, payload: a.payload, score: a.score }; });
    state.no_answer = players.filter(p => !byPlayer.has(p.id)).map(p => p.name);
  }
  if (round?.type === 'top10' && quiz.settings.top10) {
    const g = quiz.settings.top10;
    const items = question?.answer?.items || [];
    state.top10 = {
      order: g.order.map(pid => ({ id: pid, name: state.players.find(pl => pl.id === pid)?.name || '?' })),
      turn_player_id: g.order[g.turn], lives: g.lives, found: g.found, won: g.won, done: g.done, last: g.last, pending: g.pending || null,
      found_items: g.found,
    };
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
