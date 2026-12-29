import { required, text } from '../shared.js';

export default {
  id: 'funda', name: 'Funda Taxatie', description: 'Raad de vraagprijs van een woning.', status: 'test', timerAllowed: true,
  explanation: 'De deelnemer ziet de woning met plaats, oppervlakte en bouwjaar en tikt op de telefoon een van de vier prijzen aan. Bij de onthulling verschijnt de echte vraagprijs.',
  guide: {
    "fill": "Omschrijving van de woning, foto's, plaats, oppervlakte en bouwjaar, vier prijzen en welke de juiste is.",
    "score": "Wie de juiste prijs kiest, krijgt de punten.",
    "note": "Gebruik eigen foto's of foto's die je mag gebruiken."
  },
  rules: ['Kies de juiste vraagprijs of doe een schatting.'],
  validate: ({ payload: p, answer: a }) => [...required(text(p.title), 'Vul een omschrijving van de woning in.'), ...required(Number.isFinite(+a.price) || Number.isInteger(a.choice), 'Vul de juiste prijs in.')],
  score({ question, answers, db }) {
    const p = question.payload, a = question.answer;
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    if (Array.isArray(p.options) && p.options.length === 4) {
      for (const an of answers) upd.run(+an.payload.choice === +a.choice ? p.points ?? 10 : 0, an.id);
      return;
    }
    const ranked = answers.map(an => ({ an, diff: Math.abs((+an.payload.amount || 0) - +a.price) })).sort((x, y) => x.diff - y.diff);
    const awards = p.points || [10, 8, 6, 5, 4, 3, 2, 1];
    ranked.forEach((r, i) => upd.run(r.diff === 0 ? (awards[0] || 10) + (p.exactBonus ?? 5) : (awards[i] ?? 1), r.an.id));
    db.prepare('UPDATE questions SET answer=? WHERE id=?').run(JSON.stringify({ ...a, ranking: ranked.map(r => ({ name: r.an.player_name, amount: +r.an.payload.amount, diff: r.diff })) }), question.id);
  },
};
