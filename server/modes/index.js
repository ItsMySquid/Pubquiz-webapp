import fs from 'node:fs';

const modules = await Promise.all(fs.readdirSync(new URL('.', import.meta.url), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => import(`./${entry.name}/index.js`)));
export const modes = Object.fromEntries(modules.map(module => [module.default.id, module.default]));
export const canAddMode = (mode, user) => !!mode && (mode.status === 'beschikbaar' || mode.status === 'test' && user?.role === 'maker');
export const catalog = (user, source = modes) => Object.values(source).filter(mode => mode.status !== 'verborgen').map(({ id, name, description, explanation, guide, status, rules, timerAllowed }) => ({ id, name, description, explanation, guide, status, rules, timerAllowed, canAdd: canAddMode(source[id], user) }));
export function validateQuiz(quiz) {
  const errors = [];
  if (!quiz.rounds.length) errors.push({ message: 'Voeg minstens één ronde toe.' });
  for (const round of quiz.rounds) {
    if (!round.questions.some(q => !q.payload.starter)) errors.push({ round_id: round.id, message: 'Deze ronde heeft geen speelbare dia.' });
    for (const question of round.questions) {
      const messages = question.payload.kind === 'slide' ? (question.payload.title || question.payload.text || question.payload.image || question.payload.video ? [] : ['Vul een titel, tekst of media in.']) : modes[round.type]?.validate(question) || ['Onbekende spelmodus.'];
      for (const message of messages) errors.push({ round_id: round.id, question_id: question.id, message });
    }
  }
  return errors;
}
