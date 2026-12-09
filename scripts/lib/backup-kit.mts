// Shared by the backups of cloud-cert-prep and devnotes (keep both copies identical: check:ui-sync compares them).
// It reads everything with the service-role key, which bypasses every rule: run it on your own machine and keep the result private.
import { createWriteStream, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { join, resolve } from "node:path";
import { createGzip } from "node:zlib";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Result = { name: string; rows: number; expected: number | null; bytes: number; ok: boolean; error?: string; unit?: "rows" | "files" };

export const PAGE = 1000;
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Reads the address, the key and `--out <folder>`; makes the backup folder and the client. Exits with a usage line when something is missing. */
export function startBackup(app: string, usage: string) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (the service-role key is in Supabase → Project Settings → API).");
    process.exit(1);
  }
  if (outIdx >= 0 && !args[outIdx + 1]) {
    console.error(`Usage: ${usage}`);
    process.exit(1);
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const dir = resolve(outIdx >= 0 ? args[outIdx + 1] : join("backups", `${app}-${stamp}`));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const results: Result[] = [];
  const run = async (job: Promise<Result>) => {
    const r = await job;
    results.push(r);
    console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name.padEnd(24)} ${String(r.rows).padStart(8)} ${r.unit ?? "rows"}  ${(r.bytes / 1024).toFixed(0).padStart(7)} KB${r.error ? `  ${r.error}` : r.ok ? "" : `  expected ${r.expected}`}`);
    return r;
  };

  /** Writes manifest.json, says how it went and exits (1 when a part failed). */
  const finish = (extra: Record<string, unknown> = {}) => {
    const failed = results.filter((r) => !r.ok);
    writeFileSync(
      join(dir, "manifest.json"),
      `${JSON.stringify({ app, createdAt: new Date().toISOString(), supabaseHost: new URL(url).hostname, ...extra, complete: failed.length === 0, parts: results }, null, 2)}\n`,
      { mode: 0o600 },
    );
    console.log(failed.length === 0 ? `\nBackup complete: ${dir}` : `\n${failed.length} part(s) FAILED, the backup in ${dir} is incomplete: ${failed.map((f) => f.name).join(", ")}`);
    process.exit(failed.length === 0 ? 0 : 1);
  };

  return { args, dir, db, run, finish };
}

/** Writes rows as JSON lines into a gzip file, waiting when the stream is full so memory stays small. */
export async function withGzipFile(file: string, fill: (write: (row: unknown) => Promise<void>) => Promise<number>): Promise<{ rows: number; bytes: number }> {
  const out = createWriteStream(file, { mode: 0o600 });
  const gz = createGzip();
  gz.pipe(out);
  try {
    const write = async (row: unknown) => {
      if (!gz.write(`${JSON.stringify(row)}\n`)) await once(gz, "drain");
    };
    const rows = await fill(write);
    gz.end();
    await once(out, "finish");
    return { rows, bytes: statSync(file).size };
  } catch (e) {
    gz.destroy();
    out.destroy();
    rmSync(file, { force: true }); // no half-written file that looks like a backup
    throw e;
  }
}

/** One table as <name>.jsonl.gz. `order` must give each row one fixed place, so pages never overlap or skip. */
export async function dumpTable(client: SupabaseClient, dir: string, name: string, order: string[]): Promise<Result> {
  try {
    const head = await client.from(name).select("*", { count: "exact", head: true });
    if (head.error) throw new Error(head.error.message);
    const expected = head.count ?? 0;
    const { rows, bytes } = await withGzipFile(join(dir, `${name}.jsonl.gz`), async (write) => {
      let n = 0;
      // Reads until an empty page, not until a short one: the server may cap a page below PAGE.
      for (;;) {
        let q = client.from(name).select("*");
        for (const c of order) q = q.order(c, { ascending: true });
        const { data, error } = await q.range(n, n + PAGE - 1);
        if (error) throw new Error(error.message);
        if (!data || data.length === 0) break;
        for (const row of data) await write(row);
        n += data.length;
      }
      return n;
    });
    // Rows added while the backup ran make `rows` larger than `expected`; fewer rows means something was skipped.
    return { name, rows, expected, bytes, ok: rows >= expected };
  } catch (e) {
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: errorText(e) };
  }
}

/** The accounts (no passwords: the API never gives them out) as auth-users.jsonl.gz. */
export async function dumpAccounts(client: SupabaseClient, dir: string): Promise<Result> {
  const name = "auth-users";
  try {
    const { rows, bytes } = await withGzipFile(join(dir, `${name}.jsonl.gz`), async (write) => {
      let n = 0;
      for (let page = 1; ; page++) {
        const { data, error } = await client.auth.admin.listUsers({ page, perPage: PAGE });
        if (error) throw new Error(error.message);
        if (data.users.length === 0) break;
        for (const u of data.users) {
          await write({ id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, email_confirmed_at: u.email_confirmed_at, banned_until: (u as { banned_until?: string }).banned_until ?? null, app_metadata: u.app_metadata, user_metadata: u.user_metadata });
        }
        n += data.users.length;
      }
      return n;
    });
    return { name, rows, expected: null, bytes, ok: true };
  } catch (e) {
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: errorText(e) };
  }
}
