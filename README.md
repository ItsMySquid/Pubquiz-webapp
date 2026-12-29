# Strafrondje

Een quizplatform met accounts, eigen quizontwerpen en afzonderlijke spelsessies. Spelers hebben geen account nodig en gebruiken standaard één telefoon per team.

## Stack en starten

Node.js **22.5 of hoger** (aanbevolen: actuele Node 22 LTS), Express, Socket.io en ingebouwd `node:sqlite`; Vue 3, TypeScript, Tailwind 4 en Vite. Geen `better-sqlite3`, externe database of betaalde dienst nodig. De npm-opdrachten gebruiken de SQLite-vlag die oudere Node 22-versies nodig hebben.

Vanuit de hoofdmap, op Windows en macOS:

```sh
npm run setup
npm start
```

Open `http://localhost:3000`. Registreer een account en maak een quiz. Een lege installatie bevat bewust geen standaardaccount, beheersleutel of automatisch geïmporteerde persoonsgegevens.

Optioneel: kopieer `.env.example` naar `.env` en pas de waarden aan. Bestaande omgevingsvariabelen gaan voor. Relatieve `DATA_DIR`-paden zijn relatief aan de repository, onafhankelijk van de werkmap. Zonder `DATA_DIR` blijft bestaande opslag in `server/` behouden. Zet voor blijvend gebruik database en uploads buiten de code; verplaats bestaande data niet zonder back-up. Zie [online zetten](docs/online-zetten.md).

| Variabele | Betekenis |
|---|---|
| `PORT` | HTTP-poort, standaard 3000 |
| `DATA_DIR` | Map voor `pubquiz.db`, uploads, tijdelijke uploads en makergebonden Spotify-instellingen |
| `PUBLIC_URL` | Canoniek publiek adres, inclusief `https://`, zonder subpad; gebruikt voor QR en cookiebeveiliging |
| `ADMIN_KEY` | Alleen een expliciet ingestelde lokale testsleutel; nooit nodig voor gewone accounts en niet instellen op een publieke server |

## Accounts en rollen

Registratie: naam, e-mailadres en wachtwoord van minimaal 10 tekens. Wachtwoorden krijgen een eigen scrypt-salt. De server bewaart alleen een hash van het account-sessietoken; cookies zijn `HttpOnly`, `SameSite=Lax` en onder HTTPS `Secure`. Elke beheerroute controleert eigendom, ook indirecte id's. Een vreemd id geeft 404. Quizzen zonder eigenaar zijn alleen toegankelijk voor makers.

```sh
npm run maker -- email@adres.nl
npm run wachtwoord -- email@adres.nl
```

Registreer het account eerst via de website. Wachtwoord wijzigen vraagt tweemaal verborgen invoer in een interactieve terminal en beëindigt bestaande accountsessies. Er is geen wachtwoordherstel per e-mail. De makerrol is niet via de website toe te kennen.

## Schermen en quizverloop

- `/`: speelcode en teamnaam invoeren, of een account maken.
- `/inloggen`, `/registreren`: accountschermen.
- `/quizzen`: eigen quizzen, dupliceren, verwijderen en eerdere sessies/uitslagen.
- `/spelmodi`: uitleg en beschikbaarheid.
- `/beheer` (alleen makers): spelmodi beoordelen (nog testen of goedgekeurd), actief of inactief zetten, en de gedeelde quiz uit `quizdata.json` inladen en proefspelen. Een inactieve modus kan niemand toevoegen of starten.
- `/quiz/:id`: bouwer met de tabbladen **Rondes** (overzicht met per ronde regels, straf, kleuren en achtergrond; **Vragen beheren** opent het vragenscherm met dia-voorbeeld) en **Instellingen** (standaarden voor timer, punten en straf, deelname, logo en medebouwers). Wijzigingen worden automatisch opgeslagen.
- Medebouwers: de eigenaar nodigt een bestaand account uit op e-mailadres (er wordt geen mail verstuurd). Zij bewerken en spelen; verwijderen en uitnodigen blijft bij de eigenaar. Testmodi starten vraagt de makerrol. Er is geen live samenwerken: ververs om wijzigingen van een ander te zien.
- `/host/:sessie`: huidig beeld, juist antwoord, volgende stap, antwoorden, punten en deelnemers. De spatiebalk bedient de hoofdknop, behalve tijdens invoer.
- `/scherm/:code`: groot scherm en QR-code.
- `/speel/:code`: telefoon, zonder account.

De oude `/admin`, `/admin/quiz/:id`, `/display/:code` en `/play/:code` verwijzen door. Een oud quiz-id dat een ontwerp aanduidt is geen nieuw sessie-id.

