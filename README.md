# Pubquiz

Interactieve pubquiz-webapp: quizmaster-interface, publieksscherm en mobiele deelnemersinterface met realtime updates.

## Stack
- **Backend:** Node + Express + Socket.io + better-sqlite3 (`server/`)
- **Frontend:** Vue 3 + TypeScript + Tailwind CSS 4 + Vite (`client/`)

Laravel/Reverb is vervangen door Express/Socket.io (geen Composer beschikbaar; aantoonbaar eenvoudiger: één proces, geen aparte websocket-service, SQLite i.p.v. MySQL).

## Starten (development)

```bash
cd server && npm install && npm run seed && npm run dev   # API+socket op :3000
cd client && npm install && npm run dev                   # Vite op :5173
```

- Quizmaster: http://localhost:5173/admin — sleutel: `pubquiz-admin` (env `ADMIN_KEY`)
- Publieksscherm: http://localhost:5173/display/CODE
- Spelers: http://localhost:5173 → code invoeren (of QR op het publieksscherm scannen)
- Testdata: `npm run seed` — importeert `server/quizdata.json` als die bestaat, anders de ingebouwde voorbeeldquiz `TEST00`.

## Samen aan één quiz werken
`server/quizdata.json` bevat alle quizzen + rondes + vragen en staat in git.

```bash
npm run export   # schrijf huidige quizdata naar quizdata.json → commit + push
npm run import   # laad quizdata.json in je lokale database (overschrijft op code)
```

Workflow: jij of een mede-host past de quiz aan in de admin → `npm run export` → `git add -A && git commit && git push`. De ander doet `git pull` → `npm run import` → server herstarten. Uploads (eigen foto's/video's) zitten niet in de export; deel die apart of gebruik URL's.

## Productie

```bash
cd client && npm run build   # bouwt naar client/dist
cd server && npm start       # serveert API + gebouwde client op :3000
```

## Werking
- Socket.io pusht de volledige publieke state bij elke wijziging; deelnemers krijgen een eigen kanaal met hun timeline/eigen antwoord. Polling-fallback elke 4s bij verbroken websocket; herconnect via `pq_session` in localStorage.
- Antwoorden worden pas in `state.question.answer` meegestuurd na `reveal` (server-side verborgen).
- Scores: `server/game.js` bevat per rondetype een scoringmodule; handmatige correcties via `adjustments` of per-antwoord score-override in admin.
- Uploads (foto/video) gaan naar `server/uploads/` via `MediaInput`/`MediaView`.
- Nieuw rondetype toevoegen: entry in `ROUND_TYPES` (client + server), scoring in `game.js`, en `Play*`/`Disp*` component in `client/src/rounds/`.

## Spotify Connect (optioneel)
Bij Hitster kan elk nummer automatisch afspelen op een Spotify-apparaat (telefoon, laptop, speaker).

**Eenmalige setup (5 min):**
1. Ga naar https://developer.spotify.com/dashboard → log in met je Spotify-account (Premium vereist voor Connect-bediening).
2. Create app → naam e.g. "Pubquiz" → Redirect URI: `http://localhost:3000/api/spotify/callback` → Web API aanvinken → Save.
3. Kopieer de **Client ID** → in de pubquiz-admin → Live-tab → plak bij "Spotify Client ID" → Opslaan.
4. Klik "Verbind met Spotify" → log in → terug in de admin.
5. Open op de quizavond Spotify op het apparaat dat muziek moet spelen (of kies het apparaat in de admin-lijst) — bij elke Hitster-vraag start het nummer automatisch; bij sluiten van de vraag pauzeert het.
6. Zonder Spotify-link op een vraag zoekt de server automatisch op artiest+titel.

**Op de MacBook draaien:** zelfde stappen (`cd server && npm install && npm run seed && npm start`, `cd client && npm install && npm run build`). Vereist Node ≥ 22.5. De `spotify.json`-sessie en `pubquiz.db` staan in `server/` en zijn per machine.
