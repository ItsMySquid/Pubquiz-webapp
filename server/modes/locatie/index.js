import { required, text } from '../shared.js';

// Standaard per zoekgebied: binnen `full` km alle punten, vanaf `zero` km niets, daartussen geleidelijk.
export const AREAS = { nl: { full: 1, zero: 100 }, europa: { full: 10, zero: 1000 }, wereld: { full: 50, zero: 5000 } };
const coordinate = (lat, lng) => Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;

export function distanceKm(a, b) {
  const rad = degrees => degrees * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const limits = p => ({ max: p.points ?? 100, full: p.fullKm ?? AREAS[p.area]?.full ?? 10, zero: p.zeroKm ?? AREAS[p.area]?.zero ?? 1000 });
export function distancePoints(km, payload) {
  const { max, full, zero } = limits(payload);
  if (km <= full) return max;
  return km >= zero ? 0 : Math.round(max * (zero - km) / (zero - full));
}
// Afstand op 100 meter afgerond, zodat wie even ver zit ook even veel punten krijgt.
const measure = (guess, solution) => Math.round(distanceKm(guess, solution) * 10) / 10;

export default {
  id: 'locatie', name: 'Waar zijn we?', description: 'Zet een pin op de kaart waar de foto genomen is.',
  status: 'test', timerAllowed: true, final: true,
  explanation: 'Op het grote scherm staat een foto van een plek. Iedereen zet op de telefoon een pin op de kaart. Hoe dichterbij, hoe meer punten.',
  guide: {
    fill: 'Een foto, de echte plek op de kaart, een zoekgebied en eventueel een naam, punten en afstanden.',
    score: 'Alle punten binnen de ingestelde afstand, daarbuiten steeds minder tot nul. Even ver is even veel punten.'
  },
  rules: ['Zet je pin waar je denkt dat dit is.', 'Hoe dichterbij, hoe meer punten.'],
  validate({ payload: p, answer: a }) {
    const { max, full, zero } = limits(p);
    return [
      ...required(p.media?.type === 'photo' && /^\/uploads\/[\w.-]+$/.test(p.media.url || ''), 'Upload een locatiefoto.'),
      ...required(!!AREAS[p.area], 'Kies een zoekgebied.'),
      ...required(coordinate(a.lat, a.lng), 'Wijs de echte locatie aan op de kaart.'),
      ...required(!a.name || text(a.name), 'De locatienaam is ongeldig.'),
      ...required(Number.isFinite(max) && max >= 0, 'Punten moeten een positief getal of nul zijn.'),
      ...required(Number.isFinite(full) && full >= 0 && Number.isFinite(zero) && zero > full, 'De afstand voor nul punten moet groter zijn dan die voor alle punten.'),
    ];
  },
  answer({ quiz, question, player, payload, db }) {
    const lat = payload?.lat, lng = payload?.lng;
    if (!coordinate(lat, lng)) return 'Zet eerst een pin op de kaart.';
    const added = db.prepare('INSERT OR IGNORE INTO answers (quiz_id,question_id,player_id,payload) VALUES (?,?,?,?)').run(quiz.id, question.id, player.id, JSON.stringify({ lat, lng }));
    if (!added.changes) return 'Je locatie ligt al vast.';
  },
  score({ question, answers, db }) {
    const update = db.prepare('UPDATE answers SET score=? WHERE id=?');
    for (const answer of answers) update.run(distancePoints(measure(answer.payload, question.answer), question.payload), answer.id);
  },
  // Afstanden gaan pas mee als de echte plek onthuld is.
  state({ question, state, db, forPlayer }) {
    if (!question || !state.question?.answer) return {};
    const rows = db.prepare('SELECT player_id, payload, score FROM answers WHERE question_id=?').all(question.id);
    const guesses = rows.map(row => {
      const { lat, lng } = JSON.parse(row.payload);
      // Zonder naam; een telefoon herkent alleen de eigen pin.
      return { ...(row.player_id === forPlayer ? { mine: true } : null), lat, lng, km: measure({ lat, lng }, question.answer), points: row.score ?? 0 };
    }).sort((a, b) => a.km - b.km);
    return { locatie: { guesses } };
  },
};
