# Conquest buddy – data

Allt ligger i `localStorage` med prefixet `cb.`:
- `cb.game`, `cb.game2`, `cb.game3` – de tre sparplatserna (0.3.0; plats 1 är den gamla nyckeln). Varje spel packas av `pack()` i `store.js`:
  `{v:2, seed, size:'small'|'medium'|'large', diff:0–2, civ:[mitt, motståndarens], t, res, met, enemy, alloc, autoTrain, age:[0–3, 0–3], over:null|'won'|'lost',
  ai:{res, alloc, next, wave}, nodes:[[id,k,x,y,amt]], bld:[{id,t,x,y,own,prog,hp,q:[{t,left}]}], units:[{id,t,own,x,y,hp,task,tgt,job,man,raid,carry}], explored:'0101…'}`.
  Terrängen sparas inte; den skapas av `seed` och `size`. Version 1 (0.1–0.2) läses fortfarande: mellanstor karta, Normal, Sverige, Läger, fullt liv.
- `cb.settings` – `{grid, speed, size, diff, civ, slot, backup:{last, asked, remind}}` (`slot` = platsen som spelas).
- `cb.pwd` – koden till backup-filerna (bara på enheten, aldrig i filen).
- `cb.lang`, `cb.install` – språk och installationsraden. `sessionStorage` `cb.bootfix` – startskyddet.

Backup-filen (U5): `{app:'conquest-buddy', format:1, exported, data:{game, games:[3 platser], settings}}`, krypterad med `backup.js`.
Äldre filer med bara `game` läses in på plats 1. Allt går genom `validate()`/`vSettings()` innan det används.
Ändras formatet: ändra `validate()`, `pack()` och den här filen tillsammans.
