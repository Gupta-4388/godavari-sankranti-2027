const cacheName = "godavari-__VERSION__";
const files = __FILES__;
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(cacheName).then((c) => c.addAll(files))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("godavari-") && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  const key = req.mode === "navigate" ? "/index.html" : url.pathname;
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => (res.ok ? res : Promise.reject()))
        .catch(() => caches.open(cacheName).then((c) => c.match(key))),
    );
  } else if (files.includes(key))
    event.respondWith(
      caches
        .open(cacheName)
        .then(async (c) => (await c.match(key)) || fetch(req)),
    );
});
