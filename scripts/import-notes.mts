// Imports a folder of Markdown files as notes, uploading the images they reference from disk.
//
//   npm run import:notes -- <folder> --dry-run                 # show what would happen
//   npm run import:notes -- <folder> [--status private|unlisted] [--owner someone@example.com]
//
// - Front matter (title, slug, tags, description, status/draft) is read like the editor does. Without it the file name gives the title.
// - Every note belongs to someone: --owner names that person by e-mail; without it the notes go to the owner of the site (the one row in `admins`).
// - Status: --status wins, then the front matter, then "private" ("published" in a file means private here: share a note by choice, later).
// - Images written as ![alt](./img/a.png) are uploaded to the note-images bucket (named by content hash, so running it twice
//   does not duplicate them) and the address in the note is replaced by the public URL. Missing files are reported and left as written.
// - A note whose slug already exists in that person's notes is updated, so the import can be re-run after editing the files.
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the service-role key bypasses every rule: use it from your own machine only).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { parseMarkdownFile } from "../src/lib/frontmatter";
import { IMAGE_BUCKET, MAX_IMAGE_BYTES, typeForExt } from "../src/lib/images";
import { findLocalImages, rewriteLocalImages } from "../src/lib/markdown-images";
import { NOTE_STATUSES, type NoteStatus } from "../src/lib/note-schema";
import { makeExcerpt, slugify } from "../src/lib/text";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const statusIdx = args.indexOf("--status");
const statusArg = statusIdx >= 0 ? args[statusIdx + 1] : undefined;
const ownerIdx = args.indexOf("--owner");
const ownerArg = ownerIdx >= 0 ? args[ownerIdx + 1] : undefined;
const folder = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--status" && args[i - 1] !== "--owner");

if (!folder) {
  console.error("Usage: npm run import:notes -- <folder> [--dry-run] [--status private|unlisted] [--owner someone@example.com]");
  process.exit(1);
}
if (statusArg && !(NOTE_STATUSES as readonly string[]).includes(statusArg)) {
  console.error(`--status must be one of: ${NOTE_STATUSES.join(", ")}`);
  process.exit(1);
}
const forcedStatus = statusArg as NoteStatus | undefined;

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (npm run import:notes loads .env.local).");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith(".") || name === "node_modules") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (/\.(md|markdown)$/i.test(name)) out.push(full);
  }
  return out.sort();
}

const root = resolve(folder);
const files = walk(root);
if (files.length === 0) {
  console.log("No .md files found.");
  process.exit(0);
}

// Whose notes these are: the person named with --owner, or else the owner of the site.
let ownerId: string;
if (ownerArg) {
  const { data: users, error } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  const user = users?.users.find((u) => u.email?.toLowerCase() === ownerArg.toLowerCase());
  if (error || !user) {
    console.error(`No account with the e-mail ${ownerArg}${error ? `: ${error.message}` : ""}.`);
    process.exit(1);
  }
  ownerId = user.id;
} else {
  const { data: admins, error } = await supabase.from("admins").select("user_id");
  if (error || !admins || admins.length !== 1) {
    console.error(`Cannot tell whose notes these are: pass --owner <e-mail>${error ? ` (${error.message})` : admins ? ` (there are ${admins.length} administrators)` : ""}.`);
    process.exit(1);
  }
  ownerId = admins[0].user_id as string;
}

const { data: existing, error: existingError } = await supabase.from("notes").select("slug").eq("owner_id", ownerId);
if (existingError) {
  console.error("Could not read the notes table:", existingError.message);
  process.exit(1);
}
const existingSlugs = new Set((existing ?? []).map((n) => n.slug as string));
const batchSlugs = new Set<string>();

const imageUrls = new Map<string, string>(); // absolute file → public URL (one upload per file)
async function uploadImage(file: string): Promise<string | null> {
  const cached = imageUrls.get(file);
  if (cached) return cached;
  let data: Buffer;
  try {
    data = readFileSync(file);
  } catch {
    return null;
  }
  const type = typeForExt(extname(file));
  if (!type) {
    console.warn(`  ! ${basename(file)}: unsupported image type (use png, jpg, webp or gif)`);
    return null;
  }
  if (data.length > MAX_IMAGE_BYTES) {
    console.warn(`  ! ${basename(file)}: larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB`);
    return null;
  }
  const path = `${ownerId}/imported/${createHash("sha256").update(data).digest("hex").slice(0, 24)}${extname(file).toLowerCase()}`;
  if (!dryRun) {
    const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, data, { contentType: type, cacheControl: "31536000", upsert: true });
    if (error) {
      console.warn(`  ! ${basename(file)}: upload failed (${error.message})`);
      return null;
    }
  }
  const publicUrl = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
  imageUrls.set(file, publicUrl);
  return publicUrl;
}

let created = 0;
let updated = 0;
let failed = 0;

for (const file of files) {
  const rel = file.slice(root.length + 1);
  const doc = parseMarkdownFile(readFileSync(file, "utf8"));
  const stem = basename(file).replace(/\.(md|markdown)$/i, "");
  const title = doc.title ?? stem.replace(/[-_]+/g, " ").trim();

  let slug = doc.slug ?? (slugify(title, 100) || slugify(stem, 100));
  if (!slug) {
    console.error(`✗ ${rel}: cannot make a slug (set "slug:" in the front matter)`);
    failed++;
    continue;
  }
  if (batchSlugs.has(slug)) {
    let n = 2;
    while (batchSlugs.has(`${slug}-${n}`)) n++;
    slug = `${slug}-${n}`;
  }
  batchSlugs.add(slug);

  // Local images: upload, then point the Markdown at the public URL.
  const urlByPath = new Map<string, string>();
  const missing: string[] = [];
  for (const local of findLocalImages(doc.body)) {
    const publicUrl = await uploadImage(resolve(dirname(file), local));
    if (publicUrl) urlByPath.set(local, publicUrl);
    else missing.push(local);
  }
  const body = rewriteLocalImages(doc.body, (p) => urlByPath.get(p));

  const status = forcedStatus ?? doc.status ?? "private";
  const exists = existingSlugs.has(slug);
  const row = {
    slug,
    title: title.slice(0, 200),
    content_md: body,
    excerpt: (doc.excerpt ?? makeExcerpt(body)).slice(0, 500),
    status,
    tags: doc.tags ?? [],
    owner_id: ownerId,
  };

  const note = `${exists ? "update" : "create"} ${slug} [${status}] ← ${rel}` + (urlByPath.size ? ` (${urlByPath.size} image${urlByPath.size > 1 ? "s" : ""})` : "");
  if (missing.length) console.warn(`  ! ${rel}: image not found or not usable: ${missing.join(", ")}`);
  if (dryRun) {
    console.log(`• would ${note}`);
    if (exists) updated++;
    else created++;
    continue;
  }
  const { error } = await supabase.from("notes").upsert(row, { onConflict: "owner_id,slug" });
  if (error) {
    console.error(`✗ ${rel}: ${error.message}`);
    failed++;
  } else {
    console.log(`✓ ${note}`);
    if (exists) updated++;
    else created++;
  }
}

console.log(`\n${dryRun ? "Dry run: " : ""}${created} to create, ${updated} to update, ${failed} failed. ${dryRun ? "Nothing was written." : ""}`.trim());
process.exit(failed > 0 ? 1 : 0);
