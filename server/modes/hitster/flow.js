import { randomInt } from 'node:crypto';

const isSong = x => !x.payload.starter && x.payload.kind !== 'slide';

// Alleen de nummers wisselen onderling van plek; startkaarten en dia's blijven staan.
function shuffle(songs, db) {
  const places = songs.map(x => x.idx), mixed = [...songs];
  for (let i = mixed.length - 1; i > 0; i--) { const j = randomInt(i + 1); [mixed[i], mixed[j]] = [mixed[j], mixed[i]]; }
  mixed.forEach((song, i) => db.prepare('UPDATE questions SET idx=? WHERE id=?').run(places[i], song.id));
}

// Hitster: gedeelde tijdlijn initialiseren met starterkaarten, starters overslaan tijdens spel
export function initializeRound({ round, db, getQuestions }) {
  if (round.config.shuffle) shuffle(getQuestions(round.id).filter(isSong), db);
  const starters = getQuestions(round.id).filter(x => x.payload.starter).map(x => ({ q: x.id, title: x.answer.title, artist: x.answer.artist, year: +x.answer.year, image: x.answer.image })).sort((a, b) => a.year - b.year);
  round.config = { ...round.config, timeline: starters, won: false };
  db.prepare('UPDATE rounds SET config=? WHERE id=?').run(JSON.stringify(round.config), round.id);
}
export const nextQuestionIndex = (questions, after = -1) => questions.findIndex((x, j) => !x.payload.starter && j > after);

// Hoe staat het spel ervoor? Een nummer telt als gespeeld zodra het onthuld is.
export function progress({ quiz, round, questions }) {
  const songs = questions.filter(isSong);
  const target = round.config.target > 0 ? Math.floor(round.config.target) : 10;
  // Met te weinig nummers voor het doel kun je niet verliezen: dan speel je ze gewoon allemaal.
  const reachable = questions.filter(x => x.payload.starter).length + songs.length >= target;
  const revealed = ['reveal', 'round_end', 'finished'].includes(quiz.phase);
  const played = questions.filter((x, i) => isSong(x) && (i < quiz.question_idx || i === quiz.question_idx && revealed)).length;
  const needed = Math.max(0, target - (round.config.timeline || []).length);
  const remaining = songs.length - played;
  return { target, needed, remaining, won: needed === 0, lost: reachable && needed > remaining, reachable };
}

// Beslist: de overgebleven nummers hoeven niet meer.
export function isOver(context) {
  const { won, lost, remaining } = progress(context);
  return (won || lost) && remaining > 0;
}

// Gewonnen of niet meer te halen: dan volgt direct het slotscherm.
export function finishes(context) {
  const { won, lost } = progress(context);
  return won || lost;
}

export function state({ quiz, round, questions, question }) {
  const songs = questions.filter(isSong);
  const p = progress({ quiz, round, questions });
  return { timeline: round.config.timeline || [], hitster_won: p.won, hitster_lost: p.lost, hitster_target: p.target, hitster_reachable: p.reachable, hitster_needed: p.needed, hitster_remaining: p.remaining, question_count: songs.length, question_num: question ? songs.findIndex(x => x.id === question.id) + 1 : 0 };
}
