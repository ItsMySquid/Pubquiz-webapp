import { norm, required, text } from '../shared.js';
import { initializeQuestion, answer, judge, state, timeout, TURN_SECONDS } from './actions.js';

export default {
  id: 'top10', name: 'Top 10', description: 'Raad samen een top tien, om de beurt.', status: 'test', timerAllowed: false, turnSeconds: TURN_SECONDS, timeout,
  explanation: 'De groep raadt samen een top tien. Wie aan de beurt is, typt op de telefoon een antwoord en de host keurt het goed of fout. Goede antwoorden verschijnen op hun plek in de lijst. Na drie foute gokken is het voorbij.',
  guide: {
    "fill": "De titel van de lijst en de tien antwoorden in volgorde, eventueel met andere schrijfwijzen.",
    "score": "Een goed antwoord levert de punten van die plek op: plek 1 is 10 punten, plek 10 is 1 punt. Samen hebben jullie drie levens.",
    "note": "Elke beurt duurt 15 seconden. De host moet elke gok zelf goed- of afkeuren."
  },
  rules: ['Gok om de beurt; de host beoordeelt.', 'Je hebt 15 seconden. Te laat of fout kost een van de drie teamlevens.'],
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
