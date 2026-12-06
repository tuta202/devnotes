import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/**
 * public/sw.js is a kill switch now: browsers that still hold the old offline-reading worker pick it up, and it removes what the old one
 * saved and unregisters itself. Run in a sandbox with a stand-in for the worker's globals.
 */
function load() {
  const listeners: Record<string, (event: { waitUntil: (p: Promise<unknown>) => void }) => void> = {};
  const calls = { skipWaiting: 0, unregistered: 0, deleted: [] as string[] };
  const names = ["devnotes-static-v1", "devnotes-pages-v1", "someone-elses-cache"];
  const self = {
    addEventListener: (type: string, fn: (event: { waitUntil: (p: Promise<unknown>) => void }) => void) => (listeners[type] = fn),
    skipWaiting: () => void calls.skipWaiting++,
    registration: { unregister: async () => void calls.unregistered++ },
  };
  const caches = {
    keys: async () => names,
    delete: async (name: string) => void calls.deleted.push(name),
  };
  runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, caches });
  return { listeners, calls };
}

describe("public/sw.js (kill switch)", () => {
  it("takes over at once", () => {
    const { listeners, calls } = load();
    listeners.install({ waitUntil: () => {} });
    expect(calls.skipWaiting).toBe(1);
  });

  it("deletes only the caches of the old worker, then unregisters itself", async () => {
    const { listeners, calls } = load();
    let done: Promise<unknown> = Promise.resolve();
    listeners.activate({ waitUntil: (p) => (done = p) });
    await done;
    expect(calls.deleted).toEqual(["devnotes-static-v1", "devnotes-pages-v1"]);
    expect(calls.unregistered).toBe(1);
  });

  it("does not handle requests (no fetch listener)", () => {
    expect(Object.keys(load().listeners).sort()).toEqual(["activate", "install"]);
  });
});
