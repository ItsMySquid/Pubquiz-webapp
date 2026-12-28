// Importeert quizdata.json (overschrijft quizzen met dezelfde code).
// Gebruik: node import.mjs   — draait ook automatisch bij 'npm run seed' als quizdata.json bestaat.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(__dirname, 'quizdata.json');

export function importData(file_ = file) {
  if (!fs.existsSync(file_)) return false;
  const quizzes = JSON.parse(fs.readFileSync(file_, 'utf8'));
  for (const q of quizzes) {
    const existing = db.prepare('SELECT q.owner_id,u.role FROM quizzes q LEFT JOIN users u ON u.id=q.owner_id WHERE q.code=?').get(q.code);
    if (existing?.owner_id && existing.role !== 'maker') throw new Error('Een quiz van een gebruiker wordt nooit overschreven door import');
    db.prepare('DELETE FROM quizzes WHERE code = ?').run(q.code);
    const { lastInsertRowid: qid } = db.prepare(
      'INSERT INTO quizzes (code, title, status, settings) VALUES (?, ?, ?, ?)'
    ).run(q.code, q.title, 'lobby', q.settings || '{}');
    for (const r of q.rounds || []) {
      const { lastInsertRowid: rid } = db.prepare(
        'INSERT INTO rounds (quiz_id, idx, type, title, config) VALUES (?, ?, ?, ?, ?)'
      ).run(qid, (q.rounds.indexOf(r)), r.type, r.title, r.config || '{}');
      for (const [i, x] of (r.questions || []).entries()) {
        db.prepare('INSERT INTO questions (round_id, idx, payload, answer) VALUES (?, ?, ?, ?)')
          .run(rid, i, x.payload || '{}', x.answer || '{}');
      }
    }
  }
  console.log(`✓ ${quizzes.length} quiz(zen) geïmporteerd uit quizdata.json`);
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (!importData()) console.log('Geen quizdata.json gevonden.');
}
