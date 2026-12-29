import { required } from '../shared.js';

export default {
  id: 'moments', name: 'Momenten', description: 'Stem op het beste moment.', status: 'test', timerAllowed: true,
  explanation: 'De deelnemer ziet een paar momenten en stemt op de telefoon op de favoriet. De stemming is anoniem en het moment met de meeste stemmen wint.',
  guide: {
    "fill": "Een categorie en minstens twee momenten, elk met titel, omschrijving, betrokken personen en eventueel een afbeelding.",
    "score": "Geen punten: de stemming bepaalt alleen welk moment wint."
  },
  rules: ['Stem op je favoriete moment.'],
  validate: ({ payload: p }) => required(Array.isArray(p.nominees) && p.nominees.length >= 2, 'Voeg minstens twee momenten toe.'),
  score({ question, answers, db }) {
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    // votes: winner gets no quiz points by default; award nominee owner bonus optionally
    const votes = {};
    for (const an of answers) { const c = an.payload.choice; votes[c] = (votes[c] || 0) + 1; upd.run(0, an.id); }
    let win = null, max = -1;
    for (const [c, n] of Object.entries(votes)) if (n > max) { max = n; win = +c; }
    db.prepare('UPDATE questions SET answer=? WHERE id=?').run(JSON.stringify({ ...question.answer, votes, winner: win }), question.id);
  },
};
