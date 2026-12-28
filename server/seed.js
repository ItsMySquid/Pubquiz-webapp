import db from './db.js';
import crypto from 'crypto';
import { importData } from './import.mjs';

// Als quizdata.json (gedeelde quizdata uit git) bestaat: die importeren en klaar.
if (importData()) process.exit(0);

const exists = db.prepare("SELECT id FROM quizzes WHERE code='TEST00'").get();
if (exists) { console.log('Testquiz bestaat al (code TEST00)'); process.exit(0); }

const qid = db.prepare(`INSERT INTO quizzes (code,title,status,settings) VALUES ('TEST00','Vrienden Pubquiz','lobby',?)`)
  .run(JSON.stringify({ scoreboardEvery: 2, hitsterPoints: 1 })).lastInsertRowid;

const addRound = (idx, type, title, config = {}) =>
  db.prepare('INSERT INTO rounds (quiz_id,idx,type,title,config) VALUES (?,?,?,?,?)').run(qid, idx, type, title, JSON.stringify(config)).lastInsertRowid;
const addQ = (rid, idx, payload, answer) =>
  db.prepare('INSERT INTO questions (round_id,idx,payload,answer) VALUES (?,?,?,?)').run(rid, idx, JSON.stringify(payload), JSON.stringify(answer));
const img = id => `https://images.unsplash.com/${id}?w=1200&auto=format&fit=crop`;

