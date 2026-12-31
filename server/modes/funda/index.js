import { required, text } from '../shared.js';

export default {
  id: 'funda', name: 'Funda Taxatie', description: 'Raad de vraagprijs van een woning.', status: 'test', timerAllowed: true, final: true,
  // Bij de taxaties staan nergens namen.
  hideNames: true,
  explanation: 'De foto\'s staan op het grote scherm; op de telefoon ziet de deelnemer de kenmerken en kiest een van de vier prijzen, of vult zelf een bedrag in. Daarna zet die de taxatie vast. Bij de onthulling verschijnt de echte vraagprijs.',
  guide: {
    "fill": "Omschrijving van de woning, foto's, plaats, oppervlakte, kamers en bouwjaar. Kies daarna: vier prijzen met de juiste gemarkeerd, of alleen de juiste vraagprijs als deelnemers zelf een bedrag invullen.",
    "score": "Bij vier prijzen krijgt wie de juiste kiest de punten. Bij zelf invullen krijgt wie het dichtst zit de meeste punten.",
    "note": "Gebruik eigen foto's of foto's die je mag gebruiken."
  },
  // Alleen de meerkeuzevariant kent goed of fout; een eigen schatting is meer of minder dichtbij.
  verdict({ question, payload }) {
    const p = question.payload, a = question.answer;
    if (p.free || p.options?.length !== 4 || !p.options.every(x => +x > 0)) return null;
    const euro = i => Number.isInteger(i) ? '€ ' + Number(p.options[i]).toLocaleString('nl-NL') : null;
    return { mine: euro(payload?.choice), right: euro(+a.choice) };
  },
  rules: ['Kies de juiste vraagprijs of doe een schatting.'],
  validate: ({ payload: p, answer: a }) => [...required(text(p.title), 'Vul een omschrijving van de woning in.'), ...required(p.free ? +a.price > 0 : Number.isFinite(+a.price) || Number.isInteger(a.choice), 'Vul de juiste prijs in.')],
  check({ question, payload }) {
    const options = question.payload.options;
    if (options) return Number.isInteger(payload?.choice) && payload.choice >= 0 && payload.choice < options.length ? null : 'Kies een prijs.';
    return Number.isFinite(payload?.amount) && payload.amount >= 0 ? null : 'Vul een bedrag in.';
  },
  score({ question, answers, db }) {
    const p = question.payload, a = question.answer;
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    if (!p.free && p.options?.length === 4 && p.options.every(x => +x > 0)) {
      for (const an of answers) upd.run(+an.payload.choice === +a.choice ? p.points ?? 10 : 0, an.id);
      return;
    }
    const ranked = answers.map(an => ({ an, diff: Math.abs((+an.payload.amount || 0) - +a.price) })).sort((x, y) => x.diff - y.diff);
    const awards = p.points || [10, 8, 6, 5, 4, 3, 2, 1];
    ranked.forEach((r, i) => upd.run(r.diff === 0 ? (awards[0] || 10) + (p.exactBonus ?? 5) : (awards[i] ?? 1), r.an.id));
    db.prepare('UPDATE questions SET answer=? WHERE id=?').run(JSON.stringify({ ...a, ranking: ranked.map(r => ({ name: r.an.player_name, amount: +r.an.payload.amount, diff: r.diff })) }), question.id);
  },
};
