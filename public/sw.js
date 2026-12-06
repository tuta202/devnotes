/*
 * This file used to be a service worker that saved the public pages of the blog for offline reading. DevNotes no longer has public pages, and
 * nothing registers a worker any more. Browsers that still have the old one check this address now and then; the worker they find here
 * deletes what the old one saved, unregisters itself and does nothing else. It can be removed once no old worker is likely to remain.
 */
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
