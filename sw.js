// Service worker: cache-first för appens egna filer (offline + installation). Andra adresser går rakt igenom.
// Tar bara bort sina egna 'cb-'-cachar: apparna delar origin på GitHub Pages.
importScripts('version.js');
const CACHE_VERSION = 'cb-' + self.APP_VERSION;
const ASSETS = ['./', 'index.html', 'styles.css', 'boot-guard.js', 'i18n.js', 'install.js', 'i18n-en.js', 'version.js', 'apps.js', 'backup.js',
  'app.js', 'game.js', 'render.js', 'store.js', 'ui.js', 'nav.js', 'help.js', 'views/menu.js', 'views/data.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  // Varje fil hämtas med versionen i adressen (?v=…), så att en ny index.html aldrig sparas ihop med gamla skript (GitHub Pages cachar i ~10 min).
  e.waitUntil(caches.open(CACHE_VERSION).then((c) => Promise.all(ASSETS.map(async (a) => {
    const r = await fetch(new Request(a + (a.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(self.APP_VERSION), { cache: 'reload' }));
    if (!r.ok) throw new Error('Kunde inte hämta ' + a);
    await c.put(a, r);
  }))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('cb-') && k !== CACHE_VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});
function fromCache(req) {
  return caches.open(CACHE_VERSION).then((c) => c.match(req)).then((r) => r || caches.match(req, { ignoreSearch: true }));
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fromCache(e.request).then((r) => r || fetch(e.request)));
});
