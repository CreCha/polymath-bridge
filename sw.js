/* Service Worker: όλα τα αρχεία αποθηκεύονται τοπικά για λειτουργία χωρίς ίντερνετ. */
const CACHE = "pmb-0.9.0";
const FILES = ["./", "./index.html", "./app.js", "./content.js", "./qrcode.js", "./manifest.webmanifest", "./icon.svg", "./logo.jpg",
  "./noto-sans-arabic-arabic-400-normal.woff2", "./noto-sans-arabic-arabic-700-normal.woff2",
  "./comfortaa-greek-700-normal.woff2", "./comfortaa-latin-700-normal.woff2", "./voices-ar.json", "./voices-fa.json"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
