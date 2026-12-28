import { norm, required, text } from '../shared.js';

export default {
  id: 'quotes', name: 'Quotes', description: 'Raad van wie een uitspraak is.', status: 'test', timerAllowed: true,
  rules: ['Kies de juiste afzender van de quote.'],
  validate: ({ payload: p, answer: a }) => [...required(text(p.quote), 'Vul de quote in.'), ...required(text(a.sender), 'Vul de juiste afzender in.')],
  score({ question, answers, db }) {
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    for (const an of answers) upd.run(norm(an.payload.sender) === norm(question.answer.sender) ? question.payload.points ?? 10 : 0, an.id);
  },
};
