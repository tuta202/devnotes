import { strToU8, zipSync } from "fflate";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/admin-guard";
import { BULK_CHUNK, chunk, parseNoteIds } from "@/lib/bulk";
import { toMarkdownFile, type ExportableNote } from "@/lib/frontmatter";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = "title,slug,tags,excerpt,status,content_md";

/** GET /admin/export?id=<uuid> → one .md file. GET /admin/export → every note as a .zip of .md files. Each person gets their own notes only. */
export async function GET(request: NextRequest) {
  const guard = await requireUser();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: 401 });

  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    if (!UUID.test(id)) return NextResponse.json({ error: "Invalid post." }, { status: 400 });
    const { data, error } = await guard.supabase.from("notes").select(COLUMNS).eq("owner_id", guard.userId).eq("id", id).maybeSingle();
    if (error || !data) return NextResponse.json({ error: "Post not found." }, { status: 404 });
    const note = data as ExportableNote;
    return new Response(toMarkdownFile(note), {
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${note.slug}.md"`, "Cache-Control": "no-store" },
    });
  }

  const { data, error } = await guard.supabase.from("notes").select(COLUMNS).eq("owner_id", guard.userId).order("created_at", { ascending: true }).limit(5000);
  if (error) return NextResponse.json({ error: "Could not read the list of posts." }, { status: 500 });
  const files: Record<string, Uint8Array> = {};
  for (const note of data as ExportableNote[]) files[`${note.slug}.md`] = strToU8(toMarkdownFile(note));
  const zip = zipSync(files, { level: 6 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(new Blob([zip as BlobPart], { type: "application/zip" }), {
    headers: { "Content-Disposition": `attachment; filename="devnotes-${day}.zip"`, "Cache-Control": "no-store" },
  });
}

/** POST /admin/export with `ids` (comma separated) → only those posts as a .zip. A form post, so the browser downloads it by itself. */
export async function POST(request: NextRequest) {
  const guard = await requireUser();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const raw = form?.get("ids");
  const ids = typeof raw === "string" ? parseNoteIds(raw.split(",")) : null;
  if (!ids) return NextResponse.json({ error: "Choose some posts to export." }, { status: 400 });

  const notes: ExportableNote[] = [];
  for (const part of chunk(ids, BULK_CHUNK)) {
    const { data, error } = await guard.supabase.from("notes").select(COLUMNS).eq("owner_id", guard.userId).in("id", part);
    if (error) return NextResponse.json({ error: "Could not read the posts." }, { status: 500 });
    notes.push(...(data as ExportableNote[]));
  }
  const files: Record<string, Uint8Array> = {};
  for (const note of notes) files[`${note.slug}.md`] = strToU8(toMarkdownFile(note));
  const zip = zipSync(files, { level: 6 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(new Blob([zip as BlobPart], { type: "application/zip" }), {
    headers: { "Content-Disposition": `attachment; filename="devnotes-selected-${day}.zip"`, "Cache-Control": "no-store" },
  });
}
