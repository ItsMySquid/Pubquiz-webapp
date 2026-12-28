import { norm, required, text } from '../shared.js';
import { initializeQuestion, answer, judge, state } from './actions.js';

export default {
  id: 'top10', name: 'Top 10', description: 'Raad samen een top tien, om de beurt.', status: 'test', timerAllowed: false,
  rules: ['Gok om de beurt; de host beoordeelt.', 'Drie foute gokken kosten de drie gedeelde teamlevens.'],
  initializeQuestion, answer, state, actions: { judge },
  validate: ({ payload: p, answer: a }) => [...required(text(p.title), 'Vul de titel van de lijst in.'), ...required(Array.isArray(a.items) && a.items.length > 0 && a.items.every(x => text(x.text)), 'Vul de antwoorden van de lijst in.')],
  score({ quiz, question, answers, db }) {
    if (quiz.settings.top10) {
      // beurtspel: scores zijn al incrementeel toegekend
      return;
    }
    const a = question.answer, p = question.payload;
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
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
  },
};
