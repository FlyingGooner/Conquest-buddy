# Conquest buddy – data

Allt ligger i `localStorage` med prefixet `cb.`:
- `cb.game`, `cb.game2`, `cb.game3` – de tre sparplatserna (0.3.0; plats 1 är den gamla nyckeln). Varje spel packas av `pack()` i `store.js`:
  `{v:3, seed, size:'small'|'medium'|'large', map:'land'|'forest'|'lakes'|'steppe', dens:'open'|'normal'|'tight', tech:[[mina], [motståndare 1], …], diff:0–2, civ:[mitt, motståndare 1–3], t, res, met:[per motståndare], enemy:[[x,y] per motståndare], alloc, autoTrain, dev, age:[0–3 per folk], over:null|'won'|'lost',
  ai:[{res, alloc, next, wave} per motståndare], nodes:[[id,k,x,y,amt]], bld:[{id,t,x,y,own,prog,hp,q:[{t,left} | {t:'tech',k,left}]}], units:[{id,t,own,x,y,hp,task,tgt,job,man,raid,carry}], explored:'0101…'}`.
  Terrängen sparas inte; den skapas av `seed`, `size`, `map` och `dens` (0.4; saknas de blir det Fastland, Normal). Ägaren (`own`) är 0 för dig och 1–3 för motståndarna; högre tal blir 0. Version 3 (0.5) har listor per motståndare och `dev` (testläge). Version 2 (0.3–0.4, en motståndare: `ai` som objekt, `met` sant/falskt, `enemy` som [x,y]) och version 1 (0.1–0.2: mellanstor karta, Normal, Sverige, Läger, fullt liv) läses fortfarande; i dem tas bara träden på stigarna som nya kartor hugger genom skogen bort (annars kunde basen vara instängd). Enheter och byggen med en ägare som inte finns i spelet släpps.
- `cb.settings` – `{grid, speed, size, map, dens, foes:1–3, form:'line'|'box'|'loose', diff, civ, slot, backup:{last, asked, remind}}` (`slot` = platsen som spelas).
- `cb.pwd` – koden till backup-filerna (bara på enheten, aldrig i filen).
- `cb.lang`, `cb.install` – språk och installationsraden. `sessionStorage` `cb.bootfix` – startskyddet.

Backup-filen (U5): `{app:'conquest-buddy', format:1, exported, data:{game, games:[3 platser], settings}}`, krypterad med `backup.js`.
Äldre filer med bara `game` läses in på plats 1. Allt går genom `validate()`/`vSettings()` innan det används.
Ändras formatet: ändra `validate()`, `pack()` och den här filen tillsammans.
