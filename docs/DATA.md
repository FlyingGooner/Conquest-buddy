# Conquest buddy – data

Allt ligger i `localStorage` med prefixet `cb.`:
- `cb.game` – spelet, packat av `pack()` i `store.js`: `{v:1, seed, t, res, met, enemy, alloc, autoTrain, nodes:[[id,k,x,y,amt]], bld:[{id,t,x,y,own,prog,q}], units:[{id,t,own,x,y,task,tgt,job,man,carry}], explored:'0101…'}`. Terrängen sparas inte; den skapas av `seed`.
- `cb.settings` – `{grid, speed, backup:{last, asked, remind}}`.
- `cb.pwd` – koden till backup-filerna (bara på enheten, aldrig i filen).
- `cb.lang`, `cb.install` – språk och installationsraden. `sessionStorage` `cb.bootfix` – startskyddet.

Backup-filen (U5): `{app:'conquest-buddy', format:1, exported, data:{game, settings}}`, krypterad med `backup.js`. Allt går genom `validate()`/`vSettings()` innan det används. Ändras formatet: ändra `validate()`, `pack()` och den här filen tillsammans.
