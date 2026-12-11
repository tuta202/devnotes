// `npm run backup [-- --images] [-- --out <folder>]`: every note as Markdown (importable again with import:notes) plus every table as gzipped JSON lines. Uses the service-role key, which bypasses every rule: run it on your own machine and keep the result private. Not included: the password, the schema and `private_config` (set the review e-mail secret again after a restore).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toMarkdownFile, type ExportableNote } from "../src/lib/frontmatter";
import { IMAGE_BUCKET } from "../src/lib/images";
import { PAGE, dumpAccounts, dumpTable, errorText, startBackup, type Result } from "./lib/backup-kit.mjs";

/** Every table of the app and the columns that give each row one fixed place (pages must not overlap or skip). */
const TABLES: { name: string; order: string[] }[] = [
  { name: "notes", order: ["id"] },
  { name: "note_revisions", order: ["id"] },
  { name: "note_reviews", order: ["note_id"] },
  { name: "note_highlights", order: ["note_id"] },
  { name: "note_reads", order: ["note_id"] },
  { name: "admins", order: ["user_id"] },
];
const { args, dir, db, run, finish } = startBackup("devnotes", "npm run backup [-- --images] [-- --out <folder>]");
const withImages = args.includes("--images");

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
    return { name, rows: 0, expected, bytes: 0, ok: false, error: errorText(e) };
  }
}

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
    return { name, rows: n, expected: paths.length, bytes, ok: n === paths.length, unit: "files" };
  } catch (e) {
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: errorText(e) };
  }
}

let noteCount = 0;
for (const t of TABLES) {
  const r = await run(dumpTable(db, dir, t.name, t.order));
  if (t.name === "notes") noteCount = r.expected ?? 0;
}
await run(dumpMarkdown(db, noteCount));
await run(dumpAccounts(db, dir));
if (withImages) await run(dumpImages(db));
finish({ images: withImages });