Een quizontwerp bevat rondes, vragen, instellingen en een thema. Een nieuwe sessie kopieert het ontwerp naar de bestaande runtime-tabellen: eigen code, voortgang, deelnemers, antwoorden en punten. Latere ontwerpwijzigingen veranderen die kopie niet. Herstarten betekent een **nieuwe sessie**, niet de oude uitslag wissen. Quiz verwijderen vraagt expliciet bevestiging dat alle sessies en uitslagen verdwijnen.

De timer is server-gestuurd, met quiz-, ronde- en vraaginstellingen. Standaard 30 seconden, 0 is onbeperkt; Top 10 en dia's hebben geen timer. De opgeslagen eindtijd blijft geldig na herstart. De server gebruikt maximaal 500 ms speling. De telefoon gebruikt verstreken monotone tijd vanaf de meegestuurde servertijd. De host kan sluiten of 15 seconden toevoegen.

Antwoorden worden pas na onthulling gedeeld. Geheime totaalscores blijven verborgen tot een toegestane stand; de eindstand is altijd zichtbaar. Socket.io verzendt volledige toestand, apart voor groot scherm en voor iedere speler. Een eigen lokaal opgeslagen spelertoken is nodig om te hervatten; een dubbele naam levert 409 op en nooit andermans token.

## Spelmodi en vormgeving

Algemene kennis is beschikbaar voor iedereen: 2–6 opties, waar/niet waar en open vragen met handmatige beoordeling. Funda, Hitster, Quotes, Moments en Top 10 hebben status `test` en zijn alleen toe te voegen door makers. Top 10 blijft door de host beoordeeld.

Server en client ontdekken `modes/*/index` automatisch. Zie [een spelmodus toevoegen](docs/spelmodus-toevoegen.md). Aanpassen van status is één regel in de servermodus. Ontwerpen mogen onvolledig worden opgeslagen; starten vereist geldige vragen.

Vormgevingswaarden staan in `client/src/tokens.css`; de quiz bewaart een thema-object voor achtergrond, vlakken, tekst, twee accenten, lettertype en logo. Licht/donker zijn inbegrepen. Basiscomponenten staan in `components/base/`. Het gedeelde `SlideCanvas` gebruikt dezelfde modusweergaven voor bouwer, host en beamer. Dia's ondersteunen tekst, beeld naast tekst en beeldvullend. Rondes en dia's zijn te dupliceren en te verplaatsen met knoppen of slepen **binnen hun lijst**; elementen zijn niet vrij te slepen.

## Testen

```sh
npx playwright install chromium
npm test
```

`npm test` draait serverlogica/rechten op een tijdelijke database en daarna Chromium met een aparte tijdelijke API, host, groot scherm en drie telefoons van 390 pixels. Het scenario controleert vooraf berekende scores A=20, B=0, C=0, autosavefouten, pauzedia en hervatten na verversen. Los draaien: `npm run test:server`, `npm run test:browser`. Productiebuild inclusief strikte Vue/TypeScript-controle: `npm --prefix client run build`.

Gemeten lokale HTTP-belastingstest met 60 gelijktijdige deelnemers, zonder verloren antwoorden: meedoen totaal 261,5 ms; antwoorden mediaan 261,1 ms, p95 474,1 ms, maximum 500,4 ms. Dit is één lokale meting, geen internetgarantie; iedere test-run rapporteert een nieuwe meting.

Tests gebruiken nooit de echte database of `.env`. Browsertests reserveren poorten 3009 en 5178 en weigeren bestaande servers te hergebruiken. GitHub Actions draait `npm test` op Linux, Windows en macOS en bouwt daarnaast de Dockerfile. Een geslaagde lokale Windows-run is geen bewijs dat de remote CI of een echte iPhone al is getest.

Screenshots ontstaan in `test-results/`. Met de omgevingsvariabele `CAPTURE_SCREENS=1` schrijft de browsertest de gevraagde opleverbeelden naar `docs/screenshots/`. De logo's en iconen staan in `client/public/`: `logo.png` (web), `favicon.png` en `icon-*.png` / `apple-touch-icon.png` (app).

## Bestaande gedeelde quizdata

```sh
npm run import
npm run export
```

`server/quizdata.json`, inclusief `TEST00`, blijft ondersteund. Import werkt op het gedeelde ontwerp; bestaande sessiemomentopnamen en uitslagen blijven behouden. Export bevat alleen makerontwerpen en ontwerpen zonder eigenaar, nooit gewone gebruikersquizzen. Uploadbestanden zitten niet in JSON en moeten apart worden meegenomen. JSON-export is **geen volledige back-up** van accounts en sessies. Controleer gedeelde inhoud op persoonsgegevens voordat je die commit.

## Spotify, optioneel en alleen makers

