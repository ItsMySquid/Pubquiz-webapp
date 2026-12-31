import { norm, text } from '../shared.js';

export default {
  id: 'general',

  hideNames: true, name: 'Algemene kennis', description: 'Meerkeuze, waar of niet waar en open vragen.',
  status: 'beschikbaar', timerAllowed: true, final: true,
  explanation: 'De vraag staat op het grote scherm en op de telefoon. De deelnemer kiest een antwoord, of typt het bij een open vraag, en zet het vast voordat de tijd om is. Als de host het antwoord onthult, ziet de deelnemer de punten.',
  guide: {
    "fill": "Vraagtekst, vraagsoort (meerkeuze met 2 tot 6 opties, waar of niet waar, of open vraag), het juiste antwoord en eventueel punten, afbeelding of video.",
    "score": "Een goed antwoord levert de punten van de vraag op. Bij een open vraag telt alleen het ingevulde antwoord, hoofdletters maken niet uit."
  },
  verdict({ question, payload }) {
    const p = question.payload, label = i => Number.isInteger(i) ? `${'ABCDEF'[i]}. ${p.options?.[i] ?? ''}` : null;
    return ['mc', 'boolean'].includes(p.kind) ? { mine: label(payload?.choice), right: label(question.answer.choice) } : { mine: payload?.text || null, right: question.answer.text };
  },
  rules: ['Beantwoord de vraag binnen de ingestelde tijd.', 'Een goed antwoord levert de ingestelde punten op.'],
  validate({ payload: p, answer: a }) {
    const errors = [];
    if (!text(p.text)) errors.push('Vul de vraagtekst in.');
    if (!['mc', 'boolean', 'open'].includes(p.kind)) errors.push('Kies een vraagsoort.');
    if (['mc', 'boolean'].includes(p.kind)) {
      if (!Array.isArray(p.options) || p.options.length < 2 || p.options.length > 6 || p.options.some(x => !text(x))) errors.push('Vul 2 tot 6 antwoordopties in.');
      if (!Number.isInteger(a.choice) || a.choice < 0 || a.choice >= (p.options?.length || 0)) errors.push('Kies het juiste antwoord.');
      if (p.kind === 'boolean' && p.options?.length !== 2) errors.push('Waar of niet waar heeft twee opties.');
    } else if (!text(a.text)) errors.push('Vul het juiste antwoord in.');
    if (p.points !== undefined && (!Number.isFinite(p.points) || p.points < 0)) errors.push('Punten moeten een positief getal of nul zijn.');
    return errors;
  },
  // Wat niet kan bestaan, mag ook je antwoord niet vastzetten.
  check({ question, payload }) {
    const p = question.payload;
    if (['mc', 'boolean'].includes(p.kind)) return Number.isInteger(payload?.choice) && payload.choice >= 0 && payload.choice < (p.options?.length || 2) ? null : 'Kies een antwoord.';
    return typeof payload?.text === 'string' && payload.text.trim() && payload.text.length <= 200 ? null : 'Typ een antwoord.';
  },
  score({ question, answers, db }) {
    const p = question.payload, a = question.answer;
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    for (const an of answers) {
      let score = an.score;
      if (score === null || score === undefined) {
        const correct = ['mc', 'boolean'].includes(p.kind) ? an.payload.choice === a.choice : [a.text, ...(a.aliases || [])].map(norm).includes(norm(an.payload.text));
        score = correct ? p.points ?? 10 : 0;
      }
      upd.run(score, an.id);
    }
  },
};
