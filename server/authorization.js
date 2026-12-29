import db from './db.js';
import { canManage } from './auth.js';

function resourceQuiz(kind, id) {
  if (!/^[1-9]\d*$/.test(String(id))) return null;
  if (kind === 'quiz') return db.prepare('SELECT * FROM quiz_designs WHERE id=?').get(id);
  if (kind === 'session') return db.prepare('SELECT q.* FROM quiz_designs q JOIN quizzes s ON s.design_id=q.id WHERE s.id=?').get(id);
  if (kind === 'round') return db.prepare('SELECT q.* FROM quiz_designs q JOIN quiz_rounds r ON r.quiz_id=q.id WHERE r.id=?').get(id);
  if (kind === 'question') return db.prepare('SELECT q.* FROM quiz_designs q JOIN quiz_rounds r ON r.quiz_id=q.id JOIN quiz_questions x ON x.round_id=r.id WHERE x.id=?').get(id);
  if (kind === 'answer') return db.prepare('SELECT q.* FROM quiz_designs q JOIN quizzes s ON s.design_id=q.id JOIN answers a ON a.quiz_id=s.id WHERE a.id=?').get(id);
  return null;
}

// Eigenaar (canManage) mag alles; een medebouwer mag bewerken en spelen.
const canEdit = (user, quiz) => canManage(user, quiz) || !!user?.id && !!quiz && !!db.prepare('SELECT 1 FROM quiz_collaborators WHERE quiz_id=? AND user_id=?').get(quiz.id, user.id);

export function authorizeAdmin(req, res, next) {
  const missing = () => res.status(404).json({ error: 'Niet gevonden' });
  if (req.path.startsWith('/spotify')) return req.user.role === 'maker' ? next() : res.status(403).json({ error: 'Alleen voor makers' });
  if (['/rounds/reorder', '/questions/reorder'].includes(req.path)) {
    const ids = req.body.ids;
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) return res.status(400).json({ error: 'Ongeldige volgorde' });
    const kind = req.path === '/rounds/reorder' ? 'round' : 'question';
    const quizzes = ids.map(id => resourceQuiz(kind, id));
    if (quizzes.some(q => !canEdit(req.user, q))) return missing();
    if (quizzes.some(q => q.id !== quizzes[0].id)) return res.status(400).json({ error: 'Alles moet bij dezelfde quiz horen' });
    if (kind === 'question') {
      const roundIds = ids.map(id => db.prepare('SELECT round_id FROM quiz_questions WHERE id=?').get(id).round_id);
      if (new Set(roundIds).size !== 1) return res.status(400).json({ error: "Dia's moeten bij dezelfde ronde horen" });
    }
    return next();
  }
  const match = req.path.match(/^\/(quiz|session|round|question|answer)\/([^/]+)/);
  if (!match) return next();
  const quiz = resourceQuiz(match[1], match[2]);
  if (!canEdit(req.user, quiz)) return missing();
  req.quiz = quiz;
  req.isOwner = canManage(req.user, quiz);
  const ownerOnly = match[1] === 'quiz' && (req.method === 'DELETE' && /^\/quiz\/[^/]+\/?$/.test(req.path) || req.method === 'POST' && /\/collaborators\/?$/i.test(req.path));
  if (ownerOnly && !req.isOwner) return res.status(403).json({ error: 'Alleen de eigenaar kan dit' });
  const playerId = req.path.match(/\/player\/([^/]+)/)?.[1] ?? (req.path.endsWith('/adjust') ? req.body.player_id : null);
  if (playerId !== null && !db.prepare('SELECT 1 FROM players WHERE id=? AND quiz_id=?').get(playerId, match[1] === 'session' ? match[2] : -1)) return missing();
  next();
}
