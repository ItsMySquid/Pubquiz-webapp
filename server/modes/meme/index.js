import { required, text } from '../shared.js';

const getCaptions = (db, questionId) =>
  db.prepare('SELECT a.player_id, a.payload, p.name FROM answers a JOIN players p ON p.id=a.player_id WHERE a.question_id=? ORDER BY a.id')
    .all(questionId).map(r => ({ player_id: r.player_id, name: r.name, caption: JSON.parse(r.payload || '{}').caption || '' }));

export default {
  id: 'meme', name: 'Meme ronde', description: 'Bedenk een caption bij een foto; de groep stemt op de grappigste.',
  status: 'test', timerAllowed: true,
  explanation: 'Deelnemers zien een meme-foto en bedenken binnen de tijd een caption. De host loopt daarna alle captions af op het grote scherm; daarna stemt iedereen op de grappigste en de host kiest de winnaar.',
  guide: {
    fill: 'Een meme-foto en eventueel punten.',
    score: 'De host loopt de captions af, daarna stemt de groep. De host kiest de winnaar aan — die krijgt de punten.',
  },
  rules: ['Bedenk binnen de tijd een caption bij de foto.', 'Daarna stem je op de grappigste caption.', 'De winnaar krijgt de punten!'],
  validate: ({ payload: p }) => required(text(p.image), 'Voeg een meme-foto toe.'),

  initializeQuestion({ quiz, setQ }) {
    quiz.settings.meme = { stage: 'caption', idx: 0, votes: {}, winner: null };
    setQ(quiz, { settings: JSON.stringify(quiz.settings) });
  },

  // stemmen gebeurt ná sluiten van de captionfase (via lateAnswer)
  lateAnswer({ quiz, player, payload, setQ }) {
    const m = quiz.settings.meme;
    if (!m || m.stage !== 'vote') return 'Stemmen is gesloten';
    const i = +payload?.vote;
    if (!Number.isInteger(i) || i < 0) return 'Ongeldige stem';
    m.votes[player.id] = i;
    setQ(quiz, { settings: JSON.stringify(quiz.settings) });
  },

  score() {},

  state({ quiz, question, db }) {
    const m = quiz.settings.meme;
    if (!m || !question) return {};
    const captions = m.stage === 'caption' ? [] : getCaptions(db, question.id);
    const tally = {};
    for (const v of Object.values(m.votes || {})) tally[v] = (tally[v] || 0) + 1;
    return { meme: { stage: m.stage, idx: m.idx, captions, voters: Object.keys(m.votes || {}).map(Number), tally, winner: m.winner } };
  },

  actions: {
    // host loopt de captions door: body {idx} of {dir}
    review({ quiz, body, setQ, db, question }) {
      const m = quiz.settings.meme;
      if (!m || !question) return 'Geen meme-vraag';
      const total = getCaptions(db, question.id).length;
      m.stage = 'review';
      m.idx = Math.min(Math.max(body.idx !== undefined ? +body.idx : m.idx + (body.dir || 1), 0), Math.max(0, total - 1));
      setQ(quiz, { settings: JSON.stringify(quiz.settings) });
    },
    openvote({ quiz, setQ }) {
      const m = quiz.settings.meme;
      if (!m) return 'Geen meme-vraag';
      m.stage = 'vote';
      setQ(quiz, { settings: JSON.stringify(quiz.settings) });
    },
    // host kiest de winnaar: body {idx} — auteur van die caption krijgt de punten
    pick({ quiz, question, body, db, setQ }) {
      const m = quiz.settings.meme;
      if (!m || !question) return 'Geen meme-vraag';
      const captions = getCaptions(db, question.id);
      const idx = +body.idx;
      const win = captions[idx];
      if (!win) return 'Ongeldige caption';
      const pts = question.payload.points ?? 10;
      const upd = db.prepare('UPDATE answers SET score=? WHERE question_id=? AND player_id=?');
      for (const c of captions) upd.run(c.player_id === win.player_id ? pts : 0, question.id, c.player_id);
      m.stage = 'done'; m.winner = idx;
      setQ(quiz, { settings: JSON.stringify(quiz.settings) });
    },
  },
};
