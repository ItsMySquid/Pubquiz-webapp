import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modes, catalog, canAddMode, validateQuiz } from './modes/index.js';

test('registry: every mode supplies metadata, validation and scoring; statuses govern permissions', () => {
  assert.deepEqual(Object.keys(modes).sort(), ['funda', 'general', 'hitster', 'locatie', 'meme', 'moments', 'plaat', 'quotes', 'tekenen', 'top10']);
  for (const mode of Object.values(modes)) {
    assert.ok(mode.name && mode.description && mode.rules.length);
    assert.equal(typeof mode.validate, 'function');
    assert.equal(typeof mode.score, 'function');
    assert.equal(canAddMode(mode, { role: 'gebruiker' }), mode.id === 'general');
    assert.equal(canAddMode(mode, { role: 'maker' }), true);
  }
  assert.equal(modes.top10.timerAllowed, false);
  assert.equal(catalog({ role: 'gebruiker' }).filter(m => m.canAdd).length, 1);
});

test('general: 2-6 choices, true/false and open answers have readable validation', () => {
  for (let count = 2; count <= 6; count++) assert.deepEqual(modes.general.validate({ payload: { kind: 'mc', text: 'Vraag', options: Array.from({ length: count }, (_, i) => String(i)) }, answer: { choice: count - 1 } }), []);
  assert.ok(modes.general.validate({ payload: { kind: 'mc', text: 'Vraag', options: ['Een'] }, answer: { choice: 4 } }).length >= 2);
  assert.deepEqual(modes.general.validate({ payload: { kind: 'boolean', text: 'Waar?', options: ['Waar', 'Niet waar'] }, answer: { choice: 0 } }), []);
  assert.deepEqual(modes.general.validate({ payload: { kind: 'open', text: 'Vraag' }, answer: { text: 'Juist' } }), []);
  const issues = validateQuiz({ rounds: [{ id: 1, type: 'general', questions: [{ id: 2, payload: {}, answer: {} }] }] });
  assert.ok(issues.length);
  assert.equal(issues[0].question_id, 2);
});

test('general: manual grading survives a subsequent reveal', () => {
  const scores = new Map();
  modes.general.score({ question: { payload: { kind: 'open', points: 10 }, answer: { text: 'juist' } }, answers: [{ id: 1, score: 10, payload: { text: 'afwijkend' } }, { id: 2, score: 0, payload: { text: 'juist' } }, { id: 3, score: null, payload: { text: 'juist' } }], db: { prepare: () => ({ run: (score, id) => scores.set(id, score) }) } });
  assert.deepEqual([...scores.values()], [10, 0, 10]);
});
