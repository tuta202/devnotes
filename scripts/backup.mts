// Backup of your notes: `npm run backup` (needs .env.local with the project URL and the service-role key).
//
//   npm run backup                       writes backups/devnotes-<date-time>/
//   npm run backup -- --images           also downloads the pictures of the note-images bucket
//   npm run backup -- --out <folder>     writes there instead (the folder is created)
//
// What you get:
//   notes-md/<slug>.md           every note, PRIVATE and unlisted ones included, as a Markdown file with front matter. Readable anywhere
//                                (Obsidian, Hugo, Astro) and importable again with `npm run import:notes -- <folder>`
//   <table>.jsonl.gz             one compressed file per table (notes, their history, review schedule, admins), one JSON row per line:
//                                the exact rows, so nothing the .md files cannot hold (history, schedule) is lost
//   auth-users.jsonl.gz          the account (id, e-mail, dates)
//   images/                      with --images: the files of the bucket, same paths
//   manifest.json                row counts and whether every part succeeded
//
// It reads through the API with the service-role key, which bypasses every rule: run it from your own machine only and keep the result
// private. `/backups/` is ignored by git. Not included: the password (the API never gives it out), the database objects (they are in
// supabase/migrations) and `private_config` (it holds the hash of the review e-mail secret; set it again after a restore).
// A full restore of the database needs pg_dump or Supabase's own backups (see docs/operations.md).
import { createWriteStream, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { dirname, join, resolve } from "node:path";
import { createGzip } from "node:zlib";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { toMarkdownFile, type ExportableNote } from "../src/lib/frontmatter";
import { IMAGE_BUCKET } from "../src/lib/images";

const APP = "devnotes";
/** Every table of the app and the columns that give each row one fixed place (pages must not overlap or skip). */
const TABLES: { name: string; order: string[] }[] = [
  { name: "notes", order: ["id"] },
  { name: "note_revisions", order: ["id"] },
  { name: "note_reviews", order: ["note_id"] },
  { name: "note_highlights", order: ["note_id"] },
  { name: "admins", order: ["user_id"] },
];
const PAGE = 1000;

type Result = { name: string; rows: number; expected: number | null; bytes: number; ok: boolean; error?: string };

const args = process.argv.slice(2);
const withImages = args.includes("--images");
const outIdx = args.indexOf("--out");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (the service-role key is in Supabase → Project Settings → API).");
  process.exit(1);
}
if (outIdx >= 0 && !args[outIdx + 1]) {
  console.error("Usage: npm run backup [-- --images] [-- --out <folder>]");
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
const dir = resolve(outIdx >= 0 ? args[outIdx + 1] : join("backups", `${APP}-${stamp}`));
mkdirSync(dir, { recursive: true, mode: 0o700 });

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Writes rows as JSON lines into a gzip file, waiting when the stream is full so memory stays small. */
async function withGzipFile(file: string, fill: (write: (row: unknown) => Promise<void>) => Promise<number>): Promise<{ rows: number; bytes: number }> {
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

async function dumpTable(client: SupabaseClient, name: string, order: string[]): Promise<Result> {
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
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: message(e) };
  }
}

async function dumpAccounts(client: SupabaseClient): Promise<Result> {
  const name = "auth-users";
  try {
    const { rows, bytes } = await withGzipFile(join(dir, `${name}.jsonl.gz`), async (write) => {
      let n = 0;
      for (let page = 1; ; page++) {
        const { data, error } = await client.auth.admin.listUsers({ page, perPage: PAGE });
        if (error) throw new Error(error.message);
        if (data.users.length === 0) break;
        for (const u of data.users) {
          await write({ id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, email_confirmed_at: u.email_confirmed_at, app_metadata: u.app_metadata, user_metadata: u.user_metadata });
        }
        n += data.users.length;
      }
      return n;
    });
    return { name, rows, expected: null, bytes, ok: true };
  } catch (e) {
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: message(e) };
  }
}

/** Every note as <owner id>/<slug>.md (the same file the "Download .md" button gives). Slugs are only unique per person, hence one folder each. */
async function dumpMarkdown(client: SupabaseClient, expected: number): Promise<Result> {
  const name = "notes-md";
  try {
    const folder = join(dir, name);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    let n = 0;
    let bytes = 0;
    for (;;) {
      const { data, error } = await client.from("notes").select("owner_id,title,slug,tags,excerpt,status,content_md").order("id", { ascending: true }).range(n, n + PAGE - 1);
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      for (const note of data as (ExportableNote & { owner_id: string })[]) {
        const text = toMarkdownFile(note);
        mkdirSync(join(folder, note.owner_id), { recursive: true, mode: 0o700 });
        writeFileSync(join(folder, note.owner_id, `${note.slug}.md`), text, { mode: 0o600 });
        bytes += Buffer.byteLength(text);
      }
      n += data.length;
    }
    return { name, rows: n, expected, bytes, ok: n >= expected };
  } catch (e) {
    return { name, rows: 0, expected, bytes: 0, ok: false, error: message(e) };
  }
}

/** Paths of every file in the bucket (folders are walked). */
async function listBucket(client: SupabaseClient, prefix = ""): Promise<string[]> {
  const found: string[] = [];
  for (let offset = 0; ; ) {
    const { data, error } = await client.storage.from(IMAGE_BUCKET).list(prefix, { limit: 100, offset });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    for (const entry of data) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) found.push(...(await listBucket(client, path)));
      else found.push(path);
    }
    offset += data.length;
  }
  return found;
}

async function dumpImages(client: SupabaseClient): Promise<Result> {
  const name = "images";
  try {
    const paths = await listBucket(client);
    let n = 0;
    let bytes = 0;
    for (const path of paths) {
      const { data, error } = await client.storage.from(IMAGE_BUCKET).download(path);
      if (error || !data) throw new Error(`${path}: ${error?.message ?? "no data"}`);
      const file = join(dir, "images", path);
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      const buffer = Buffer.from(await data.arrayBuffer());
      writeFileSync(file, buffer, { mode: 0o600 });
      n += 1;
      bytes += buffer.length;
    }
    return { name, rows: n, expected: paths.length, bytes, ok: n === paths.length };
  } catch (e) {
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: message(e) };
  }
}

const results: Result[] = [];
const show = (r: Result) => console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name.padEnd(16)} ${String(r.rows).padStart(7)} ${r.name === "images" ? "files" : "rows "} ${(r.bytes / 1024).toFixed(0).padStart(8)} KB${r.error ? `  ${r.error}` : r.ok ? "" : `  expected ${r.expected}`}`);
const run = async (job: Promise<Result>) => {
  const r = await job;
  results.push(r);
  show(r);
  return r;
};

let noteCount = 0;
for (const t of TABLES) {
  const r = await run(dumpTable(db, t.name, t.order));
  if (t.name === "notes") noteCount = r.expected ?? 0;
}
await run(dumpMarkdown(db, noteCount));
await run(dumpAccounts(db));
if (withImages) await run(dumpImages(db));

const failed = results.filter((r) => !r.ok);
writeFileSync(
  join(dir, "manifest.json"),
  `${JSON.stringify({ app: APP, createdAt: new Date().toISOString(), supabaseHost: new URL(url).hostname, images: withImages, complete: failed.length === 0, parts: results }, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(failed.length === 0 ? `\nBackup complete: ${dir}` : `\n${failed.length} part(s) FAILED, the backup in ${dir} is incomplete: ${failed.map((f) => f.name).join(", ")}`);
process.exit(failed.length === 0 ? 0 : 1);
