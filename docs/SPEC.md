# Conquest buddy – spec

Eget strategispel (realtid, uppifrån och snett, isometriskt rutnät) för mobil i stående läge. Eget namn, egna folk och egen grafik som ritas i kod. Inget kopieras från andra spel. Mobil-först PWA, helt lokal.

## Grundprincip
**Spelaren bestämmer vad och var, spelet sköter hur.** Strategi = beslut, inte klick.
- Placera ett bygge, så går lediga bybor dit av sig själva (närmaste byggare till närmaste bygge, byggena i den ordning de placerades).
- Fördela folk med staplar (mat, trä, guld, sten och högst antal byggare). Spelet flyttar en bybo i taget till närmaste resurs, värderad efter avståndet till närmaste upplag.
- Automatiken ska vara bra men inte bäst: egna beslut (upplag nära resurserna, rätt fördelning) ger mer.
- Paus där man ändå kan ge order. Tre hastigheter.

## Styrning (stående, en hand)
- Ett finger drar kartan, nyp zoomar, 🔍 växlar zoom. Tryck väljer, dubbeltryck väljer alla av samma sort på skärmen, håll kvar (350 ms) och dra = markeringsruta.
- Med enheter valda: tryck på resurs = samla, på bygge = bygg, på mark = gå.
- Byggläget: spöket står mitt på kartan och börjar på närmaste lediga plats; kartan dras under det. Grönt/rött. ✓ Bygg / ✕ Avbryt nere vid tummen.
- Panelen nedtill: det valda och knappar för det, 💤 lediga, ⚖ Fördela, 🏰 hem, 🔍. Toppraden: resurser, befolkning, paus, meny.
- Rutnät på kartan (av/på under Meny), tydligare i byggläget.
- Bakåt: arket → byggläget → markeringen (`nav.js`).

## Världen (0.3)
- Tre kartstorlekar från ett frö: liten 40 × 52, mellan 48 × 64, stor 64 × 88 rutor. Gräs, sand, vatten (sjöar), skogar. Vadställe grävs om baserna inte når varandra.
- Rättvis start: bär, guld, sten och en skogsdunge nära båda baserna; rikare resurser längre bort (fler på större kartor).
- Dimma i två lager: svart = aldrig sett, mörkt = sett men inte nu. Motståndarens enheter syns bara där du ser.
- Ett annat folk i norr. Upptäcks det kommer ett meddelande med väderstreck.

## Karttyper och utrymme (0.4, användaren 2026-12-23)
- Inga båtar än: varje landbit kopplas till basen med vadställen (`connect()`), testat för alla typer och storlekar.
- Fyra slumpade stilar med egna namn (`MAPS`): Fastland, Skogsland, Sjöland, Stäpp. Utrymme (`DENS`): Öppen, Normal, Tät styr gläntan runt baserna (12/10/7 rutor), skog och vatten.

## Teknikträd (0.4)
- Tio uppgraderingar (`TECH` i `game.js`), forskas en gång i en byggnad, samma slags effekter som länderna (`mods()`). Motståndaren forskar på Normal och Svår.

## Enheter, flera motståndare och testläge (0.5, användaren 2026-12-23)
- Alla enheter: Kasern spjutman, bågskytt, svärdsman, armborstskytt, hakeskytt (Rike), fältskär (helar). Stall lätt ryttare, riddare (Fäste), spejare. Gjuteri murbräcka (bara byggnader, tål pilar) och kanon. Egna siffror.
- Uppgraderingar för enheterna: Långa pikar, Belägringskonst (utöver 0.4).
- 1 motståndare på liten karta, upp till 2 på mellan och 3 på stor. Motståndarna är allierade mot spelaren; seger när alla stadskärnor fallit. Färger röd, lila, orange.
- Motståndaren murar in sin bas på Normal och Svår (aldrig så att den stänger sin väg till spelaren: biten blir en port).
- Kartan hugger stigar genom skogen så att ingen bas är instängd (även i gamla sparade spel).
- Mur runt basen ramas in med zoomen: ringen följer det som syns på skärmen tills spelaren trycker Bygg mur.
- Minikartan: tryck och dra, kartan följer fingret.
- Testläge under Nytt spel: mitt i en match (Rike, alla uppgraderingar, baser, arméer, murar, utforskad karta). Märks i sparningen (`dev`).

## Länder (0.3, användaren 2026-12-23)
- Åtta länder med två fördelar var ur historien (egna siffror): Sverige, England, Frankrike, Ryssland, Spanien, Mongoliet, Kina, Osmanska riket (`CIVS` i `game.js`). Motståndaren får ett annat land.

## Ekonomi och tidsåldrar (0.3)
- Resurser: mat, trä, guld, sten. Bybor bär 10 och lämnar av vid närmaste upplag som tar emot sorten.
- Tidsåldrar **Läger → Bygd → Fäste → Rike** (egna namn), forskas i stadskärnan. Varje ålder: +10 % insamling, +15 % liv på byggnader, soldater +10 % liv och +1 skada.
- Ekonomi: Stadskärna, Hus, Kvarn, Sågverk, Gruvläger. Försvar: Mur, Port (bara ägaren går igenom), Torn (Bygd), "Mur runt basen" (ring med en port per sida). Armé: Kasern (Bygd: spjutman, bågskytt), Stall (Bygd: ryttare, spejare), Gjuteri (Fäste: kanon).

## Strid (0.3)
- Enheter har liv, skada, räckvidd och tid mellan slag. Spjutmän slår hårt mot ryttare, ryttare mot bågskyttar och kanoner, bågskyttar mot spjutmän; kanoner mot byggnader.
- Stillastående soldater anfaller fiender inom synhåll. Torn och stadskärnor skjuter. ⚔ Anfall skickar soldaterna mot närmaste kända fiendebyggnad, 🏰 Hem samlar dem.
- Motståndaren: samlar, bygger hus och upplag, kaserner och torn, går upp i ålder och anfaller i vågor som växer. Svårighet (lätt, normal, svår) styr insamling, första anfallet (12, 8, 5,5 min), hur ofta, hur stort och hur långt den utvecklas. Murar som står i vägen slås sönder.
- Larm när fiendens soldater syns nära dina byggnader. Seger/förlust när en stadskärna faller.

## Sparplatser (0.3)
- Tre platser (`cb.game`, `cb.game2`, `cb.game3`), byts under Meny → Sparade spel. Backup-filen tar med alla tre.

## Teknik
- Canvas 2D (inte WebGL): sprites tecknas i kod en gång vid start (skuggning, ljus från vänster) och kopieras med `drawImage`. Bara synliga rutor ritas. Högst 30 bilder/s, inget när inget rör sig eller appen är dold. Simulering 10 steg/s (`game.js`, ren, testad i Node).
- `game.js` logik, `render.js` ritning, `app.js` styrning och panel, `store.js` sparning, `nav.js` Bakåt, `views/menu.js` ark, `views/data.js` kortet Data.
- Sparning: tre platser (packat spel, terrängen skapas av fröet och storleken), `cb.settings`, `cb.pwd`, `cb.lang`. Var 20:e s, när appen döljs och vid pagehide.

## Säkerhet
Som de andra apparna: CSP `connect-src 'none'`, inga externa resurser, `textContent`/`el()`, `validate()` på allt som läses in, krypterad backup-fil (U5), `sessionStorage` bara för startskyddet.

## Plan
- 0.6: fler segervillkor, båtar.
