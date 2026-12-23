// Alla mina appar (STANDARD 8) – gemensam fil. Ändra bara i template/ och kopiera oförändrad till alla appar.
// Ny app: lägg till en rad här och kopiera filen. Vanligt skript (fungerar både med och utan ES-moduler).
// Fasta adresser, aldrig data. Ritas med createElement/textContent.
self.MY_APPS = [
  ['Fitness buddy', 'simple-nutrition', 'simple-nutrition.html'],
  ['Budget buddy', 'budget-buddy', 'budget-buddy.html'],
  ['Football, not soccer', 'Football-not-soccer', 'Football-not-soccer.html'],
  ['Shopping buddy', 'Shopping-buddy', 'shopping-buddy.html'],
  ['Task buddy', 'Stress-control', 'Stress-control.html'],
  ['Power buddy', 'Power-buddy', 'power-buddy.html'],
  ['Airline buddy', 'Airline-simulator', 'airline-buddy.html'],
  ['Conquest buddy', 'Conquest-buddy', 'conquest-buddy.html'],
  ['Template', 'Template', 'template.html'],
];
// Rader för appen own (repo-namnet). Returnerar ett DocumentFragment.
self.appsRows = function (own) {
  var frag = document.createDocumentFragment();
  var tr = function (s) { return self.I18N && self.I18N.tr ? self.I18N.tr(s) : s; };
  self.MY_APPS.forEach(function (a) {
    var name = a[0], repo = a[1], file = a[2], me = repo === own;
    var row = document.createElement('div'); row.className = 'dl-app';
    var b = document.createElement('b'); b.setAttribute('data-no-tr', ''); b.textContent = name;
    if (me) { var s = document.createElement('span'); s.className = 'muted'; s.textContent = ' ' + tr('(den här)'); b.appendChild(s); }
    var link = function (text, href, extra) {
      var x = document.createElement('a'); x.className = 'link'; x.textContent = text; x.href = href;
      Object.keys(extra).forEach(function (k) { x.setAttribute(k, extra[k]); }); return x;
    };
    row.append(b,
      link('Öppna', 'https://flyinggooner.github.io/' + repo + '/', { target: '_blank', rel: 'noopener' }),
      link('Ladda ner (HTML)', me ? file : 'https://flyinggooner.github.io/' + repo + '/' + file, { download: file }),
      link('GitHub', 'https://github.com/FlyingGooner/' + repo, { target: '_blank', rel: 'noopener' }));
    frag.appendChild(row);
  });
  return frag;
};
