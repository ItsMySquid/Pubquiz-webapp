import { required } from '../shared.js';

export default {
  id: 'moments', name: 'Momenten', description: 'Stem op het beste moment.', status: 'test', timerAllowed: true,
  // Anoniem: niemand krijgt te zien wie wat koos. Zonder goed of fout is er ook geen straf.
  anonymous: true, noPenalty: true,
  explanation: 'De deelnemer ziet een paar momenten en stemt op de telefoon op de favoriet. De stemming is anoniem en het moment met de meeste stemmen wint.',
  guide: {
    "fill": "Een categorie en minstens twee momenten, elk met titel, omschrijving, betrokken personen en eventueel een afbeelding.",
    "score": "Geen punten: de stemming bepaalt alleen welk moment wint."
  },
  summary({ questions }) {
    return questions.flatMap(q => (q.answer.winners || []).map(i => q.payload.nominees?.[i]?.title).filter(Boolean));
  },
  rules: ['Stem anoniem op je favoriete moment.', 'Het moment met de meeste stemmen wint.'],
  validate: ({ payload: p }) => required(Array.isArray(p.nominees) && p.nominees.filter(n => n?.title?.trim()).length >= 2, 'Voeg minstens twee momenten met een titel toe.'),
  answer({ quiz, question, player, payload, db }) {
    const choice = payload?.choice;
    if (!Number.isInteger(choice) || !question?.payload.nominees?.[choice]) return 'Kies een moment.';
    const added = db.prepare('INSERT OR IGNORE INTO answers (quiz_id,question_id,player_id,payload) VALUES (?,?,?,?)').run(quiz.id, question.id, player.id, JSON.stringify({ choice }));
    if (!added.changes) return 'Je stem ligt al vast.';
  },
  score({ question, answers, db }) {
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    const votes = {};
    for (const an of answers) { const c = an.payload.choice; votes[c] = (votes[c] || 0) + 1; upd.run(0, an.id); }
    // Bij gelijkspel delen alle momenten met de meeste stemmen de winst.
    const max = Math.max(0, ...Object.values(votes));
    const winners = max ? Object.keys(votes).map(Number).filter(c => votes[c] === max) : [];
    db.prepare('UPDATE questions SET answer=? WHERE id=?').run(JSON.stringify({ ...question.answer, votes, winners, winner: winners[0] ?? null }), question.id);
  },
};
