# Online zetten, opslag en back-ups

Er is tijdens deze opdracht niets online gezet. Onderstaande stappen voer je zelf uit op een bestaande server; er is geen betaalde dienst nodig of aangemaakt.

## 1. Installeren en lokaal controleren

Gebruik Node 22.5+ met npm, bij voorkeur een actuele Node 22 LTS. Vanuit de repository:

```sh
npm run setup
npm start
```

De API, Socket.io en gebouwde webclient zijn dan beschikbaar op poort 3000. `/api/health` geeft JSON met `status: ok` als de database bereikbaar is. De API blijft onder `/api` beschikbaar voor andere clients; Vue is geen onderdeel van de serverlogica.

Maak vóór een upgrade een back-up. Genummerde migraties worden automatisch en transactioneel uitgevoerd; bestaande quizzen worden ontwerpen én behouden hun oude speelcode en runtime-data. Herhaald starten voert dezelfde migratie niet opnieuw uit. Zonder `DATA_DIR` blijft de oorspronkelijke `server/pubquiz.db` in gebruik.

## 2. Configuratie en bestaande data meenemen

Kopieer `.env.example` naar `.env`. Deze map moet niet publiek of in Git terechtkomen. Een mogelijke configuratie:

```dotenv
PORT=3000
DATA_DIR=/srv/pubquiz-data
PUBLIC_URL=https://quiz.jouwdomein.nl
```

Op Windows kan `DATA_DIR=C:/Quizdata` zijn. Relatieve paden zijn relatief aan de repository. Bestaande omgevingsvariabelen winnen van `.env`. Het testsysteem slaat `.env` over.

Stop de oude app voordat je opslag verplaatst. Kopieer de **hele** oude gegevensmap naar `DATA_DIR`, inclusief `pubquiz.db`, eventuele WAL/SHM-bestanden, `uploads/` en makergebonden `spotify-<id>.json`. Controleer de kopie voordat je de app met de nieuwe map start. Verwijder de oorspronkelijke data niet zolang de nieuwe installatie niet gecontroleerd is. Een lege nieuwe map is een lege nieuwe installatie, geen automatische import van de oude database.

`DATA_DIR` moet beschrijfbaar zijn voor het serveraccount en niet door de webserver als bestandenmap worden gepubliceerd. Alleen `uploads/` wordt door de app publiek geserveerd, met inhoudscontrole bij upload en `nosniff`. Bewaar daar geen vertrouwelijke bestanden. Accounts, sessietokens, Spotify-tokens en backups horen nooit onder een publiek webpad.

Gebruik geen `ADMIN_KEY` op een publieke server. De oude standaard `pubquiz-admin` werkt niet meer. Maak een account op de website en promoveer alleen de bedoelde accounts:

```sh
npm run maker -- email@adres.nl
```

Een vergeten wachtwoord herstel je lokaal via `npm run wachtwoord -- email@adres.nl`; de invoer is verborgen, bestaande accountsessies vervallen. Er is geen herstelmail.

## 3. HTTPS en reverse proxy

Plaats een reverse proxy met een geldig HTTPS-certificaat voor Node en stel `PUBLIC_URL` op hetzelfde canonieke HTTPS-adres in. Laat de proxy de oorspronkelijke `Host` en `X-Forwarded-Proto` doorgeven en ondersteun WebSocket-upgrades voor `/socket.io/` en gewone HTTP-verzoeken voor polling. Stuur `/api`, `/uploads`, `/socket.io` én de webclient door naar hetzelfde Node-proces. Browser en API moeten dezelfde oorsprong gebruiken.

Node vertrouwt alleen loopback-proxies voor Express proxyheaders. Bij een containerproxy kan `PUBLIC_URL` het publieke schema/adres bepalen zonder willekeurige forwardheaders te vertrouwen. Accountcookies zijn via HTTPS `Secure`, naast `HttpOnly` en `SameSite=Lax`. HTTP is alleen geschikt voor vertrouwd lokaal testen. Zet een publieke HTTP-ingang bij de proxy om naar HTTPS; publiceer de rechtstreekse Node-poort niet op internet.

De uploadlimiet van de proxy moet iets boven 100 MB liggen voor multipart-overhead. De app begrenst afbeeldingen op 10 MB en video's op 100 MB, controleert de inhoud en weigert SVG/HTML. Ruim achtergebleven bestanden in `incoming/` eventueel op als de app gestopt is.