// ---------- Ronde 1: Algemene kennis ----------
const r1 = addRound(0, 'general', 'Algemene kennis', { rules: ['Kies het juiste antwoord binnen de tijd.', 'Goed = safe 🍻 · fout = 3 slokken.', 'Hebben jullie het goed? Dan neemt de host een shotje! 🥃'] });
addQ(r1, 0, { kind: 'mc', text: 'Wat is de hoofdstad van Australië?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], points: 10 }, { choice: 2 });
addQ(r1, 1, { kind: 'mc', text: 'In welke stad waren de Olympische Zomerspelen van 2000?', options: ['Athene', 'Atlanta', 'Beijing', 'Sydney'], points: 10 }, { choice: 3 });
addQ(r1, 2, { kind: 'mc', text: 'In welk land werd het WK voetbal 2010 gespeeld?', options: ['Brazilië', 'Zuid-Afrika', 'Duitsland', 'Spanje'], points: 10 }, { choice: 1 });
addQ(r1, 3, { kind: 'mc', text: 'In welk land opende de eerste McDonald\'s buiten de VS?', options: ['Nederland', 'Japan', 'Canada', 'Duitsland'], points: 10 }, { choice: 2 });
addQ(r1, 4, { kind: 'mc', text: 'Hoe ver is Alphen aan den Rijn van Rome? (hemelsbreed)', options: ['± 900 km', '± 1100 km', '± 1300 km', '± 1600 km'], points: 10 }, { choice: 2 });

// ---------- Ronde 2: Top 10 ----------
const r2 = addRound(1, 'top10', 'Top 10', { rules: ['Samen spelen! Om de beurt één gok, startend bij de nummer 1.', 'NIET overleggen — bij overleg gaan er punten af! ⚠️', 'Foute gok = teamleven kwijt (3 samen).', 'Alle 10 goed = de host neemt een shotje! 🥃'] });
addQ(r2, 0, { category: 'Fastfood', title: 'Meest bestelde artikelen van McDonald\'s', count: 10 }, {
  items: [
    { rank: 1, text: 'Franse frietjes', aliases: ['friet', 'fries', 'frietjes'] },
    { rank: 2, text: 'Big Mac', aliases: [] },
    { rank: 3, text: 'Chicken McNuggets', aliases: ['mcnuggets', 'nuggets'] },
    { rank: 4, text: 'Cheeseburger', aliases: [] },
    { rank: 5, text: 'Quarter Pounder', aliases: [] },
    { rank: 6, text: 'Happy Meal', aliases: [] },
    { rank: 7, text: 'McFlurry', aliases: [] },
    { rank: 8, text: 'McKroket', aliases: ['kroket'] },
    { rank: 9, text: 'Filet-O-Fish', aliases: ['visburger'] },
    { rank: 10, text: 'Milkshake', aliases: ['milk shake'] },
  ],
});
addQ(r2, 1, { category: 'Dieren', title: 'Snelste dieren ter wereld', count: 10 }, {
  items: [
    { rank: 1, text: 'Slechtvalk', aliases: ['valk'] },
    { rank: 2, text: 'Gierzwaluw', aliases: [] },
    { rank: 3, text: 'Cheetah', aliases: ['jachtluipaard'] },
    { rank: 4, text: 'Zeilvis', aliases: ['zwaardvis'] },
    { rank: 5, text: 'Steenbok', aliases: ['antilope', 'springbok'] },
    { rank: 6, text: 'Leeuw', aliases: [] },
    { rank: 7, text: 'Gnoe', aliases: ['wildebeest'] },
    { rank: 8, text: 'Haas', aliases: [] },
    { rank: 9, text: 'Ostrich', aliases: ['struisvogel'] },
    { rank: 10, text: 'Greyhound', aliases: ['windhond'] },
  ],
});
addQ(r2, 2, { category: 'Muziek', title: 'Meest gestreamde artiesten op Spotify', count: 10 }, {
  items: [
    { rank: 1, text: 'Taylor Swift', aliases: [] },
    { rank: 2, text: 'Drake', aliases: [] },
    { rank: 3, text: 'Bad Bunny', aliases: [] },
    { rank: 4, text: 'The Weeknd', aliases: ['weeknd'] },
    { rank: 5, text: 'Ed Sheeran', aliases: [] },
    { rank: 6, text: 'Ariana Grande', aliases: [] },
    { rank: 7, text: 'Justin Bieber', aliases: ['bieber'] },
    { rank: 8, text: 'Billie Eilish', aliases: [] },
    { rank: 9, text: 'Eminem', aliases: [] },
    { rank: 10, text: 'Post Malone', aliases: [] },
  ],
});
addQ(r2, 3, { category: 'Geografie', title: 'Grootste steden van Europa (inwoners)', count: 10 }, {
  items: [
    { rank: 1, text: 'Istanbul', aliases: [] },
    { rank: 2, text: 'Moskou', aliases: ['moscow'] },
    { rank: 3, text: 'Londen', aliases: ['london'] },
    { rank: 4, text: 'Sint-Petersburg', aliases: ['sint petersburg', 'st petersburg'] },
    { rank: 5, text: 'Berlijn', aliases: ['berlin'] },
    { rank: 6, text: 'Madrid', aliases: [] },
    { rank: 7, text: 'Kiev', aliases: ['kyiv'] },
    { rank: 8, text: 'Rome', aliases: [] },
    { rank: 9, text: 'Parijs', aliases: ['paris'] },
    { rank: 10, text: 'Boekarest', aliases: ['bucharest'] },
  ],
});
addQ(r2, 4, { category: 'Geografie', title: 'Landen met de meeste inwoners', count: 10 }, {
  items: [
    { rank: 1, text: 'India', aliases: [] },
    { rank: 2, text: 'China', aliases: [] },
    { rank: 3, text: 'Verenigde Staten', aliases: ['vs', 'amerika', 'usa', 'verenigde staten van amerika'] },
    { rank: 4, text: 'Indonesië', aliases: ['indonesie'] },
    { rank: 5, text: 'Pakistan', aliases: [] },
    { rank: 6, text: 'Nigeria', aliases: [] },
    { rank: 7, text: 'Brazilië', aliases: ['brazilie'] },
    { rank: 8, text: 'Bangladesh', aliases: [] },
    { rank: 9, text: 'Rusland', aliases: [] },
    { rank: 10, text: 'Mexico', aliases: [] },
  ],
});

// ---------- Ronde 3: Funda Taxatie ----------
const r3 = addRound(2, 'funda', 'Funda Taxatie', { rules: ['Welke prijs hoort bij deze woning? Kies één van de vier opties.', 'Fout geraden = slokken · goed = safe.', 'Goed geraden? Dan neemt de host een shotje! 🥃'] });
addQ(r3, 0, {
  title: 'Rijtjeshuis in Utrecht', fundaUrl: '', location: 'Utrecht', area: '98', buildYear: '1934',
  images: [img('photo-1568605114967-8130f3a36994')],
  options: [425000, 525000, 625000, 725000], points: 10,
}, { choice: 1, price: 525000 });
addQ(r3, 1, {
  title: 'Appartement in Amsterdam', fundaUrl: '', location: 'Amsterdam', area: '72', buildYear: '1905',
  images: [img('photo-1522708323590-d24dbb6b0267')],
  options: [375000, 475000, 575000, 675000], points: 10,
}, { choice: 1, price: 475000 });
addQ(r3, 2, {
  title: 'Vrijstaande villa in Bergen', fundaUrl: '', location: 'Bergen (NH)', area: '210', buildYear: '1998',
  images: [img('photo-1600596542815-ffad4c1539a9')],
  options: [895000, 1095000, 1195000, 1395000], points: 10,
}, { choice: 2, price: 1195000 });
addQ(r3, 3, {
  title: 'Boerderij in Drenthe', fundaUrl: '', location: 'Emmen', area: '185', buildYear: '1928',
  images: [img('photo-1500382017468-9049fed747ef')],
  options: [585000, 685000, 785000, 885000], points: 10,
}, { choice: 2, price: 785000 });
addQ(r3, 4, {
  title: 'Nieuwbouw hoekwoning in Almere', fundaUrl: '', location: 'Almere', area: '122', buildYear: '2021',
  images: [img('photo-1600585154340-be6161a56a0c')],
  options: [365000, 465000, 565000, 665000], points: 10,
}, { choice: 1, price: 465000 });

// ---------- Ronde 4: Hitster ----------
const r4 = addRound(3, 'hitster', 'Hitster', { pointsPerCorrect: 1, target: 10, rules: ['Samen spelen! Luister en kies op je telefoon een positie op de tijdlijn.', 'Meerderheid goed = kaartje erbij + host neemt een adtje (borrel). 🥃', 'Bij 10 kaarten op de tijdlijn winnen jullie samen!'] });
const tracks = [
  { title: 'Stayin\' Alive', artist: 'Bee Gees', year: 1977, starter: true },
  { title: 'Rolling in the Deep', artist: 'Adele', year: 2010, starter: true },
  { title: 'Bohemian Rhapsody', artist: 'Queen', year: 1975 },
  { title: 'Billie Jean', artist: 'Michael Jackson', year: 1982 },
  { title: 'Like a Prayer', artist: 'Madonna', year: 1989 },
  { title: 'Smells Like Teen Spirit', artist: 'Nirvana', year: 1991 },
  { title: 'No Limit', artist: '2 Unlimited', year: 1993 },
  { title: 'Wonderwall', artist: 'Oasis', year: 1995 },
  { title: 'Wannabe', artist: 'Spice Girls', year: 1996 },
  { title: 'Torn', artist: 'Natalie Imbruglia', year: 1997 },
  { title: '...Baby One More Time', artist: 'Britney Spears', year: 1998 },
  { title: 'Oops!... I Did It Again', artist: 'Britney Spears', year: 2000 },
  { title: 'Mr. Brightside', artist: 'The Killers', year: 2004 },
  { title: 'Crazy', artist: 'Gnarls Barkley', year: 2006 },
  { title: 'Umbrella', artist: 'Rihanna', year: 2007 },
  { title: 'Poker Face', artist: 'Lady Gaga', year: 2008 },
  { title: 'Titanium', artist: 'David Guetta ft. Sia', year: 2011 },
  { title: 'Happy', artist: 'Pharrell Williams', year: 2013 },
  { title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars', year: 2014 },
  { title: 'Shape of You', artist: 'Ed Sheeran', year: 2017 },
  { title: 'Watermelon Sugar', artist: 'Harry Styles', year: 2020 },
];
tracks.forEach((t, i) => addQ(r4, i, t.starter ? { starter: true } : {}, { title: t.title, artist: t.artist, year: t.year, spotifyUrl: '' }));

// ---------- Ronde 5: Quotes ----------
const r5 = addRound(4, 'quotes', 'Van wie is deze quote?', { rules: ['Van wie is deze quote? Kies de juiste afzender uit de vier opties.', 'Fout = 3 slokken · goed = safe.', 'Goed geraden? Dan neemt de host een shotje! 🥃'] });
addQ(r5, 0, { quote: 'Ik kom eraan, ben er over 5 minuten (gestuurd vanuit bed)', date: '12 mrt 2024', points: 10, options: ['Sjon', 'Piet', 'Dirk', 'Lisa'] }, { sender: 'Sjon' });
addQ(r5, 1, { quote: 'Wie neemt er bier mee? Ik heb geen geld maar wel gezelligheid', points: 10, options: ['Piet', 'Sjon', 'Lisa', 'Dirk'] }, { sender: 'Piet' });

// ---------- Ronde 6: Beste momenten ----------
const r6 = addRound(5, 'moments', 'Beste momenten', { rules: ['Stem anoniem op het beste moment.', 'De winnaar mag een ludieke opdracht uitdelen!'] });
addQ(r6, 0, {
  category: 'Beste verjaardag', nominees: [
    { title: 'Kandidaat 1', description: '…', persons: '' },
    { title: 'Kandidaat 2', description: '…', persons: '' },
    { title: 'Kandidaat 3', description: '…', persons: '' },
    { title: 'Kandidaat 4', description: '…', persons: '' },
  ],
}, {});
addQ(r6, 1, {
  category: 'Mooiste herinnering', nominees: [
    { title: 'Kandidaat 1', description: '…', persons: '' },
    { title: 'Kandidaat 2', description: '…', persons: '' },
    { title: 'Kandidaat 3', description: '…', persons: '' },
    { title: 'Kandidaat 4', description: '…', persons: '' },
  ],
}, {});
addQ(r6, 2, {
  category: 'Leukste weekend', nominees: [
    { title: 'Kandidaat 1', description: '…', persons: '' },
    { title: 'Kandidaat 2', description: '…', persons: '' },
    { title: 'Kandidaat 3', description: '…', persons: '' },
    { title: 'Kandidaat 4', description: '…', persons: '' },
  ],
}, {});

for (const n of ['Sjon', 'Piet', 'Dirk']) {
  db.prepare('INSERT INTO players (quiz_id,name,token) VALUES (?,?,?)').run(qid, n, crypto.randomBytes(16).toString('hex'));
}
console.log('Testquiz aangemaakt! Code: TEST00');
