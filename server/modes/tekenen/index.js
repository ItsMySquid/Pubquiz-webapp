import { required, text } from '../shared.js';

export default {
  id: 'tekenen', name: 'Tekenronde', description: 'Deelnemers tekenen iets op hun telefoon; de host beoordeelt.',
  status: 'test', timerAllowed: true,
  explanation: 'Iedereen tekent de opdracht op de telefoon. Bij de onthulling staan alle tekeningen op het grote scherm; de host keurt per tekening goed of fout.',
  guide: {
    fill: 'De tekenopdracht (bijvoorbeeld "Teken een tractor") en eventueel punten.',
    score: 'De host keurt elke tekening goed of fout; goed levert de punten van de vraag op.'
  },
  rules: ['Teken de opdracht zo goed mogelijk op je telefoon.', 'De host beoordeelt alle tekeningen.'],
  validate: ({ payload: p }) => required(text(p.text), 'Vul de tekenopdracht in.'),
  // geen auto-score: tekeningen blijven 'nog te beoordelen' tot de host ze keurt
  score() {},
  actions: {
    // body: { player_id, verdict: 'good' | 'bad' }  → punten van de vraag of 0
    award({ question, body, db }) {
      if (!question) return 'Geen actieve vraag';
      const pts = body.verdict === 'good' ? (question.payload.points ?? 10) : 0;
      const r = db.prepare('UPDATE answers SET score=? WHERE question_id=? AND player_id=?').run(pts, question.id, body.player_id);
      return r.changes ? undefined : 'Geen tekening van deze speler';
    },
  },
};
