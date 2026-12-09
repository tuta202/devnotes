/* A leftover worker: it deletes what an old offline-reading worker saved, then unregisters itself. Nothing registers a worker any more; remove this file once no old worker is likely to remain. */
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("devnotes-")) await caches.delete(name);
      }
      await self.registration.unregister();
    })(),
  );
});
