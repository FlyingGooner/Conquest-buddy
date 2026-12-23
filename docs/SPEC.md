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

## Världen (0.1)
- Karta 48 × 64 rutor från ett frö: gräs, sand, vatten (sjöar), skogar. Vadställe grävs om baserna inte når varandra.
- Rättvis start: bär, guld, sten och en skogsdunge nära båda baserna; rikare resurser längre bort.
- Dimma i två lager: svart = aldrig sett, mörkt = sett men inte nu. Motståndarens enheter syns bara där du ser.
- Ett annat folk med stadskärna och hus någonstans i norr. Upptäcks det kommer ett meddelande med väderstreck. Står still i 0.1.

## Ekonomi (0.1)
- Resurser: mat, trä, guld, sten. Bybor bär 10 och lämnar av vid närmaste upplag som tar emot sorten.
- Byggnader: Stadskärna (allt, +5), Hus (30 trä, +5), Kvarn (60 trä, mat), Sågverk (60 trä, trä), Gruvläger (60 trä, guld och sten).
- Bybo: 50 mat, 12 s. Kö på 10; håll = 5; "Hela tiden".
- Tidsålder 1 **Läger**. Senare: **Bygd**, **Fäste**, **Rike** (egna namn).

## Teknik
- Canvas 2D (inte WebGL): sprites tecknas i kod en gång vid start (skuggning, ljus från vänster) och kopieras med `drawImage`. Bara synliga rutor ritas. Högst 30 bilder/s, inget när inget rör sig eller appen är dold. Simulering 10 steg/s (`game.js`, ren, testad i Node).
- `game.js` logik, `render.js` ritning, `app.js` styrning och panel, `store.js` sparning, `nav.js` Bakåt, `views/menu.js` ark, `views/data.js` kortet Data.
- Sparning: `cb.game` (packat spel, terrängen skapas av fröet), `cb.settings`, `cb.pwd`, `cb.lang`. Var 20:e s, när appen döljs och vid pagehide.

## Säkerhet
Som de andra apparna: CSP `connect-src 'none'`, inga externa resurser, `textContent`/`el()`, `validate()` på allt som läses in, krypterad backup-fil (U5), `sessionStorage` bara för startskyddet.

## Plan
- 0.2 strid (spjutmän, bågskyttar, ryttare), motståndaren bygger och anfaller, larmklocka.
- 0.3 tidsåldrar och teknikträd, murar ("mur runt basen" som uppgift), torn.
- 0.4 flera motståndare, egna folk med fördelar, kartyper, segervillkor.
