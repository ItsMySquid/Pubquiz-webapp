import db from './db.js';
import { randomInt } from 'node:crypto';

const parse = row => row ? { ...row, settings: JSON.parse(row.settings), theme: JSON.parse(row.theme) } : null;
export const getDesign = id => /^[1-9]\d*$/.test(String(id)) ? parse(db.prepare('SELECT * FROM quiz_designs WHERE id=?').get(id)) : null;
export const designRounds = id => db.prepare('SELECT * FROM quiz_rounds WHERE quiz_id=? ORDER BY idx,id').all(id).map(r => ({ ...r, config: JSON.parse(r.config) }));
export const designQuestions = id => db.prepare('SELECT * FROM quiz_questions WHERE round_id=? ORDER BY idx,id').all(id).map(q => ({ ...q, payload: JSON.parse(q.payload), answer: JSON.parse(q.answer) }));
export function fullDesign(id) {
  const quiz = getDesign(id);
  return quiz ? { ...quiz, rounds: designRounds(id).map(r => ({ ...r, questions: designQuestions(r.id) })) } : null;
}
export function newCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  let code;
  do { code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join(''); }
  while (db.prepare('SELECT 1 FROM quizzes WHERE code=?').get(code));
  return code;
}
export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function copyRounds(source, roundTable, questionTable, quizId) {
  for (const [idx, round] of source.entries()) {
    const { lastInsertRowid: roundId } = db.prepare(`INSERT INTO ${roundTable} (quiz_id,idx,type,title,config) VALUES (?,?,?,?,?)`).run(quizId, idx, round.type, round.title, JSON.stringify(round.config));
    for (const [questionIdx, question] of round.questions.entries()) db.prepare(`INSERT INTO ${questionTable} (round_id,idx,payload,answer) VALUES (?,?,?,?)`).run(roundId, questionIdx, JSON.stringify(question.payload), JSON.stringify(question.answer));
  }
}
// Standaardpunten gelden alleen voor vragen zonder eigen punten. Funda-schattingen gebruiken een puntenreeks en blijven ongemoeid.
function withDefaultPoints(quiz) {
  return quiz.rounds.map(round => ({ ...round, questions: round.questions.map(question => {
    const { payload } = question;
    const points = round.config.points ?? quiz.settings.points;
    const scored = ['general', 'quotes', 'plaat', 'locatie', 'tekenen', 'meme'].includes(round.type) || round.type === 'funda' && payload.options?.length === 4;
    if (!scored || payload.kind === 'slide' || Number.isFinite(payload.points) || !Number.isFinite(points)) return question;
    return { ...question, payload: { ...payload, points } };
  }) }));
}
export function createGameSession(quiz, legacyCode) {
  return transaction(() => {
    const code = legacyCode || newCode();
    const settings = { timerSeconds: 30, teamMode: 'teams', scoreboardEvery: 2, ...quiz.settings, theme: quiz.theme };
    delete settings.top10;
    delete settings.top10_order;
    const { lastInsertRowid: id } = db.prepare("INSERT INTO quizzes (design_id,owner_id,code,title,status,settings) VALUES (?,?,?,?,'lobby',?)").run(quiz.id, quiz.owner_id, code, quiz.title, JSON.stringify(settings));
    copyRounds(withDefaultPoints(quiz), 'rounds', 'questions', id);
    return { id, code };
  });
}
