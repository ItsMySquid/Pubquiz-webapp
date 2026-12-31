import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exact, required, text } from '../shared.js';

const DRAW_SECONDS = 90, GUESS_SECONDS = 45, MAX_IMAGE = 2 * 1024 * 1024;
const uploads = () => path.join(process.env.DATA_DIR || fileURLToPath(new URL('../../', import.meta.url)), 'uploads');
// De fase van de lopende tekening staat bij de spelsessie: kiezen, tekenen, raden.
const sketchOf = (quiz, question) => quiz.settings.sketch?.q === question?.id ? quiz.settings.sketch : { q: question?.id, stage: 'pick' };
const published = ({ quiz, question }) => !!quiz.settings.published?.includes(question.id);
const save = (quiz, setQ, sketch, extra = {}) => { quiz.settings.sketch = sketch; setQ(quiz, { ...extra, settings: JSON.stringify(quiz.settings) }); };
const clock = (seconds, fallback) => {
  const now = Date.now(), length = Number(seconds ?? fallback);
  return { question_open: 1, question_ts: now, question_deadline: length > 0 ? now + length * 1000 : 0 };
};

// Het systeem loot de tekenaar: eerst wie het minst getekend heeft, en niet meteen dezelfde.
// `drawn` onthoudt per spelsessie de beurten die echt gestart zijn.
function draw({ quiz, db }, not) {
  const all = db.prepare('SELECT id FROM players WHERE quiz_id=?').all(quiz.id).map(player => player.id);
  const others = all.filter(id => id !== not);
  const pool = others.length ? others : all;
  const turns = id => (quiz.settings.drawn || []).filter(x => x === id).length;
  const fewest = Math.min(...pool.map(turns));
  const next = pool.filter(id => turns(id) === fewest);
  return next.length ? next[crypto.randomInt(next.length)] : undefined;
}

function store(dataUrl) {
  const match = typeof dataUrl === 'string' && /^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/.exec(dataUrl);
  const data = match && Buffer.from(match[1], 'base64');
  if (!data || data.length > MAX_IMAGE || data.toString('latin1', 1, 4) !== 'PNG') return null;
  fs.mkdirSync(uploads(), { recursive: true });
  const name = crypto.randomBytes(16).toString('hex') + '.png';
  fs.writeFileSync(path.join(uploads(), name), data);
  return '/uploads/' + name;
}

function hand({ quiz, question, player, payload, setQ }) {
  const sketch = sketchOf(quiz, question);
  if (player.id !== sketch.drawer) return 'Alleen de tekenaar tekent nu.';
  const image = store(payload?.image);
  if (!image) return 'De tekening kon niet worden ontvangen.';
  save(quiz, setQ, { ...sketch, stage: 'guess', image }, clock(question.payload.guessSeconds, GUESS_SECONDS));
}

function publish({ quiz, question, db, setQ }) {
  if (!question || quiz.phase !== 'question') return 'Er is niets te publiceren.';
  const sketch = sketchOf(quiz, question);
  if (sketch.stage !== 'guess') return 'Laat eerst tekenen en raden, of sla deze tekening over.';
  if (quiz.question_open) return 'Sluit eerst de raadfase.';
  if (db.prepare('SELECT 1 FROM answers WHERE question_id=? AND score IS NULL').get(question.id)) return 'Beoordeel eerst alle antwoorden.';
  quiz.settings.published = [...new Set([...(quiz.settings.published || []), question.id])];
  save(quiz, setQ, sketch, { phase: 'reveal', question_open: 0, question_deadline: 0 });
}