De maker configureert in de hostbediening een Spotify Client ID, koppelt zijn eigen account en kiest een apparaat. Gebruik als callback het adres waarop je de app opent plus `/api/spotify/callback`; achter een HTTPS-proxy moet die het oorspronkelijke protocol doorgeven. Spotify vereist een geschikte ontwikkelaarsapp en een account met afspeelrechten. Zonder koppeling werkt de quiz zonder automatisch afspelen.

Koppelingen zijn per maker geïsoleerd in `spotify-<id>.json` onder `DATA_DIR`. Een sessie gebruikt alleen de koppeling van de eigenaar. De oude gedeelde `spotify.json` blijft behouden maar wordt bewust niet automatisch aan iemand toegewezen: makers moeten opnieuw koppelen. Externe Spotify-weergave/afspelen is niet met een echt account getest.

## Grenzen van deze basis

- Eén serverproces en één SQLite-bestand; geen multi-instance hosting of gelijktijdige bewerkconflictoplossing.
- Rate limits staan in geheugen en beginnen opnieuw na een serverherstart. Geen e-mailverificatie of herstelmail.
- De site is via HTTPS installeerbaar via browser/delen-menu, met manifest en iconen. Een actieve verbinding blijft nodig; geen offline antwoorden of synchronisatie.
- De vijf testmodi blijven testversies. Geen verdere spelregelverbeteringen of nieuwe modi.
- Interactieve wachtwoordreset, echte Spotify-apparaten, fysieke iOS/Android-installatie en Docker-runtime zijn niet end-to-end lokaal geverifieerd. Docker ontbreekt in de uitvoeromgeving; CI bevat een buildcontrole.
- Geen online deployment uitgevoerd en geen betaalde diensten aangemaakt.

## Acceptatiecontrole van deze oplevering

Lokaal geverifieerd op Windows met Node 24.18.0: `npm run setup`, productiebuild/TypeScript, **24 servertests en 8 browsertests** slagen. `npm audit` rapporteert nul bekende kwetsbaarheden in alle drie dependencybomen. CI-resultaten, Docker-runtime en fysieke apparaten vallen niet onder deze lokale uitslag.

| # | Resultaat | Testnaam / bewijs |
|---|---|---|
| 1 | Geslaagd | `platform: create account and quiz in builder, play two rounds with screen and three phones, reconnect and verify final score` |
| 2 | Geslaagd | Dezelfde browsertest: drie afzonderlijke contexten van 390 px; A=20, B=0, C=0 |
| 3 | Geslaagd | `acceptance 1-4 and bugs 4/7: full two-round game, slides, snapshot isolation and clean replay` |
| 4 | Geslaagd | Dezelfde servertest: nieuwe code, lege deelnemers/scores, eerste uitslag behouden |
| 5 | Geslaagd | `rights: every quiz, round, question, answer and player management route rejects foreign ids` |
| 6 | Geslaagd | `roles: only makers can edit ownerless quizzes, add test modes and access Spotify` |
| 7 | Geslaagd | `acceptance 7: server deadline survives a restart and rejects an answer two seconds late` |
| 8 | Geslaagd | `bug 9 and acceptance 8: player receives only personalized socket state, no answers or secret scores`; ook handmatige tussenstand tijdens een gesloten maar niet onthulde vraag |
| 9 | Geslaagd | Volledige browsertest: host, scherm en telefoon herladen tijdens een vraag |
| 10 | Geslaagd | `acceptance 10 and legacy e2e: TEST00 imports and plays all six modes using host-judged Top 10` |
| 11 | Geslaagd | Tests met prefix `bug 1`, `bug 2`, `bug 3`, `bug 5`, `bug 6`, `bug 8`, `bug 9`, plus `acceptance 1-4 and bugs 4/7` en de herstarttest; lobby gecontroleerd op beide gevraagde resoluties |
| 12 | Geslaagd | `acceptance 12: sixty concurrent players join and answer without loss`; lokale reactietijden hierboven, nieuwe meting bij iedere run |

Screenshots staan in [docs/screenshots](docs/screenshots): start op laptop/telefoon, inloggen, registreren, quizoverzicht, spelmodi, bouwer, host, groot scherm en speler op laptop/telefoon. Alleen tijdelijke testgegevens zijn afgebeeld.

## Waar zijn we?: de kaart

De kaart komt van OpenStreetMap (via Leaflet). Er is geen sleutel of instelling nodig, maar het grote scherm, de telefoons en de bouwer hebben wel internet nodig. De bronvermelding op de kaart moet zichtbaar blijven; zie het [gebruiksbeleid](https://operations.osmfoundation.org/policies/tiles/). Voor zwaarder gebruik kun je een andere tegelserver instellen in `client/.env` en opnieuw bouwen:

```
VITE_MAP_TILES=https://voorbeeld.nl/{z}/{x}/{y}.png
VITE_MAP_ATTRIBUTION=© Naam van de aanbieder
```
