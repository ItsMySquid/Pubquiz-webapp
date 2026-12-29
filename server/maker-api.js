// Beheer voor makers: modules beoordelen en de gedeelde quizzen uit quizdata.json openen.
import fs from 'node:fs';
import db from './db.js';
import { requireUser, requireMaker } from './auth.js';
import { modes } from './modes/index.js';
import { reviewOf, saveReview } from './mode-review.js';
import { fullDesign } from './designs.js';
import { importData } from './import.mjs';

const dataFile = new URL('quizdata.json', import.meta.url);
const canImport = () => fs.existsSync(dataFile) && JSON.parse(fs.readFileSync(dataFile, 'utf8'))
  .every(quiz => !db.prepare('SELECT 1 FROM quiz_legacy_codes WHERE code=?').get(quiz.code));

export function registerMakerApi(app) {
  app.use('/api/maker', requireUser, requireMaker);
  app.get('/api/maker/overview', (_req, res) => {
    const usage = db.prepare('SELECT COUNT(DISTINCT quiz_id) n FROM quiz_rounds WHERE type=?');
    res.json({
      modes: Object.values(modes).map(mode => ({ id: mode.id, name: mode.name, description: mode.description, explanation: mode.explanation, guide: mode.guide, rules: mode.rules, timerAllowed: mode.timerAllowed, usage: usage.get(mode.id).n, ...reviewOf(mode) })),
      shared: db.prepare('SELECT id FROM quiz_designs WHERE owner_id IS NULL ORDER BY id').all().map(({ id }) => {
        const quiz = fullDesign(id);
        return { id, title: quiz.title, rounds: quiz.rounds.map(r => ({ type: r.type, title: r.title, count: r.questions.filter(q => !q.payload.starter && q.payload.kind !== 'slide').length })) };
      }),
      canImport: canImport(),
    });
  });
  app.put('/api/maker/modes/:id', (req, res) => {
    if (!Object.hasOwn(modes, req.params.id)) return res.status(404).json({ error: 'Onbekende spelmodus' });
    const { active, approved, note = '' } = req.body || {};
    if (typeof active !== 'boolean' || typeof approved !== 'boolean' || typeof note !== 'string') return res.status(400).json({ error: 'Ongeldige beoordeling' });
    saveReview(req.params.id, { active, approved, note: note.slice(0, 1000) }, req.user.id);
    res.json({ ok: true });
  });
  app.post('/api/maker/shared/import', (_req, res) => {
    if (!canImport()) return res.status(409).json({ error: 'De gedeelde quiz staat er al; opnieuw importeren zou wijzigingen overschrijven' });
    importData();
    res.json({ ok: true });
  });
}
