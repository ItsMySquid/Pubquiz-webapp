import { required, text } from '../shared.js';

export const MAX_CAPTION = 70;
// Fases: maken → presenteren → bespreken (overzicht) → punten toegekend.
const memeOf = (quiz, question) => quiz.settings.meme?.q === question?.id ? quiz.settings.meme : { q: question?.id, stage: 'make', idx: 0 };
const save = (quiz, setQ, meme, extra = {}) => { quiz.settings.meme = meme; setQ(quiz, { ...extra, settings: JSON.stringify(quiz.settings) }); };
// Vaste, door elkaar gehusselde volgorde, zodat de presentatie niet verraadt wie het eerst was.
const shuffled = rows => [...rows].sort((a, b) => (a.id * 2654435761) % 1000003 - (b.id * 2654435761) % 1000003);
const entries = (db, questionId) => shuffled(db.prepare('SELECT a.id, a.payload, a.score, a.player_id, p.name FROM answers a JOIN players p ON p.id=a.player_id WHERE a.question_id=?').all(questionId))
  .map(row => ({ ...row, payload: JSON.parse(row.payload || '{}') }));
const busy = ({ quiz, question }) => !question ? 'Geen meme aan de beurt.'
  : quiz.phase === 'question' && quiz.question_open ? 'Sluit eerst de inzendingen.' : !['question', 'reveal'].includes(quiz.phase) ? 'De memeronde is niet in beeld.' : null;

function show({ quiz, question, body, db, setQ }) {
  const error = busy({ quiz, question });
  if (error) return error;
  if (quiz.phase !== 'question') return 'De punten zijn al toegekend.';
  const total = entries(db, question.id).length;
  if (!total) return 'Er zijn geen memes binnen.';
  const idx = Number.isInteger(body?.idx) ? body.idx : 0;
  save(quiz, setQ, { ...memeOf(quiz, question), stage: 'present', idx: Math.min(Math.max(idx, 0), total - 1) });
}
function overview({ quiz, question, setQ }) {
  const error = busy({ quiz, question });
  if (error) return error;
  if (quiz.phase !== 'question') return 'De punten zijn al toegekend.';
  save(quiz, setQ, { ...memeOf(quiz, question), stage: 'overview' });
}
// Punten worden gezet, niet opgeteld: opnieuw klikken of corrigeren levert nooit dubbele punten op.
function award({ quiz, question, body, db, setQ }) {
  const error = busy({ quiz, question });
  if (error) return error;
  const chosen = Array.isArray(body?.answer_ids) ? [...new Set(body.answer_ids)] : null;
  const ids = new Set(entries(db, question.id).map(entry => entry.id));
  if (!chosen || chosen.some(id => !ids.has(id))) return 'Kies memes uit deze ronde.';
  const points = question.payload.points ?? 10;
  const update = db.prepare('UPDATE answers SET score=? WHERE id=?');
  for (const id of ids) update.run(chosen.includes(id) ? points : 0, id);
  save(quiz, setQ, { ...memeOf(quiz, question), stage: 'awarded' }, { phase: 'reveal', question_open: 0, question_deadline: 0 });
}

export default {
  id: 'meme', name: 'Meme ronde', description: 'Maak een meme bij de foto; de host presenteert en kent punten toe.',
  status: 'test', timerAllowed: true, final: true, noPenalty: true, manualReveal: true,
  explanation: 'Iedereen krijgt dezelfde foto en maakt er een meme van met een boven- en ondertekst. De host presenteert ze één voor één, de groep bespreekt de winnaar en de host kent de punten toe.',
  guide: {
    fill: 'Een foto, eventueel punten en een timer.',
    score: 'De host kiest één of meer winnaars; zij krijgen de punten van de foto. Een toekenning is te corrigeren.'
  },
  rules: ['Maak een meme: tekst boven, tekst onder, of allebei.', 'Samen bepalen jullie de winnaar.', 'De host kent de punten toe.'],
  validate: ({ payload: p }) => required(text(p.image), 'Voeg een meme-foto toe.'),
  initializeQuestion({ quiz, question, setQ }) { save(quiz, setQ, { q: question.id, stage: 'make', idx: 0 }); },
  answer({ quiz, question, player, payload, db }) {
    const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
    const top = clean(payload?.top), bottom = clean(payload?.bottom);
    if (!top && !bottom) return 'Vul minstens één tekst in.';
    if (top.length > MAX_CAPTION || bottom.length > MAX_CAPTION) return `Elke tekst mag maximaal ${MAX_CAPTION} tekens zijn.`;
    const added = db.prepare('INSERT OR IGNORE INTO answers (quiz_id,question_id,player_id,payload) VALUES (?,?,?,?)').run(quiz.id, question.id, player.id, JSON.stringify({ top, bottom }));
    if (!added.changes) return 'Je meme is al ingestuurd.';
  },
  score() {},
  // Alles binnen of de tijd om: meteen beginnen met presenteren.
  complete: context => show({ ...context, body: { idx: 0 } }),
  // "Volgende stap" (of de spatiebalk) loopt door de presentatie.
  reveal(context) {
    const { quiz, question, db } = context;
    const meme = memeOf(quiz, question), total = entries(db, question.id).length;
    if (quiz.phase !== 'question') return 'De punten zijn al toegekend.';
    if (quiz.question_open) return 'Sluit eerst de inzendingen.';
    if (!total) return award({ ...context, body: { answer_ids: [] } });
    if (meme.stage === 'make') return show({ ...context, body: { idx: 0 } });
    if (meme.stage === 'present') return meme.idx + 1 < total ? show({ ...context, body: { idx: meme.idx + 1 } }) : overview(context);
    return 'Kies in het memepaneel wie de punten krijgt.';
  },
  state({ quiz, question, state, db }) {
    if (!question) return {};
    const meme = memeOf(quiz, question);
    const out = { stage: meme.stage, idx: meme.idx, max: MAX_CAPTION };
    // Tot de presentatie blijven de memes geheim; namen komen pas bij de uitslag.
    if (meme.stage !== 'make') out.entries = entries(db, question.id).map(({ id, payload }) => ({ id, top: payload.top, bottom: payload.bottom }));
    if (state.question?.answer) out.winners = entries(db, question.id).filter(entry => entry.score > 0).map(({ id, name, payload, score }) => ({ id, name, top: payload.top, bottom: payload.bottom, points: score }));
    return { meme: out };
  },
  actions: { show, overview, award },
};
