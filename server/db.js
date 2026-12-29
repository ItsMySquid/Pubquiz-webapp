import './env.js';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || __dirname;
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'pubquiz.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec('CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
function migrate(version, up) {
  if (db.prepare('SELECT 1 FROM migrations WHERE version=?').get(version)) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    up();
    db.prepare('INSERT INTO migrations (version) VALUES (?)').run(version);
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

migrate(1, () => {
db.exec(`
CREATE TABLE IF NOT EXISTS quizzes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',       -- draft | lobby | live | finished
  phase TEXT NOT NULL DEFAULT 'lobby',        -- lobby | round_intro | question | reveal | round_end | scoreboard | finished
  round_idx INTEGER NOT NULL DEFAULT 0,
  question_idx INTEGER NOT NULL DEFAULT 0,
  question_open INTEGER NOT NULL DEFAULT 0,
  settings TEXT NOT NULL DEFAULT '{}',        -- JSON: scoreboardEvery, hitsterRules, top10Points...
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  type TEXT NOT NULL,                          -- general | funda | hitster | quotes | moments | top10
  title TEXT NOT NULL,
  config TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',          -- question data (type-specific)
  answer TEXT NOT NULL DEFAULT '{}'            -- correct answer data
);
CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  timeline TEXT NOT NULL DEFAULT '[]',         -- hitster timeline JSON
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  payload TEXT NOT NULL DEFAULT '{}',
  score REAL,
  UNIQUE(question_id, player_id)
);
CREATE TABLE IF NOT EXISTS adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  points REAL NOT NULL,
  reason TEXT DEFAULT ''
);
`);
try { db.exec('ALTER TABLE quizzes ADD COLUMN question_ts INTEGER NOT NULL DEFAULT 0'); } catch { /* kolom bestaat al */ }
});

migrate(2, () => db.exec(`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'gebruiker' CHECK(role IN ('gebruiker','maker')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX auth_sessions_user ON auth_sessions(user_id);
  ALTER TABLE quizzes ADD COLUMN owner_id INTEGER REFERENCES users(id);
  CREATE INDEX quizzes_owner ON quizzes(owner_id);
`));

migrate(3, () => db.exec(`
  CREATE TABLE quiz_designs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER REFERENCES users(id),
    title TEXT NOT NULL,
    settings TEXT NOT NULL DEFAULT '{}',
    theme TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE quiz_rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL REFERENCES quiz_designs(id) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    config TEXT NOT NULL DEFAULT '{}'
  );
  CREATE TABLE quiz_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL REFERENCES quiz_rounds(id) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    payload TEXT NOT NULL DEFAULT '{}',
    answer TEXT NOT NULL DEFAULT '{}'
  );
  CREATE TABLE quiz_legacy_codes (
    quiz_id INTEGER PRIMARY KEY REFERENCES quiz_designs(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE
  );
  INSERT INTO quiz_designs (id,owner_id,title,settings,created_at) SELECT id,owner_id,title,settings,created_at FROM quizzes;
  INSERT INTO quiz_rounds SELECT * FROM rounds;
  INSERT INTO quiz_questions SELECT * FROM questions;
  INSERT INTO quiz_legacy_codes SELECT id,code FROM quizzes;
  ALTER TABLE quizzes ADD COLUMN design_id INTEGER REFERENCES quiz_designs(id) ON DELETE CASCADE;
  ALTER TABLE quizzes ADD COLUMN question_deadline INTEGER NOT NULL DEFAULT 0;
  UPDATE quizzes SET design_id=id;
  CREATE INDEX sessions_design ON quizzes(design_id);
`));

migrate(4, () => db.exec(`
  CREATE TABLE mode_reviews (
    mode_id TEXT PRIMARY KEY,
    active INTEGER NOT NULL,
    approved INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`));

migrate(5, () => db.exec(`
  CREATE TABLE quiz_collaborators (
    quiz_id INTEGER NOT NULL REFERENCES quiz_designs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (quiz_id, user_id)
  );
`));

export default db;
