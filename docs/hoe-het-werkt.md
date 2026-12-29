# Hoe Strafrondje nu werkt

## In het kort

1. **Account maken.** Iedereen kan een account maken en eigen quizzen bouwen. Een gewoon account mag alleen goedgekeurde spelmodi gebruiken (nu: Algemene kennis).
2. **Quiz bouwen.** Op **Rondes** zie je alle rondes en stel je per ronde regels, straf, kleuren en achtergrond in. Met **Vragen beheren** open je het vragenscherm van die ronde; het systeem maakt van elke vraag een dia. Op **Instellingen** staan de standaarden voor alle rondes en nodig je medebouwers uit op e-mailadres (zij moeten al een account hebben; er gaat geen mail uit). Wijzigingen worden vanzelf opgeslagen.
3. **Spelsessie starten.** Elke sessie is een kopie van de quiz met een eigen speelcode. Later aanpassen verandert oude uitslagen niet.
4. **Spelen.** Het grote scherm toont code en QR-code, elk team doet mee op één telefoon zonder account.
5. **Hosten.** Jij klikt (of drukt op de spatiebalk) door: vraag tonen, sluiten, onthullen, volgende. Punten en tussenstanden rekent de app uit.

## Beheer (alleen makers)

Een maker maak je zo, nadat het account via de website is geregistreerd:

```sh
npm run maker -- jouw@email.nl
```

Onder **Beheer** kun je per spelmodus instellen:

| Instelling | Effect |
|---|---|
| Actief + Nog testen | Alleen makers kunnen de modus gebruiken |
| Actief + Goedgekeurd | Iedereen kan de modus gebruiken |
| Niet actief | Niemand kan de modus toevoegen of een quiz met die modus starten. Lopende sessies gaan door |

Je kunt er een notitie bij zetten. Onder **Gedeelde quizzen** laad je de quiz van Dirk in en speel je hem proef.

## Proefrun met de quiz van Dirk

Nagespeeld op een tijdelijke database met drie testteams (de antwoorden waren vooraf bepaald). Geen browserfouten. Eindstand: Team Tap 189, Team Borrel 154, Team Bitterbal 40.

| Ronde | Vragen | Zo werkt het |
|---|---|---|
| Algemene kennis | 5 | Meerkeuze, 10 punten per goed antwoord |
| Top 10 | 5 | Teams gokken om de beurt, de host keurt goed of fout, 3 gedeelde levens |
| Funda Taxatie | 5 | Kies de vraagprijs uit vier opties, 10 punten |
| Hitster | 19 | Plaats een nummer op de gezamenlijke tijdlijn, 1 punt |
| Van wie is deze quote? | 2 | Kies de afzender, 10 punten |
| Beste momenten | 3 | Stemmen, geen punten |

![Lobby op het grote scherm](demo/06-lobby-groot-scherm.png)
![Vraag op een telefoon](demo/10-funda-telefoon.png)
![Onthulling](demo/12-funda-onthuld.png)
![Top 10](demo/12-top10-onthuld.png)
![Eindstand](demo/13-eindstand.png)

Alle beelden staan in [demo](demo/).

## Wat opviel tijdens de proefrun

- **Hitster** meldt "gewonnen" bij 10 kaarten, maar de ronde loopt daarna gewoon door tot alle 19 nummers zijn geweest.
- **Muziek** is niet getest: er is geen Spotify gekoppeld en de nummers hebben geen Spotify-link.
- **Beste momenten** bevat nog invulteksten ("Kandidaat 1", "…").
- **Quotes** heeft maar 2 vragen.
- **Funda** gebruikt stockfoto's van Unsplash, niet de woningen uit de omschrijving. Daarvoor is internet nodig.
