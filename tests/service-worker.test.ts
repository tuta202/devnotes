import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

/** Runs the real public/sw.js in a sandbox with a small stand-in for the Cache API and a fetch we control. */
type Listener = (event: unknown) => void;
const ORIGIN = "https://devnotes.test";

class FakeCache {
  entries = new Map<string, Response>();
  async match(req: { url: string } | string) { return this.entries.get(typeof req === "string" ? req : req.url)?.clone(); }
  async put(req: { url: string } | string, res: Response) { this.entries.set(typeof req === "string" ? req : req.url, res); }
  async delete(req: { url: string } | string) { return this.entries.delete(typeof req === "string" ? req : req.url); }
  async keys() { return [...this.entries.keys()].map((u) => new Request(u)); }
}

function setup() {
  const listeners: Record<string, Listener> = {};
  const stores = new Map<string, FakeCache>();
  const net = { online: true, calls: [] as string[], respond: (url: string): Response => reply(`live ${url}`) };
  const caches = {
    open: async (n: string) => (stores.get(n) ?? stores.set(n, new FakeCache()).get(n)!),
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
  };
  const sandbox = {
    self: { addEventListener: (t: string, f: Listener) => (listeners[t] = f), location: { origin: ORIGIN }, skipWaiting: () => {}, clients: { claim: async () => {} } },
    caches,
    fetch: async (req: { url: string }) => {
      net.calls.push(req.url);
      if (!net.online) throw new TypeError("Failed to fetch");
      return net.respond(req.url);
    },
    Request, Response, URL, Promise, setTimeout,
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), sandbox);
  return { listeners, stores, net };
}

/** A same-origin response as the browser makes it (undici's own say "default"). */
function reply(body: string, init: { status?: number; redirected?: boolean } = {}) {
  const r = new Response(body, { status: init.status ?? 200 });
  Object.defineProperty(r, "type", { value: "basic" });
  Object.defineProperty(r, "redirected", { value: init.redirected ?? false });
  return r;
}

type Req = { method: string; url: string; mode: string };
const nav = (path: string): Req => ({ method: "GET", url: ORIGIN + path, mode: "navigate" });

/** Sends a fetch event; returns the response the worker gave, or null when it left the request alone. */
async function fire(listeners: Record<string, Listener>, request: Req): Promise<Response | null> {
  let answer: Promise<Response> | null = null;
  listeners.fetch({ request, respondWith: (p: Promise<Response>) => (answer = p) });
  return answer ? await answer : null;
}

describe("service worker", () => {
  let w: ReturnType<typeof setup>;
  beforeEach(() => { w = setup(); });
  const pages = () => w.stores.get("devnotes-pages-v1");

  it("serves a public page from the network and keeps a copy without the query", async () => {
    const res = await fire(w.listeners, nav("/p/hello?utm_source=x"));
    expect(await res!.text()).toBe(`live ${ORIGIN}/p/hello?utm_source=x`);
    expect([...pages()!.entries.keys()]).toEqual([`${ORIGIN}/p/hello`]);
  });

  it("falls back to the saved copy when the network fails", async () => {
    await fire(w.listeners, nav("/p/hello"));
    w.net.online = false;
    const res = await fire(w.listeners, nav("/p/hello"));
    expect(res!.status).toBe(200);
    expect(await res!.text()).toBe(`live ${ORIGIN}/p/hello`);
  });

  it("shows an offline page (503) for a page that was never saved", async () => {
    w.net.online = false;
    const res = await fire(w.listeners, nav("/p/never-opened"));
    expect(res!.status).toBe(503);
    expect(await res!.text()).toContain("You are offline");
  });

  it("covers the home page, series, tags, saved and paged lists", async () => {
    for (const path of ["/", "/series", "/series/aws", "/tags", "/saved", "/tag/aws", "/tag/aws/page/2", "/page/2"]) expect(await fire(w.listeners, nav(path)), path).not.toBeNull();
  });

  it("never touches admin, login, search, the API, Next's data requests, other methods or other sites", async () => {
    for (const path of ["/admin", "/admin/series/aws", "/login", "/auth/callback", "/search?q=a", "/api/review", "/p/hello/opengraph-image", "/p/hello?_rsc=abc"]) {
      expect(await fire(w.listeners, nav(path)), path).toBeNull();
    }
    expect(await fire(w.listeners, { ...nav("/p/hello"), mode: "cors" })).toBeNull(); // a background request, not a page load
    expect(await fire(w.listeners, { ...nav("/p/hello"), method: "POST" })).toBeNull();
    expect(await fire(w.listeners, { method: "GET", url: "https://other.test/p/hello", mode: "navigate" })).toBeNull();
    expect(w.net.calls).toEqual([]); // nothing went through the worker
  });

  it("does not save errors or redirects", async () => {
    w.net.respond = () => reply("missing", { status: 404 });
    expect((await fire(w.listeners, nav("/p/gone")))!.status).toBe(404);
    w.net.respond = () => reply("moved", { redirected: true });
    await fire(w.listeners, nav("/p/moved"));
    expect(pages()!.entries.size).toBe(0);
  });

  it("keeps at most 60 pages, dropping the least recently read", async () => {
    for (let i = 0; i < 65; i++) await fire(w.listeners, nav(`/p/n${i}`));
    expect(pages()!.entries.size).toBe(60);
    expect(pages()!.entries.has(`${ORIGIN}/p/n0`)).toBe(false);
    expect(pages()!.entries.has(`${ORIGIN}/p/n64`)).toBe(true);
    await fire(w.listeners, nav("/p/n10")); // read again: moves to the end
    await fire(w.listeners, nav("/p/n65"));
    expect(pages()!.entries.has(`${ORIGIN}/p/n10`)).toBe(true);
    expect(pages()!.entries.has(`${ORIGIN}/p/n5`)).toBe(false);
  });

  it("serves Next's hashed files from the cache after the first load", async () => {
    const req: Req = { method: "GET", url: `${ORIGIN}/_next/static/chunks/a.js`, mode: "no-cors" };
    expect(await (await fire(w.listeners, req))!.text()).toBe(`live ${req.url}`);
    w.net.online = false;
    expect(await (await fire(w.listeners, req))!.text()).toBe(`live ${req.url}`);
    expect(w.net.calls.length).toBe(1);
  });

  it("deletes its own old caches when a new version starts, and only those", async () => {
    await (await (async () => { const c = await (w.stores.set("devnotes-pages-v0", new FakeCache()), w.stores.set("other-app", new FakeCache()), w.stores.set("devnotes-static-v1", new FakeCache())); return c; })());
    await new Promise<void>((resolve) => w.listeners.activate({ waitUntil: (p: Promise<void>) => void p.then(resolve) }));
    expect([...w.stores.keys()].sort()).toEqual(["devnotes-static-v1", "other-app"]);
  });
});
