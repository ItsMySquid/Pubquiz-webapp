// Hitster: gedeelde tijdlijn initialiseren met starterkaarten, starters overslaan tijdens spel
export function initializeRound({ round, db, getQuestions }) {
  const starters = getQuestions(round.id).filter(x => x.payload.starter).map(x => ({ q: x.id, title: x.answer.title, artist: x.answer.artist, year: +x.answer.year, image: x.answer.image })).sort((a, b) => a.year - b.year);
  round.config = { ...round.config, timeline: starters, won: false };
  db.prepare('UPDATE rounds SET config=? WHERE id=?').run(JSON.stringify(round.config), round.id);
}
export const nextQuestionIndex = (questions, after = -1) => questions.findIndex((x, j) => !x.payload.starter && j > after);
export function state({ round, questions, question }) {
  // coöperatieve gedeelde tijdlijn + winstatus
  const playable = questions.filter(x => !x.payload.starter && x.payload.kind !== 'slide');
  return { timeline: round.config.timeline || [], hitster_won: !!round.config.won, hitster_target: round.config.target ?? 10, question_count: playable.length, question_num: question ? playable.findIndex(x => x.id === question.id) + 1 : 0 };
}
