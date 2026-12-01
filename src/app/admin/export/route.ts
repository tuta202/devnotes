import { strToU8, zipSync } from "fflate";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { toMarkdownFile, type ExportableNote } from "@/lib/frontmatter";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = "title,slug,tags,excerpt,status,published_at,content_md";

/** GET /admin/export?id=<uuid> → one .md file. GET /admin/export → every note as a .zip of .md files. Admin only. */
export async function GET(request: NextRequest) {
  const guard = await requireAdmin();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: 401 });

  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    if (!UUID.test(id)) return NextResponse.json({ error: "Bài viết không hợp lệ." }, { status: 400 });
    const { data, error } = await guard.supabase.from("notes").select(COLUMNS).eq("id", id).maybeSingle();
    if (error || !data) return NextResponse.json({ error: "Không tìm thấy bài viết." }, { status: 404 });
    const note = data as ExportableNote;
    return new Response(toMarkdownFile(note), {
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${note.slug}.md"`, "Cache-Control": "no-store" },
    });
  }

  const { data, error } = await guard.supabase.from("notes").select(COLUMNS).order("created_at", { ascending: true }).limit(5000);
  if (error) return NextResponse.json({ error: "Không đọc được danh sách bài." }, { status: 500 });
  const files: Record<string, Uint8Array> = {};
  for (const note of data as ExportableNote[]) files[`${note.slug}.md`] = strToU8(toMarkdownFile(note));
  const zip = zipSync(files, { level: 6 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(new Blob([zip as BlobPart], { type: "application/zip" }), {
    headers: { "Content-Disposition": `attachment; filename="devnotes-${day}.zip"`, "Cache-Control": "no-store" },
  });
}
