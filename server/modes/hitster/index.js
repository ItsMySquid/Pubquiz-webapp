import { required, text } from '../shared.js';
import { initializeRound, nextQuestionIndex, state } from './flow.js';

export default {
  id: 'hitster', name: 'Hitster', description: 'Plaats samen muziek op een tijdlijn.', status: 'test', timerAllowed: true,
  rules: ['Kies een plek op de gedeelde tijdlijn.', 'De kaart komt erbij als meer dan de helft goed kiest.'],
  initializeRound, nextQuestionIndex, state,
  onOpen: ({ question, spotify }) => spotify.playQuestion(question.answer),
  onClose: ({ spotify }) => spotify.pause(),
  validate: ({ answer: a }) => [...required(text(a.title) && text(a.artist), 'Vul titel en artiest in.'), ...required(Number.isFinite(+a.year) && +a.year > 0, 'Vul een geldig jaar in.')],
  score({ quiz, round, question, answers, db }) {
    const a = question.answer;
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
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
  },
};
