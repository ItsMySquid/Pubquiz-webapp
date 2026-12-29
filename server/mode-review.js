// Beoordeling van spelmodi door makers. Zonder opgeslagen beoordeling geldt de status uit de module zelf.
import db from './db.js';
import { modes, catalog, canAddMode } from './modes/index.js';

export const reviewOf = mode => {
  const row = db.prepare('SELECT m.*,u.name reviewer FROM mode_reviews m LEFT JOIN users u ON u.id=m.reviewed_by WHERE m.mode_id=?').get(mode.id);
  return row
    ? { active: !!row.active, approved: !!row.approved, note: row.note, reviewed_at: row.reviewed_at, reviewed_by: row.reviewer }
    : { active: mode.status !== 'verborgen', approved: mode.status === 'beschikbaar', note: '', reviewed_at: null, reviewed_by: null };
};
const statusOf = mode => { const { active, approved } = reviewOf(mode); return !active ? 'uit' : approved ? 'beschikbaar' : 'test'; };
const effective = () => Object.fromEntries(Object.values(modes).map(mode => [mode.id, { ...mode, status: statusOf(mode) }]));

export const canUseMode = (id, user) => canAddMode(effective()[id], user);
export const reviewedCatalog = user => catalog(user, effective());
export function saveReview(id, { active, approved, note }, userId) {
  db.prepare(`INSERT INTO mode_reviews (mode_id,active,approved,note,reviewed_by) VALUES (?,?,?,?,?)
    ON CONFLICT(mode_id) DO UPDATE SET active=excluded.active, approved=excluded.approved, note=excluded.note, reviewed_by=excluded.reviewed_by, reviewed_at=CURRENT_TIMESTAMP`)
    .run(id, active ? 1 : 0, approved ? 1 : 0, note, userId);
}
