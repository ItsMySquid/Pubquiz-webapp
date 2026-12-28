import db from './db.js';
import { canManage } from './auth.js';

function resourceQuiz(kind, id) {
  if (!/^[1-9]\d*$/.test(String(id))) return null;
  if (kind === 'quiz') return db.prepare('SELECT * FROM quizzes WHERE id=?').get(id);
  if (kind === 'round') return db.prepare('SELECT q.* FROM quizzes q JOIN rounds r ON r.quiz_id=q.id WHERE r.id=?').get(id);
  if (kind === 'question') return db.prepare('SELECT q.* FROM quizzes q JOIN rounds r ON r.quiz_id=q.id JOIN questions x ON x.round_id=r.id WHERE x.id=?').get(id);
  if (kind === 'answer') return db.prepare('SELECT q.* FROM quizzes q JOIN answers a ON a.quiz_id=q.id WHERE a.id=?').get(id);
  return null;
}

export function authorizeAdmin(req, res, next) {
  const missing = () => res.status(404).json({ error: 'Niet gevonden' });
  if (req.path.startsWith('/spotify')) return req.user.role === 'maker' ? next() : res.status(403).json({ error: 'Alleen voor makers' });
  if (req.path === '/rounds/reorder') {
    const ids = req.body.ids;
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) return res.status(400).json({ error: 'Ongeldige volgorde' });
    const quizzes = ids.map(id => resourceQuiz('round', id));
    if (quizzes.some(q => !canManage(req.user, q))) return missing();
    if (quizzes.some(q => q.id !== quizzes[0].id)) return res.status(400).json({ error: 'Rondes moeten bij dezelfde quiz horen' });
    return next();
  }
  const match = req.path.match(/^\/(quiz|round|question|answer)\/([^/]+)/);
  if (!match) return next();
  const quiz = resourceQuiz(match[1], match[2]);
  if (!canManage(req.user, quiz)) return missing();
  req.quiz = quiz;
  const playerId = req.path.match(/\/player\/([^/]+)/)?.[1] ?? (req.path.endsWith('/adjust') ? req.body.player_id : null);
  if (playerId !== null && !db.prepare('SELECT 1 FROM players WHERE id=? AND quiz_id=?').get(playerId, quiz.id)) return missing();
  next();
}
