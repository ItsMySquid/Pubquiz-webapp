import { norm, required, text } from '../shared.js';

export default {
  id: 'quotes',

  hideNames: true, name: 'Quotes', description: 'Raad van wie een uitspraak is.', status: 'test', timerAllowed: true, final: true,
  explanation: 'De uitspraak staat op het scherm. De deelnemer tikt op de telefoon aan wie het volgens hem of haar gezegd heeft. Bij de onthulling zie je de juiste naam.',
  guide: {
    "fill": "De uitspraak, eventueel een datum of afbeelding, vier namen en welke de juiste afzender is, of alleen de juiste naam als deelnemers die zelf typen.",
    "score": "De juiste afzender levert de punten van de vraag op."
  },
  verdict: ({ question, payload }) => ({ mine: payload?.sender || null, right: question.answer.sender }),
  rules: ['Kies de juiste afzender van de quote.'],
  validate: ({ payload: p, answer: a }) => [...required(text(p.quote), 'Vul de quote in.'), ...required(text(a.sender), 'Vul de juiste afzender in.')],
  check({ payload }) {
    return typeof payload?.sender === 'string' && payload.sender.trim() && payload.sender.length <= 100 ? null : 'Kies een naam.';
  },
  score({ question, answers, db }) {
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    for (const an of answers) upd.run(norm(an.payload.sender) === norm(question.answer.sender) ? question.payload.points ?? 10 : 0, an.id);
  },
};
