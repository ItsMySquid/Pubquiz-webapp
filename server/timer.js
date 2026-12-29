import db from './db.js';
import { getQuizById } from './game.js';
import { modes } from './modes/index.js';

export const isSlide = question => question?.payload?.kind === 'slide';
export function openQuestion(quiz, round, question, idx) {
  const now = Date.now();
  const seconds = Number(question.payload.timerSeconds ?? round.config.timerSeconds ?? quiz.settings.timerSeconds ?? 30);
  const timed = !isSlide(question) && modes[round.type]?.timerAllowed !== false && seconds > 0;
  return {
    phase: isSlide(question) ? 'slide' : 'question',
    question_idx: idx,
    question_open: isSlide(question) ? 0 : 1,
    question_ts: now,
    question_deadline: timed ? now + seconds * 1000 : 0,
  };
}
export function expired(quiz, now = Date.now()) {
  return !!quiz.question_deadline && now > quiz.question_deadline + 500;
}
// Is de tijd om, dan regelt finish() de rest: sluiten, punten tellen en onthullen.
export function closeExpired(broadcast, finish) {
  const sessions = db.prepare("SELECT id FROM quizzes WHERE phase='question' AND question_open=1 AND question_deadline>0 AND question_deadline+500<?").all(Date.now());
  for (const { id } of sessions) {
    finish(getQuizById(id));
    broadcast(getQuizById(id));
  }
}
