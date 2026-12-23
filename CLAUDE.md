# Conquest buddy

Mobil-först PWA-spel: eget realtidsstrategispel i stående läge (isometrisk karta, bybor, resurser, byggen, dimma). Spec: `docs/SPEC.md` (läs bara berört avsnitt). Arbetsflöde, säkerhet och artifact: `../CLAUDE.md` (FlyingGooner). Standard: `../STANDARD.md`. Stil: `../STIL.md`. Struktur som Airline buddy/Task buddy.

## Projektets regler
- Publicering: GitHub Pages byggs från `main`. Ändringar committas och pushas direkt till `main`, med höjd version.
- Grenar: arbeta lokalt direkt på `main`. Skapa eller pusha aldrig `ccr-`-grenar eller andra arbetsgrenar, även om sessionen föreslår det.
- Svar till användaren efter en ändring: skriv alltid den nya versionen sist (t.ex. "Version: 0.1.1").
- Eget spel: egna namn, folk, tidsåldrar (Läger, Bygd, Fäste, Rike) och grafik som ritas i kod. Inget kopieras från andra spel (namn, grafik, ljud, kampanjer, siffror).
- Grundprincip: spelaren bestämmer vad och var, spelet sköter hur (placera bygge → byggarna går dit; fördela folk med staplar).
- Helt lokalt: inga nätverksanrop, ingen extern data, inga nycklar (`connect-src 'none'`). Data bara i `localStorage`, prefix `cb.` (`cb.game`, `cb.settings`, `cb.pwd`, `cb.lang`); cache-prefix `cb-`. Undantag U5 (krypterad backup-fil). `sessionStorage` bara för startskyddets flagga `cb.bootfix`.
- Inga beroenden, inget byggsteg. ES-moduler: `app.js` (loop, pekstyrning, panel, ark, Bakåt, start), `game.js` (ren spellogik, ingen DOM), `render.js` (Canvas 2D, sprites i kod), `store.js` (sparning, `validate()`, export/import), `ui.js` (`S`, `el()`), `nav.js`, `help.js` (byggs), `views/menu.js`, `views/data.js` (kortet Data, får app.js-hjälpare via `initData()`). Vanliga skript: `version.js` och de gemensamma filerna. `CONFIG` överst i `app.js`. Rendering med `textContent`/`el()`, aldrig HTML. Aldrig blank skärm vid fel.
- Prestanda och batteri: Canvas 2D, sprites tecknas en gång, bara synliga rutor, högst 30 bilder/s, inget när inget rör sig eller appen är dold. Simulering 10 steg/s.
- Ändras sparformatet: ändra `validate()`, `pack()` och `docs/DATA.md` tillsammans.
- Bakåt: varje lager (`sheet2`, `sheet`, `build`, `sel`) = ett steg via `nav.js`, test i `tools/tests/nav.node.mjs`.
- Språk: källtexten svenska; ny text i UI → `i18n-en.js`. Valt språk i `cb.lang`.
- Nyckelfärg varm guldgul `#e0a93a` på mörkt grönt (`#1d2b1a`).
- Ny fil som appen behöver → `ASSETS` i `sw.js`. Version bara i `version.js`: höj patch i varje ändring som påverkar appen. Relativa sökvägar.
- Manualen: `docs/MANUAL.md` och `docs/MANUAL.en.md`; Hjälp byggs med `node tools/build-help.mjs`.
- Tester (`tools/tests/`): `unit.test.js` (`node tools/node-unit.mjs tools/tests/unit.test.js`), `nav.node.mjs`, `ui.test.js` (`node ../template/tools/ui-run.js $PWD conquest-buddy.html`). Testerna använder aldrig nätet.
- HTML-fil: `conquest-buddy.html` = hela spelet i en fil. Bygg om den själv i varje commit: `node tools/build-single.mjs --out conquest-buddy.html`.
- Gemensamma filer från `template/` (kopieras oförändrade, ändra bara där): `apps.js`, `boot-guard.js`, `backup.js`, `i18n.js`, `install.js`, `tools/build-single.mjs`, `tools/minify.mjs`. Tester i alla appar: `node template/tools/test-all.mjs --ui` från mappen ovanför apparna.
