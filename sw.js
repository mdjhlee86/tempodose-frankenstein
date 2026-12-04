// TempoDose Lab service worker — offline after first load (REQ-009).
// Cache-first for same-origin assets. Synthetic demo data only.
const CACHE = "tempodose-lab-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./src/styles.css",
  "./src/app.js",
  "./src/engine.js",
  "./src/data.js",
  "./vendor/sql-wasm.js",
  "./vendor/sql-wasm.wasm",
  "./vendor/jsQR.js",
  "./vendor/qrcode.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((hit) => hit || fetch(event.request).catch(() => caches.match("./index.html")))
  );
});
