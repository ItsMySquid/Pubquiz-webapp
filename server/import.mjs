// Importeert quizdata.json (overschrijft quizzen met dezelfde code).
// Gebruik: node import.mjs   — draait ook automatisch bij 'npm run seed' als quizdata.json bestaat.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './db.js';
import { transaction, copyRounds, fullDesign, createGameSession } from './designs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(__dirname, 'quizdata.json');

export function importData(file_ = file) {
  if (!fs.existsSync(file_)) return false;
  const quizzes = JSON.parse(fs.readFileSync(file_, 'utf8'));
  const decode = value => typeof value === 'string' ? JSON.parse(value) : value || {};
  for (const q of quizzes) {
    const existing = db.prepare('SELECT q.*,u.role FROM quiz_designs q JOIN quiz_legacy_codes c ON c.quiz_id=q.id LEFT JOIN users u ON u.id=q.owner_id WHERE c.code=?').get(q.code);
    if (existing?.owner_id && existing.role !== 'maker') throw new Error('Een quiz van een gebruiker wordt nooit overschreven door import');
    const id = transaction(() => {
      const quizId = existing?.id || db.prepare('INSERT INTO quiz_designs (title,settings,theme) VALUES (?,?,?)').run(q.title, JSON.stringify(decode(q.settings)), JSON.stringify(decode(q.theme))).lastInsertRowid;
      db.prepare('UPDATE quiz_designs SET title=?,settings=?,theme=? WHERE id=?').run(q.title, JSON.stringify(decode(q.settings)), JSON.stringify(decode(q.theme)), quizId);
      if (!existing) db.prepare('INSERT INTO quiz_legacy_codes (quiz_id,code) VALUES (?,?)').run(quizId, q.code);
      db.prepare('DELETE FROM quiz_rounds WHERE quiz_id=?').run(quizId);
      const rounds = (q.rounds || []).map(r => ({ ...r, config: decode(r.config), questions: (r.questions || []).map(x => ({ payload: decode(x.payload), answer: decode(x.answer) })) }));
      copyRounds(rounds, 'quiz_rounds', 'quiz_questions', quizId);
      return quizId;
    });
    if (!db.prepare('SELECT 1 FROM quizzes WHERE code=?').get(q.code)) createGameSession(fullDesign(id), q.code);
  }
  console.log(`✓ ${quizzes.length} quiz(zen) geïmporteerd uit quizdata.json`);
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (!importData()) console.log('Geen quizdata.json gevonden.');
}
