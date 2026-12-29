import { required, text } from '../shared.js';

const published = ({ quiz, question }) => !!quiz.settings.published?.includes(question.id);

export default {
  id: 'plaat', name: 'Raad de plaat', description: 'Raad wat er op een vervaagde foto staat; de host keurt.',
  status: 'test', timerAllowed: true,
  // Een antwoord ligt vast, de host onthult zelf (ook als de tijd om is) en publiceert daarna de uitslag.
  final: true, manualReveal: true,
  // De antwoorden zweven zonder naam rond de foto.
  hideNames: true,
  verdict: ({ question, payload }) => ({ mine: payload?.text || null, right: question.answer.text }),
  explanation: 'Iedereen ziet een vervaagde foto en typt op de telefoon wat er op staat. De host keurt elk antwoord, onthult de scherpe foto en publiceert de uitslag.',
  guide: {
    fill: 'Een foto, het verwachte antwoord, hoe vaag de foto is, en eventueel punten en een timer.',
    score: 'De host keurt elk antwoord goed of af; goed levert de punten van de foto op.'
  },
  rules: ['Raad wat er op de vage foto staat.', 'De host keurt ieder antwoord goed of af.'],
  validate({ payload: p, answer: a }) {
    const errors = [
      ...required(text(a.image), 'Upload een foto.'),
      ...required(!a.image || text(p.image), 'De vage versie van de foto ontbreekt; schuif even aan de vervaging.'),
      ...required(text(a.text), 'Vul het verwachte antwoord in.'),
    ];
    if (p.points !== undefined && (!Number.isFinite(p.points) || p.points < 0)) errors.push('Punten moeten een positief getal of nul zijn.');
    return errors;
  },
  answer({ quiz, question, player, payload, db }) {
    const guess = typeof payload?.text === 'string' ? payload.text.trim() : '';
    if (!guess || guess.length > 100) return 'Typ wat je ziet, in maximaal 100 tekens.';
    const added = db.prepare('INSERT OR IGNORE INTO answers (quiz_id,question_id,player_id,payload) VALUES (?,?,?,?)').run(quiz.id, question.id, player.id, JSON.stringify({ text: guess }));
    if (!added.changes) return 'Je antwoord ligt al vast.';
  },
  score() {},
  // Zolang dit waar is, gaan uitslag en punten van deze foto niet naar de deelnemers.
  unpublished: context => !published(context),
  state(context) {
    const { question, state, db } = context;
    if (!question) return {};
    const out = { published: published(context) };
    // Na de onthulling gaan de antwoorden zonder naam mee, op alfabet; goed of fout pas na publiceren.
    if (state.question?.answer) out.answers = db.prepare('SELECT payload, score FROM answers WHERE question_id=?').all(question.id)
      .map(row => ({ text: JSON.parse(row.payload).text, good: out.published ? row.score > 0 : null })).sort((a, b) => a.text.localeCompare(b.text, 'nl'));
    return { plaat: out };
  },
  actions: {
    judge({ quiz, question, body, db }) {
      if (!question) return 'Geen foto';
      if (quiz.question_open && quiz.phase === 'question') return 'Sluit eerst de inzendingen.';
      if (typeof body?.good !== 'boolean') return 'Kies goedkeuren of afkeuren.';
      const points = body.good ? question.payload.points ?? 10 : 0;
      const changed = db.prepare('UPDATE answers SET score=? WHERE id=? AND question_id=?').run(points, body.answer_id, question.id);
      if (!changed.changes) return 'Deze inzending hoort niet bij deze foto.';
    },
    publish({ quiz, question, db, setQ }) {
      if (!question || quiz.phase !== 'reveal') return 'Onthul eerst de foto.';
      if (db.prepare('SELECT 1 FROM answers WHERE question_id=? AND score IS NULL').get(question.id)) return 'Beoordeel eerst alle inzendingen.';
      quiz.settings.published = [...new Set([...(quiz.settings.published || []), question.id])];
      setQ(quiz, { settings: JSON.stringify(quiz.settings) });
    },
  },
};