export default {
  id: 'tekenen', name: 'Tekenronde', description: 'Eén tekent een geheime opdracht, de rest raadt.',
  status: 'test', timerAllowed: false,
  noPenalty: true, manualReveal: true,
  // Deze velden van de vraag blijven tot de onthulling weg bij iedereen.
  secret: ['text', 'image'],
  explanation: 'Het systeem loot wie er tekent; alleen die ziet de opdracht. De tekening komt op het grote scherm en de rest raadt. Eén goed antwoord is genoeg.',
  guide: {
    fill: 'De geheime tekenopdracht, eventueel andere goede antwoorden, tekentijd, raadtijd en punten.',
    score: 'De host keurt elke gok goed of fout; wie goed raadt krijgt de punten.'
  },
  rules: ['Eén tekent, de rest raadt.', 'Minstens één goed: de host neemt een shotje.', 'Niemand goed: iedereen neemt een shotje.'],
  validate({ payload: p }) {
    return [
      ...required(text(p.text), 'Vul de tekenopdracht in.'),
      ...required([p.drawSeconds, p.guessSeconds].every(s => s === undefined || Number.isFinite(s) && s >= 0 && s <= 3600), 'Tijden moeten tussen 0 en 3600 seconden liggen.'),
    ];
  },
  answer(context) {
    const { quiz, question, player, payload, db } = context;
    const sketch = sketchOf(quiz, question);
    if (sketch.stage === 'pick') return 'Wacht tot de host het tekenen start.';
    if (sketch.stage === 'draw') return hand(context);
    if (player.id === sketch.drawer) return 'Als tekenaar raad je niet mee.';
    const guess = typeof payload?.text === 'string' ? payload.text.trim() : '';
    if (!guess || guess.length > 100) return 'Typ wat je ziet, in maximaal 100 tekens.';
    // Aliassen horen bij de opdracht van de vraag, niet bij een eigen opdracht van de host.
    const task = sketch.text || question.payload.text;
    const score = exact(guess, [task, ...(task === question.payload.text ? question.answer?.aliases || [] : [])]) ? question.payload.points ?? 10 : null;
    const added = db.prepare('INSERT OR IGNORE INTO answers (quiz_id,question_id,player_id,payload,score) VALUES (?,?,?,?,?)').run(quiz.id, question.id, player.id, JSON.stringify({ text: guess }), score);
    if (!added.changes) return 'Je antwoord ligt al vast.';
  },
  // Is de tekentijd om of sloot de host, dan stuurt de telefoon alsnog wat er op papier staat.
  lateAnswer(context) {
    const { quiz, question } = context;
    if (quiz.phase !== 'question' || sketchOf(quiz, question).stage !== 'draw') return 'Antwoorden gesloten';
    return hand(context);
  },
  score() {},
  // De tekenaar raadt niet mee; zolang er getekend wordt is er niemand om op te wachten.
  expected({ quiz, question, db }) {
    const sketch = sketchOf(quiz, question);
    return sketch.stage === 'guess' ? db.prepare('SELECT id FROM players WHERE quiz_id=? AND id<>?').all(quiz.id, sketch.drawer).map(p => p.id) : [];
  },
  verdict({ quiz, question, payload, forPlayer }) {
    const sketch = sketchOf(quiz, question);
    return sketch.skipped || sketch.drawer === forPlayer ? null : { mine: payload?.text || null, right: sketch.text || question.payload.text };
  },
  reveal: publish,
  unpublished: context => !published(context),
  onOpen(context) {
    const { quiz, question, setQ } = context;
    save(quiz, setQ, { q: question.id, stage: 'pick', drawer: draw(context, quiz.settings.drawn?.at(-1)) });
  },
  state({ quiz, question, state, forPlayer, db }) {
    if (!question) return {};
    const sketch = sketchOf(quiz, question);
    const revealed = !!state.question?.answer;
    const drawer = sketch.drawer ? db.prepare('SELECT id, name FROM players WHERE id=?').get(sketch.drawer) || null : null;
    const out = { stage: sketch.stage, drawer, skipped: !!sketch.skipped };
    if (sketch.stage === 'guess' && sketch.image) out.image = sketch.image;
    if (revealed || sketch.stage !== 'pick' && forPlayer && forPlayer === sketch.drawer) out.assignment = sketch.text || question.payload.text;
    if (revealed) out.winners = db.prepare('SELECT p.name FROM answers a JOIN players p ON p.id=a.player_id WHERE a.question_id=? AND a.score>0 ORDER BY p.name').all(question.id).map(row => row.name);
    return { sketch: out };
  },
  // Alleen voor de host: opdrachten om uit te kiezen.
  hostState: ({ questions }) => ({ prompts: [...new Set(questions.map(q => q.payload.text).filter(Boolean))] }),
  actions: {
    start(context) {
      const { quiz, question, body, db, setQ } = context;
      if (!question || quiz.phase !== 'question') return 'Geen tekening aan de beurt.';
      const sketch = sketchOf(quiz, question);
      if (sketch.stage === 'guess') return 'Er wordt al geraden.';
      // Is de gelote tekenaar intussen verwijderd (of kwam er eerst niemand), dan loot hij opnieuw.
      const present = db.prepare('SELECT 1 FROM players WHERE id=? AND quiz_id=?').get(sketch.drawer ?? null, quiz.id);
      const drawer = present ? sketch.drawer : draw(context, quiz.settings.drawn?.at(-1));
      if (!drawer) return 'Er is nog niemand om te tekenen.';
      const assignment = typeof body.text === 'string' && body.text.trim() ? body.text.trim() : question.payload.text;
      if (assignment.length > 100) return 'De opdracht mag maximaal 100 tekens zijn.';
      // Na een verlopen tekentijd opnieuw starten is dezelfde beurt.
      if (sketch.stage !== 'draw') quiz.settings.drawn = [...(quiz.settings.drawn || []), drawer];
      save(quiz, setQ, { q: question.id, stage: 'draw', drawer, text: assignment }, clock(question.payload.drawSeconds, DRAW_SECONDS));
    },
    // De gelote tekenaar is er niet (of kan niet): de beurt vervalt en een ander wordt geloot.
    other(context) {
      const { quiz, question, setQ } = context;
      if (!question || quiz.phase !== 'question') return 'Geen tekening aan de beurt.';
      const sketch = sketchOf(quiz, question);
      if (sketch.stage === 'guess') return 'Er wordt al geraden.';
      if (sketch.stage === 'draw') quiz.settings.drawn = (quiz.settings.drawn || []).slice(0, -1);
      save(quiz, setQ, { q: question.id, stage: 'pick', drawer: draw(context, sketch.drawer) }, { question_open: 1, question_deadline: 0 });
    },
    judge({ quiz, question, body, db }) {
      if (!question || sketchOf(quiz, question).stage !== 'guess') return 'Er zijn nog geen antwoorden.';
      if (typeof body?.good !== 'boolean') return 'Kies goedkeuren of afkeuren.';
      const points = body.good ? question.payload.points ?? 10 : 0;
      const update = db.prepare('UPDATE answers SET score=? WHERE id=? AND question_id=?');
      const changed = [body.answer_ids || body.answer_id].flat().filter(Number.isInteger).map(id => update.run(points, id, question.id).changes);
      if (!changed.some(Boolean)) return 'Dit antwoord hoort niet bij deze tekening.';
    },
    publish,
    skip({ quiz, question, db, setQ }) {
      if (!question || quiz.phase !== 'question') return 'Geen tekening aan de beurt.';
      db.prepare('DELETE FROM answers WHERE question_id=?').run(question.id);
      quiz.settings.published = [...new Set([...(quiz.settings.published || []), question.id])];
      save(quiz, setQ, { q: question.id, stage: 'pick', skipped: true }, { phase: 'reveal', question_open: 0, question_deadline: 0 });
    },
  },
};
