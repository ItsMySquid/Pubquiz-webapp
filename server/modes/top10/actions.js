import { exact, norm } from '../shared.js';

export const TURN_SECONDS = 15;
const clock = () => ({ question_ts: Date.now(), question_deadline: Date.now() + TURN_SECONDS * 1000 });
// Volgende beurt; wie niet meer meedoet wordt overgeslagen.
function pass(g, alive) {
  for (let step = 0; step < g.order.length; step++) {
    g.turn = (g.turn + 1) % g.order.length;
    if (alive.has(g.order[g.turn])) break;
  }
  g.n += 1;
}
const alive = (db, quizId) => new Set(db.prepare('SELECT id FROM players WHERE quiz_id=?').all(quizId).map(p => p.id));

// Te laat: een leven eraf en direct door.
export function timeout({ quiz, db, setQ }) {
  const g = quiz.settings.top10;
  if (!g || g.done || g.pending) return setQ(quiz, { question_deadline: 0 });
  const name = db.prepare('SELECT name FROM players WHERE id=?').get(g.order[g.turn])?.name;
  if (name) {
    g.lives = Math.max(0, g.lives - 1);
    g.last = { guess: '', hit: null, by: name, late: true };
  }
  if (g.lives <= 0) { g.won = false; g.done = true; } else pass(g, alive(db, quiz.id));
  setQ(quiz, { settings: JSON.stringify(quiz.settings), ...(g.done ? { question_open: 0, question_deadline: 0 } : clock()) });
}

// Top 10: beurtspel — volgorde = huidige ranglijst (eenmalig vastgelegd), 3 levens pp
export function initializeQuestion({ quiz, db, getScores, getPlayers, setQ }) {
  const s = quiz.settings;
  if (!s.top10_order) {
    const ranked = getScores(quiz.id).map(x => x.player_id);
    const all = getPlayers(quiz.id).map(p => p.id);
    s.top10_order = [...ranked, ...all.filter(id => !ranked.includes(id))];
  }
  // gedeelde teamlevens: 3 foute gokken = verloren; beurt roteert over de ranglijst
  s.top10 = { order: s.top10_order, lives: 3, turn: 0, n: 1, found: [], won: null, done: false, last: null };
  setQ(quiz, { settings: JSON.stringify(s) });
}

// ----- Top 10: beurtgebaseerd -----
export function answer(context) {
  const { quiz, player, payload, question, db, setQ } = context;
  const s = quiz.settings, g = s.top10;
  if (!g || g.done) return 'Ronde afgelopen';
  if (g.order[g.turn] !== player.id) return 'Niet jouw beurt';
  if (payload?.turn !== undefined && payload.turn !== g.n) return 'Die beurt is voorbij';
  const guess = String(payload?.guess ?? '').trim().slice(0, 2000);
  if (!guess) return 'Leeg antwoord';
  if (g.pending) return 'Host beoordeelt nog een gok';
  const same = text => norm(text) === norm(guess);
  const prev = db.prepare('SELECT payload FROM answers WHERE question_id=? AND player_id=?').get(question.id, player.id);
  if (prev && (JSON.parse(prev.payload).guesses || []).some(same)) return 'Die heb je al geprobeerd';
  const item = (question.answer?.items || []).find(i => exact(guess, [i.text, ...(i.aliases || [])]));
  if (g.found.some(f => same(f.text) || f.rank === item?.rank)) return 'Die staat al op het bord';
  // gok gaat naar de host voor beoordeling
  g.pending = { player_id: player.id, name: player.name, guess };
  setQ(quiz, { settings: JSON.stringify(s), question_deadline: 0 });
  // Klopt de gok precies, dan hoeft de host niets te doen.
  if (item) judge({ ...context, body: { action: 'approve', rank: item.rank } });
}

// Top 10: host beoordeelt een gok — goed = kies plek, fout = leven kwijt
export function judge({ quiz: q, question, body, db, setQ }) {
  const g = q.settings.top10;
  if (!g?.pending) return 'Geen open gok';
  if (!question) return 'Geen actieve top10-vraag';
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
  if (body.action === 'approve') {
    const rank = +body.rank;
    if (!Number.isInteger(rank) || rank < 1 || rank > count) return 'Ongeldige plek';
    if (g.found.some(f => f.rank === rank)) return `Plek ${rank} is al bezet`;
    const scheme = question.payload.pointsScheme || q.settings.top10Points || [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
    g.found.push({ rank, text: guess });
    g.last = { guess, hit: `#${rank}`, by: name };
    record(scheme[rank - 1] ?? 0);
    if (g.found.length >= count) { g.won = true; g.done = true; }
    else pass(g, alive(db, q.id));
  } else if (body.action === 'reject') {
    g.lives = Math.max(0, g.lives - 1);
    g.last = { guess, hit: null, by: name };
    record(0);
    if (g.lives <= 0) { g.won = false; g.done = true; }
    else pass(g, alive(db, q.id));
  } else return 'Ongeldige beoordeling';
  g.pending = null;
  setQ(q, g.done ? { question_open: 0, question_deadline: 0 } : clock());
  setQ(q, { settings: JSON.stringify(q.settings) });
}

export function state({ quiz, state }) {
  const g = quiz.settings.top10;
  if (!g) return {};
  return { top10: { order: g.order.map(id => ({ id, name: state.players.find(p => p.id === id)?.name || '?' })), turn_player_id: g.order[g.turn], turn_no: g.n, lives: g.lives, found: g.found, won: g.won, done: g.done, last: g.last, pending: g.pending || null, found_items: g.found } };
}