Gebruik een procesbeheerder van het besturingssysteem voor automatisch starten en herstarten. Draai **één** Node-proces op **één** SQLite-database. Gebruik niet meerdere replicas of clusterworkers: socketkamers, rate limits en Spotify-authverzoeken worden deels in het geheugen beheerd. Limiteer bij een publieke installatie ook verkeer op proxyniveau. De applicatielimiet voor meedoen laat 60 spelers vanaf hetzelfde netwerk toe; registreren/inloggen heeft strengere limieten.

## 4. Docker, optioneel

```sh
docker build -t pubquiz .
docker volume create pubquiz-data
docker run --name pubquiz -p 3000:3000 -v pubquiz-data:/data -e PUBLIC_URL=https://quiz.jouwdomein.nl pubquiz
```

Plaats ook hier HTTPS voor de container. Zonder HTTPS gebruik je lokaal `PUBLIC_URL=http://localhost:3000` of laat je hem weg; een Secure-cookie kan niet via gewone HTTP worden gebruikt. Het named volume bewaart accounts, sessies en uploads bij vervanging van de container. Bij een bind mount moet de map beschrijfbaar zijn voor de containergebruiker `node` (doorgaans uid 1000). Een poortwijziging vereist overeenkomstige aanpassing van `PORT` en de poortmapping.

De image bouwt de client en installeert uitsluitend productieafhankelijkheden op de server. De container draait niet als root en heeft een healthcheck. `.dockerignore` houdt lokale databases, uploads, tokens en `.env` buiten de buildcontext. De Docker-engine ontbreekt in de lokale ontwikkelomgeving van deze opdracht: een lokale containerstart is niet geverifieerd. GitHub Actions bevat wel een Docker-buildjob.

## 5. QR en installatie op telefoon

De QR gebruikt eerst `PUBLIC_URL`. Zonder die variabele gebruikt hij het adres waarop het grote scherm is geopend. Alleen voor hostnaam `localhost` wordt een IPv4-netwerkadres gekozen; WSL-, Docker-, VirtualBox-, VMware- en gangbare VPN/tunneladapters worden overgeslagen. Bij meerdere fysieke netwerken kies je liever zelf het juiste adres door het scherm op dat LAN-adres te openen. Voor development over het LAN moet ook Vite op het LAN luisteren, bijvoorbeeld met `npm --prefix client run dev -- --host 0.0.0.0`.

Via HTTPS kan de website aan het beginscherm worden toegevoegd via het browser-/delen-menu. Manifest, 192/512-pixel-iconen en een minimale netwerkserviceworker zijn aanwezig. Er wordt geen API-, account- of antwoorddata offline gecachet. Deelnemen en antwoorden vereisen een verbinding. Een fysieke iOS/Android-installatie is niet lokaal getest; manifest en iconen zijn wel automatisch gecontroleerd.

## 6. Back-up en herstel

1. Stop het Node-proces of de container op een rustig moment.
2. Kopieer de volledige `DATA_DIR` naar een aparte, beveiligde back-uplocatie. Neem de database, uploads en Spotify-instellingen samen mee.
3. Bewaar ook de gebruikte appversie en configuratie, zonder geheimen in Git op te nemen.
4. Start de app weer en controleer `/api/health`, inloggen, eigen quizzen en een vorige uitslag.
5. Oefen herstellen in een **aparte map en testinstallatie**. Bewaar de bestaande productiegegevens apart voordat je een herstelkopie inzet.

Maak geen losse kopie van alleen een actief WAL-databasebestand: lopende transacties kunnen dan ontbreken. Voor een consistente warme back-up is een SQLite-online-back-upprocedure nodig; deze basis levert alleen de eenvoudige, gestopte-volledige-map-procedure. Bewaar back-ups versleuteld, beperk toegang en test ze regelmatig.

`npm run export` is alleen het gedeelde maker-/testontwerpformaat. Het bevat geen gewone gebruikersquizzen, accounts of volledige speelhistorie en is dus geen productieback-up. `npm run import` behoudt bestaande sessiesnapshots, maar pas gedeelde ontwerpen niet zonder back-up aan.

## Nog handmatig te controleren vóór publieke ingebruikname

- HTTPS, WebSocket/polling en persistente volumes op de gekozen server.
- Werkelijk herstel van een volledige productieachtige back-up.
- Spotify-koppeling met een echt makeraccount en afspeelapparaat; oude gedeelde tokens worden niet automatisch overgenomen.
- Installatie en spelverloop op fysieke telefoons en de beoogde beamer.
- De actuele uitslag van alle CI-jobs; een lokale geslaagde Windows-test bewijst geen remote Docker/macOS-run.
