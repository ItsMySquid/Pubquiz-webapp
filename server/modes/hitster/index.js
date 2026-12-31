import { required, text } from '../shared.js';
import { initializeRound, nextQuestionIndex, isOver, finishes, state } from './flow.js';

export default {
  id: 'hitster',

  hideNames: true, name: 'Hitster', description: 'Plaats samen muziek op een tijdlijn.', status: 'test', timerAllowed: true,
  explanation: 'Een nummer wordt afgespeeld. Op de telefoon kiest de deelnemer waar het past in de gezamenlijke tijdlijn: eerder of later dan de nummers die er al liggen. Zit meer dan de helft goed, dan komt de kaart erbij.',
  guide: {
    "fill": "Per nummer zoek je het op in Spotify, of vul je titel, artiest en jaar zelf in. Zet er een paar als startkaart: die liggen al op de tijdlijn. Zet er minstens zoveel in als het doel (startkaarten tellen mee), anders kan de ronde niet gewonnen worden.",
    "score": "Iedereen die de juiste plek kiest, krijgt 1 punt. Het doel is samen 10 kaarten (in te stellen bij de ronde); dan is de ronde klaar. Kan het niet meer, dan stopt de ronde ook.",
    "note": "Muziek vraagt dat de host bij Spotify is ingelogd (Premium). Spotify staat gebruik in quizzen niet toe in zijn voorwaarden. Na een goed geraden plaat speelt het nummer zachter door, als het apparaat het volume laat regelen."
  },
  rules: ['Kies een plek op de gedeelde tijdlijn.', 'De kaart komt erbij als meer dan de helft goed kiest.', 'Een neergelegde kaart ligt vast.'],
  initializeRound, nextQuestionIndex, isOver, finishes, state,
  verdict({ round, question, payload }) {
    const cards = (round.config.timeline || []).filter(card => card.q !== question.id), p = payload?.position, a = question.answer;
    // Wie niet antwoordde heeft geen plek; zonder deze controle crasht de hele app.
    const where = !Number.isInteger(p) ? null : !cards.length ? 'Op de tijdlijn' : p === 0 ? `Vóór ${cards[0].year}` : p >= cards.length ? `Na ${cards.at(-1).year}` : `Tussen ${cards[p - 1].year} en ${cards[p].year}`;
    return { mine: where, right: `${a.year}: ${a.title}, ${a.artist}` };
  },
  onOpen: ({ question, spotify }) => spotify.playQuestion(question.answer),
  // Goed geraden: het nummer blijft als achtergrondmuziek spelen. Anders stopt het.
  onReveal({ round, question, db, spotify }) {
    const { timeline = [] } = JSON.parse(db.prepare('SELECT config FROM rounds WHERE id=?').get(round.id).config);
    return timeline.some(card => card.q === question.id) ? spotify.soften() : spotify.pause();
  },
  onLeaveRound: ({ spotify }) => spotify.pause(),
  answer({ db, quiz, round, question, player, payload }) {
    const position = payload?.position;
    if (!Number.isInteger(position) || position < 0 || position > (round.config.timeline || []).length) return 'Kies een plek op de tijdlijn.';
    if (db.prepare('SELECT 1 FROM answers WHERE question_id=? AND player_id=?').get(question.id, player.id)) return 'Je kaart ligt al; die kun je niet meer verplaatsen.';
    db.prepare('INSERT INTO answers (quiz_id,question_id,player_id,payload) VALUES (?,?,?,?)').run(quiz.id, question.id, player.id, JSON.stringify({ position }));
  },
  validate: ({ answer: a }) => [...required(text(a.title) && text(a.artist), 'Vul titel en artiest in.'), ...required(Number.isFinite(+a.year) && +a.year > 0, 'Vul een geldig jaar in.')],
  score({ quiz, round, question, answers, db }) {
    const a = question.answer;
    const upd = db.prepare('UPDATE answers SET score=? WHERE id=?');
    // coöperatief: één gedeelde tijdlijn; kaart komt erbij zodra iemand 'm goed plaatst
    const pts = round.config.pointsPerCorrect ?? quiz.settings.hitsterPoints ?? 1;
    const tl = [...(round.config.timeline || [])];
    const target = round.config.target > 0 ? Math.floor(round.config.target) : 10;
    const totalPlayers = db.prepare('SELECT COUNT(*) c FROM players WHERE quiz_id=?').get(quiz.id).c;
    let correct = 0, insertAt = null;
    for (const an of answers) {
      const pos = an.payload.position;
      const year = +a.year;
      const ok = tl.slice(0, pos).every(t => t.year <= year) && tl.slice(pos).every(t => t.year >= year);
      upd.run(ok ? pts : 0, an.id);
      if (ok) { correct++; if (insertAt === null) insertAt = pos; }
    }
    // kaartje erbij alleen als de meerderheid goed zat: goed > fout + niet ingevuld
    const wrong = answers.length - correct + (totalPlayers - answers.length);
    // q: welke vraag de kaart opleverde, zodat opnieuw onthullen niets dubbel legt
    if (insertAt !== null && correct > wrong && !tl.some(card => card.q === question.id)) {
      tl.splice(insertAt, 0, { q: question.id, title: a.title, artist: a.artist, year: +a.year, image: a.image });
      const cfg = { ...round.config, timeline: tl };
      if (tl.length >= target) cfg.won = true;
      db.prepare('UPDATE rounds SET config=? WHERE id=?').run(JSON.stringify(cfg), round.id);
    }
  },
};
