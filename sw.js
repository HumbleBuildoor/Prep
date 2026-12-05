// Service worker: keeps a copy of the app on the device so it opens with no connection.
// VERSION changes whenever any app file changes (tools/stamp.py), which is how installed copies pick up an update.
const VERSION = "5ff95aa80151";
const CACHE = 'prep-' + VERSION;
const FILES = ["./", "./index.html", "./styles.css", "./manifest.webmanifest", "./js/advisor.js", "./js/app.js", "./js/body.js", "./js/brain.js", "./js/calc.js", "./js/comms.js", "./js/compass.js", "./js/db.js", "./js/defaults.js", "./js/devices.js", "./js/facts.js", "./js/feedback.js", "./js/figure.js", "./js/gear.js", "./js/glyphs.js", "./js/grade.js", "./js/guard.js", "./js/health.js", "./js/hold.js", "./js/intake.js", "./js/intel.js", "./js/journey.js", "./js/keystore.js", "./js/kits.js", "./js/ladders.js", "./js/leaving.js", "./js/levels.js", "./js/live.js", "./js/loadout.js", "./js/loads.js", "./js/monitor.js", "./js/needs.js", "./js/overwatch.js", "./js/payoff.js", "./js/pets.js", "./js/picks.js", "./js/proof.js", "./js/reader.js", "./js/region.js", "./js/shelter.js", "./js/situation.js", "./js/sync.js", "./js/three.js", "./js/todo.js", "./js/vault.js", "./js/watch.js", "./js/water.js", "./js/waterladder.js", "./js/ways.js", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./fonts/bc-600.woff2", "./fonts/bc-700.woff2", "./img/body-f.webp", "./img/body-m.webp", "./img/body-n.webp"];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    Promise.all(FILES.map(url => fetch(new Request(url, { cache: 'reload' })).then(res => {
      if (!res.ok) throw new Error('Could not fetch ' + url);
      return cache.put(url, res);
    })))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('prep-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', event => { if (event.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;                       // never touch API calls
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json')) return;     // the app asks the server which version is current: never answer that from the copy
  event.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).catch(() => {
    if (req.mode === 'navigate') return caches.match('./index.html');
    return Response.error();
  })));
});
