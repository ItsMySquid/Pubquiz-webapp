// Exporteert alle quizzen + rondes + vragen naar quizdata.json (deelbaar via git).
// Gebruik: node export.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const quizzes = db.prepare('SELECT * FROM quizzes ORDER BY id').all().map(q => ({
  code: q.code, title: q.title, settings: q.settings,
  rounds: db.prepare('SELECT * FROM rounds WHERE quiz_id = ? ORDER BY idx').all(q.id).map(r => ({
    type: r.type, title: r.title, config: r.config,
    questions: db.prepare('SELECT * FROM questions WHERE round_id = ? ORDER BY idx').all(r.id).map(x => ({
      payload: x.payload, answer: x.answer,
    })),
  })),
}));

const file = path.join(__dirname, 'quizdata.json');
fs.writeFileSync(file, JSON.stringify(quizzes, null, 2));
console.log(`✓ ${quizzes.length} quiz(zen) geëxporteerd naar quizdata.json`);
