/*
 * Service worker: reading offline.
 *
 *   - /_next/static/*  (scripts, styles, fonts: their file names change when the content does)  cache first
 *   - public pages     (home, /p/<note>, series, tags, saved)                                       network first, the copy of the last
 *                                                                                              visit when the network fails
 *   - everything else  (admin, login, search, API, images of other sites...)                    never touched: the browser does it
 *
 * Only pages the reader opened are saved, at most MAX_PAGES (the oldest go first). Online, a reader always gets the fresh page.
 * To change what is cached, change VERSION: old caches are deleted when the new worker starts.
 */
const VERSION = "v1";
const STATIC = `devnotes-static-${VERSION}`;
const PAGES = `devnotes-pages-${VERSION}`;
const MAX_PAGES = 60;
const NETWORK_WAIT_MS = 4000; // with a saved copy at hand, a slow network is not waited for longer than this

const PUBLIC_PAGES = [/^\/$/, /^\/p\/[^/]+$/, /^\/series(\/[^/]+)?$/, /^\/tags$/, /^\/saved$/, /^\/tag\/[^/]+(\/page\/\d+)?$/, /^\/page\/\d+$/];

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>
<style>body{font:16px/1.6 system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;background:#fff;color:#0f172a}
@media(prefers-color-scheme:dark){body{background:#0f1420;color:#f1f5f9}}main{max-width:28rem}h1{font-size:1.5rem;margin:0 0 .5rem}a{color:inherit}</style></head>
<body><main><h1>You are offline</h1><p>This page was not saved on this device. Posts you have already opened are available offline: go back to one of them, or try again when the connection is back.</p><p><a href="/">Try the home page</a></p></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("devnotes-") && name !== STATIC && name !== PAGES) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

/** Cache key of a page: its address without the query (tracking parameters must not make copies). */
const pageKey = (url) => new Request(url.origin + url.pathname);

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_PAGES; i++) await cache.delete(keys[i]);
}

async function pageResponse(request, url) {
  const cache = await caches.open(PAGES);
  const key = pageKey(url);
  const saved = await cache.match(key);
  try {
    const live = await Promise.race([
      fetch(request),
      saved ? new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), NETWORK_WAIT_MS)) : new Promise(() => {}),
    ]);
    if (live.ok && !live.redirected && live.type === "basic") {
      await cache.delete(key); // so the copy moves to the end of the list: the least recently read ones are the ones trimmed
      await cache.put(key, live.clone());
      await trim(cache);
    }
    return live;
  } catch {
    return saved ?? new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

async function staticResponse(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const live = await fetch(request);
  if (live.ok) await cache.put(request, live.clone());
  return live;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(staticResponse(request));
    return;
  }
  // Only whole-page loads. Next's own background requests for the next page (RSC data, same address, different content) are left alone.
  if (request.mode === "navigate" && !url.searchParams.has("_rsc") && PUBLIC_PAGES.some((re) => re.test(url.pathname))) {
    event.respondWith(pageResponse(request, url));
  }
});
