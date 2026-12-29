// Voegt Foto-ronde + Geoguessr-ronde toe en werkt Funda-antwoorden bij — in design- én livetabellen.
import db from './db.js';
const J = JSON.stringify;

const DESIGN = 22, LIVE = 22; // quiz_designs.id en quizzes.id van "Vrienden Pubquiz"
const img = f => '/uploads/' + f;

// ---------- Funda: vervang vragen door de 6 echte listings uit Pubquiz.pdf ----------
const fundaQs = [
  { title: 'Biezen 82', location: 'Boskoop', area: '164', buildYear: '', images: [img('pub-00.jpg')], options: [775000, 825000, 875000, 950000], choice: 2, price: 875000 },
  { title: 'Hoge Duinlaan 13', location: 'Waalre', area: '446', buildYear: '', images: [img('pub-01.jpg')], options: [2750000, 3100000, 3500000, 3900000], choice: 2, price: 3500000 },
  { title: 'Torenstraat 3', location: 'Alphen aan den Rijn', area: '80', buildYear: '', images: [img('pub-02.jpg')], options: [350000, 400000, 425000, 475000], choice: 1, price: 400000 },
  { title: 'Hoge Gouwe 115', location: 'Gouda', area: '954', buildYear: '', images: [img('pub-03.jpg')], options: [1350000, 1500000, 1650000, 1850000], choice: 2, price: 1650000 },
  { title: 'Korte Geuzenstraat 700', location: 'Amsterdam', area: '10', buildYear: '', images: [img('pub-04.jpg')], options: [95000, 108000, 125000, 140000], choice: 1, price: 108000 },
  { title: 'Snip 40', location: 'Groningen', area: '225', buildYear: '', images: [img('pub-05.jpg')], options: [795000, 825000, 875000, 925000], choice: 2, price: 875000 },
];

// ---------- Geoguessr: 7 Tismo-locaties ----------
const geo = [
  ['pub-06.jpg', 'Grote Esch, Moordrecht'],
  ['pub-07.jpg', 'Galgewater, Leiden'],
  ['pub-08.jpg', 'Populierenhof, Boskoop'],
  ['pub-09.jpg', 'Kaufland, Kleef'],
  ['pub-10.jpg', 'Verloostraat, Zwammerdam'],
  ['pub-11.jpg', 'Willem de Zwijgerlaan, Alphen aan den Rijn'],
  ['pub-12.jpg', 'Bentwoudlaan, Benthuizen'],
];

// ---------- Foto ronde: 12 vriendenfoto's ----------
const fotos = Array.from({ length: 12 }, (_, i) => 'schuur-' + String(i + 6).padStart(2, '0') + '.jpg');

function upsert(roundTable, questionTable, quizId) {
  // Funda-ronde: bestaande vragen vervangen
  const fundaRound = db.prepare(`SELECT id FROM ${roundTable} WHERE quiz_id=? AND type='funda'`).get(quizId);
  db.prepare(`DELETE FROM ${questionTable} WHERE round_id=?`).run(fundaRound.id);
  fundaQs.forEach((q, i) => db.prepare(`INSERT INTO ${questionTable} (round_id,idx,payload,answer) VALUES (?,?,?,?)`)
    .run(fundaRound.id, i, J({ title: `${q.title}, ${q.location}`, fundaUrl: '', location: q.location, area: q.area, buildYear: q.buildYear, images: q.images, options: q.options, points: 10 }), J({ choice: q.choice, price: q.price })));

  const nextIdx = () => (db.prepare(`SELECT COALESCE(MAX(idx),-1)+1 n FROM ${roundTable} WHERE quiz_id=?`).get(quizId).n);

  // Foto ronde (general, open vragen — host vult antwoordteksten zelf aan)
  const rid1 = db.prepare(`INSERT INTO ${roundTable} (quiz_id,idx,type,title,config) VALUES (?,?,?,?,?)`)
    .run(quizId, nextIdx(), 'general', 'Foto ronde', J({ rules: ['Beschrijf wie of wat je op de foto ziet.', 'De host keurt na of het antwoord telt.', 'Goed = safe 🍻 · fout = 3 slokken.'] })).lastInsertRowid;
  fotos.forEach((f, i) => db.prepare(`INSERT INTO ${questionTable} (round_id,idx,payload,answer) VALUES (?,?,?,?)`)
    .run(rid1, i, J({ kind: 'open', text: 'Wat zie je op deze foto?', image: img(f), points: 10 }), J({ text: '(invullen)' })));

  // Geoguessr
  const rid2 = db.prepare(`INSERT INTO ${roundTable} (quiz_id,idx,type,title,config) VALUES (?,?,?,?,?)`)
    .run(quizId, nextIdx(), 'general', 'Geoguessr', J({ rules: ['Je ziet een Street View-locatie — schrijf op waar het is!', 'Straat én plaats goed = volle punten.', 'Fout = 3 slokken.'] })).lastInsertRowid;
  geo.forEach(([f, a], i) => db.prepare(`INSERT INTO ${questionTable} (round_id,idx,payload,answer) VALUES (?,?,?,?)`)
    .run(rid2, i, J({ kind: 'open', text: 'Waar is dit?', image: img(f), points: 10 }), J({ text: a })));
}

upsert('quiz_rounds', 'quiz_questions', DESIGN);   // design/builder
upsert('rounds', 'questions', LIVE);               // live TEST00
console.log('✓ Funda bijgewerkt (6 echte listings), Foto ronde (12), Geoguessr (7) toegevoegd');
