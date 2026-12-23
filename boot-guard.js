// Startskydd (gemensam fil, ändra bara i template/): har appen inte startat (versionsetiketten tom) ber vi service workern
// om en ny version (den hämtar alla filer förbi webbläsarens cache) och laddar om när den är klar. Data rörs aldrig.
// 2026-12-13: larmar först när alla filer har laddats (load) – ett långsamt nät är inget fel (förut efter fasta 4 s) – eller
// efter högst 20 s. Det första felet (skript som kraschar eller inte går att hämta) sparas och visas, så att det kan rättas.
(function () {
  var key = ((document.currentScript && document.currentScript.dataset.prefix) || 'app') + '.bootfix';   // läses direkt, inte i setTimeout
  var first = '', checked = false;
  addEventListener('error', function (e) {
    if (first) return;
    var t = e && e.target;
    if (t && t !== window && (t.src || t.href)) first = 'Kunde inte hämta ' + String(t.src || t.href).split('/').pop().split('?')[0];
    else if (e && e.message) first = e.message + (e.filename ? ' (' + String(e.filename).split('/').pop().split('?')[0] + ':' + e.lineno + ')' : '');
  }, true);
  function started() { var v = document.getElementById('version'); return !v || !!v.textContent; }
  function check() {
    if (checked || started()) return;
    checked = true;
    var main = document.querySelector('main') || document.body, p = document.createElement('p');
    p.className = 'card'; main.appendChild(p);
    var once = false; try { once = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1'); } catch (e) { /* ok */ }
    if (once || location.protocol === 'file:' || !navigator.serviceWorker) {
      p.textContent = 'Appen kunde inte starta. ';
      var b = document.createElement('button'); b.className = 'link'; b.textContent = 'Försök igen';
      b.addEventListener('click', function () { b.disabled = true; fix(); });
      p.appendChild(b);
      if (first) { var s = document.createElement('small'); s.style.display = 'block'; s.style.marginTop = '6px'; s.style.opacity = '.7'; s.setAttribute('data-no-tr', ''); s.textContent = first.slice(0, 200); p.appendChild(s); }
      return;
    }
    fix();
    function fix() {
      p.firstChild ? (p.firstChild.textContent = 'Hämtar senaste versionen … ') : (p.textContent = 'Hämtar senaste versionen …');
      var done = false, go = function () { if (!done) { done = true; location.reload(); } };
      setTimeout(go, 15000);
      navigator.serviceWorker.getRegistration().then(function (r) {
        if (!r) return go();
        return r.update().then(function () {
          var w = r.installing || r.waiting;
          if (!w) return go();   // ingen ny version: ladda bara om
          w.addEventListener('statechange', function () { if (w.state === 'activated' || w.state === 'redundant') go(); });
        });
      }).catch(go);
    }
  }
  // Alla skript har körts när load kommer; appen får en sekund till på sig (start i setTimeout). Kommer load aldrig: 20 s.
  if (document.readyState === 'complete') setTimeout(check, 1000);
  else addEventListener('load', function () { setTimeout(check, 1000); });
  setTimeout(check, 20000);
})();
