"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteNote, loadRevision, loadRevisions, saveNote } from "@/app/admin/actions";
import { MarkdownPreview } from "@/components/markdown-preview";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconClock, IconDownload, IconExternal, IconImage, IconTrash, IconUpload } from "@/components/ui/icons";
import { Field, Input, Textarea, inputClass } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { hasFrontmatter, parseMarkdownFile } from "@/lib/frontmatter";
import type { Revision, RevisionRow } from "@/lib/notes";
import { resolveWikilinks } from "@/lib/wikilinks";
import { IMAGE_TYPES, altFromFileName, imageProblem, isImageType } from "@/lib/images";
import { NOTE_STATUSES, STATUS_LABEL, type NoteInput, type NoteStatus } from "@/lib/note-schema";
import { parseTags, readingMinutes, slugify } from "@/lib/text";
import { uploadNoteImage } from "@/lib/upload-image";

export type EditorInitial = {
  id: string;
  title: string;
  slug: string;
  content_md: string;
  excerpt: string;
  status: NoteStatus;
  tags: string[];
  series: string;
  series_order: number | null;
};

const MAX_IMPORT_BYTES = 1024 * 1024;

type ToolId = "wiki" | "h2" | "h3" | "bold" | "italic" | "code" | "block" | "link" | "list" | "quote";
const TOOLS: { id: ToolId; label: string; title: string; className?: string }[] = [
  { id: "h2", label: "H2", title: "Tiêu đề lớn" },
  { id: "h3", label: "H3", title: "Tiêu đề nhỏ" },
  { id: "bold", label: "B", title: "Đậm (Ctrl+B)", className: "font-bold" },
  { id: "italic", label: "I", title: "Nghiêng (Ctrl+I)", className: "italic" },
  { id: "code", label: "`code`", title: "Code trong dòng", className: "font-mono" },
  { id: "block", label: "{ }", title: "Khối code", className: "font-mono" },
  { id: "link", label: "Link", title: "Chèn link" },
  { id: "wiki", label: "[[ ]]", title: "Liên kết tới bài khác trong blog", className: "font-mono" },
  { id: "list", label: "• Danh sách", title: "Danh sách" },
  { id: "quote", label: "❝ Trích dẫn", title: "Trích dẫn" },
];

type Selection = { value: string; start: number; end: number };

/** Markdown editor: write on the left, live preview on the right (tabs on a phone). The note is saved as plain Markdown. */
export function NoteEditor({
  initial,
  seriesTitles = [],
  noteIndex = [],
}: {
  initial?: EditorInitial;
  /** Series that already exist, offered as suggestions. */
  seriesTitles?: string[];
  /** Published notes, so [[links]] in the preview can be checked. */
  noteIndex?: { slug: string; title: string }[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();

  const [id, setId] = useState(initial?.id);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [tags, setTags] = useState((initial?.tags ?? []).join(", "));
  const [excerpt, setExcerpt] = useState(initial?.excerpt ?? "");
  const [status, setStatus] = useState<NoteStatus>(initial?.status ?? "private");
  const [content, setContent] = useState(initial?.content_md ?? "");
  const [series, setSeries] = useState(initial?.series ?? "");
  const [seriesOrder, setSeriesOrder] = useState(initial?.series_order == null ? "" : String(initial.series_order));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<RevisionRow[] | null>(null);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploading, setUploading] = useState(0);

  const snapshot = (s: { title: string; slug: string; tags: string; excerpt: string; status: NoteStatus; content: string; series: string; order: string }) =>
    JSON.stringify([s.title, s.slug, parseTags(s.tags), s.excerpt, s.status, s.content, s.series.trim(), s.order.trim()]);
  const [saved, setSaved] = useState(() =>
    snapshot({
      title: initial?.title ?? "",
      slug: initial?.slug ?? "",
      tags: (initial?.tags ?? []).join(", "),
      excerpt: initial?.excerpt ?? "",
      status: initial?.status ?? "private",
      content: initial?.content_md ?? "",
      series: initial?.series ?? "",
      order: initial?.series_order == null ? "" : String(initial.series_order),
    }),
  );
  const current = { title, slug, tags, excerpt, status, content, series, order: seriesOrder };
  const dirty = snapshot(current) !== saved;

  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);

  // Put the cursor back after a toolbar button changed the text.
  useLayoutEffect(() => {
    const sel = pendingSelection.current;
    const ta = taRef.current;
    if (sel && ta) {
      ta.focus();
      ta.setSelectionRange(sel[0], sel[1]);
      pendingSelection.current = null;
    }
  }, [content]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function onTitle(v: string) {
    setTitle(v);
    if (!slugTouched) setSlug(slugify(v, 100));
  }

  function save() {
    if (pending) return;
    setError(null);
    const order = seriesOrder.trim() === "" ? null : Number(seriesOrder);
    if (order !== null && !Number.isInteger(order)) {
      setError("Thứ tự trong series phải là một số nguyên.");
      return;
    }
    const input: NoteInput = { id, title, slug: slug.trim() || slugify(title, 100), content_md: content, excerpt, status, tags: parseTags(tags), series, series_order: order };
    startTransition(async () => {
      const res = await saveNote(input);
      if (!res.ok) {
        setError(res.error);
        toast(res.error, "danger");
        return;
      }
      setSlug(res.slug);
      setSaved(snapshot({ ...current, slug: res.slug }));
      toast("Đã lưu bài viết.", "success");
      if (!id) {
        setId(res.id);
        router.replace(`/admin/${res.id}`);
      } else {
        router.refresh();
      }
    });
  }

  function remove() {
    if (!id) return;
    startTransition(async () => {
      const res = await deleteNote(id);
      if (!res.ok) {
        setConfirmDelete(false);
        setError(res.error);
        return;
      }
      setSaved(snapshot(current)); // no "unsaved changes" warning on the way out
      router.replace("/admin");
      router.refresh();
    });
  }

  /* ───────────── history ───────────── */
  async function openHistory() {
    if (!id) return;
    setHistoryOpen(true);
    setRevision(null);
    setHistoryBusy(true);
    const res = await loadRevisions(id);
    setHistoryBusy(false);
    if (res.ok) setRevisions(res.revisions);
    else toast(res.error, "danger");
  }

  async function pickRevision(revisionId: string) {
    setHistoryBusy(true);
    const res = await loadRevision(revisionId);
    setHistoryBusy(false);
    if (res.ok) setRevision(res.revision);
    else toast(res.error, "danger");
  }

  function restoreRevision() {
    if (!revision) return;
    setTitle(revision.title);
    setContent(revision.content_md);
    setExcerpt(revision.excerpt);
    setTags(revision.tags.join(", "));
    setHistoryOpen(false);
    toast("Đã nạp bản cũ vào editor. Bấm Lưu để áp dụng, hoặc tải lại trang để bỏ.", "info");
  }

  /* ───────────── images (paste, drop or button) ───────────── */
  function insertAtCursor(text: string) {
    const ta = taRef.current;
    const s = ta ? ta.selectionStart : Number.MAX_SAFE_INTEGER;
    const e = ta ? ta.selectionEnd : Number.MAX_SAFE_INTEGER;
    pendingSelection.current = ta ? [s + text.length, s + text.length] : null;
    setContent((prev) => prev.slice(0, s) + text + prev.slice(e)); // functional: files that finish later never overwrite typing
  }

  async function uploadImages(files: File[]) {
    for (const file of files) {
      const problem = imageProblem(file);
      if (problem) {
        toast(`${file.name || "Ảnh"}: ${problem}`, "danger");
        continue;
      }
      setUploading((n) => n + 1);
      const res = await uploadNoteImage(file);
      setUploading((n) => n - 1);
      if (!res.ok) {
        toast(res.error, "danger");
        continue;
      }
      insertAtCursor(`\n![${altFromFileName(file.name)}](${res.url})\n`);
    }
  }

  /* ───────────── .md import (paste, drop or file) ───────────── */
  function applyImport(text: string) {
    const doc = parseMarkdownFile(text);
    if (doc.title) {
      setTitle(doc.title);
      if (!slugTouched || !slug) setSlug(doc.slug ?? slugify(doc.title, 100));
    }
    if (doc.slug && (!slugTouched || !slug)) setSlug(doc.slug);
    if (doc.tags) setTags(doc.tags.join(", "));
    if (doc.excerpt) setExcerpt(doc.excerpt);
    if (doc.status) setStatus(doc.status);
    setContent(doc.body);
    toast("Đã nhập nội dung Markdown.", "success");
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      toast("File quá lớn (tối đa 1 MB).", "danger");
      return;
    }
    if (content.trim() && !window.confirm("Thay toàn bộ nội dung hiện tại bằng file này?")) return;
    applyImport(await file.text());
  }

  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    // Pasting a whole .md file into an empty note fills the title, tags and so on from its front matter.
    const images = Array.from(e.clipboardData.files).filter((f) => isImageType(f.type));
    if (images.length > 0) {
      e.preventDefault();
      void uploadImages(images);
      return;
    }
    const text = e.clipboardData.getData("text/plain");
    if (!content.trim() && !title.trim() && text && (hasFrontmatter(text) || /^\s*#\s+\S/.test(text))) {
      e.preventDefault();
      applyImport(text);
    }
  }

  /* ───────────── toolbar ───────────── */
  function edit(fn: (value: string, start: number, end: number) => Selection) {
    const ta = taRef.current;
    if (!ta) return;
    const r = fn(content, ta.selectionStart, ta.selectionEnd);
    pendingSelection.current = [r.start, r.end];
    setContent(r.value);
    setTab("write");
  }
  const wrap = (before: string, after: string, placeholder: string) =>
    edit((v, s, e) => {
      const sel = v.slice(s, e) || placeholder;
      return { value: v.slice(0, s) + before + sel + after + v.slice(e), start: s + before.length, end: s + before.length + sel.length };
    });
  const prefixLines = (prefix: string) =>
    edit((v, s, e) => {
      const lineStart = s === 0 ? 0 : v.lastIndexOf("\n", s - 1) + 1;
      const lines = v.slice(lineStart, e).split("\n");
      return { value: v.slice(0, lineStart) + lines.map((l) => prefix + l).join("\n") + v.slice(e), start: s + prefix.length, end: e + prefix.length * lines.length };
    });
  const codeBlock = () =>
    edit((v, s, e) => {
      const sel = v.slice(s, e) || "code";
      const lead = s === 0 || v[s - 1] === "\n" ? "" : "\n";
      const block = `${lead}\`\`\`\n${sel}\n\`\`\`\n`;
      return { value: v.slice(0, s) + block + v.slice(e), start: s + lead.length + 4, end: s + lead.length + 4 + sel.length };
    });
  const link = () =>
    edit((v, s, e) => {
      const sel = v.slice(s, e) || "văn bản";
      const start = s + sel.length + 3; // inside the ( )
      return { value: v.slice(0, s) + `[${sel}](url)` + v.slice(e), start, end: start + 3 };
    });

  function runTool(id: ToolId) {
    switch (id) {
      case "h2": return prefixLines("## ");
      case "h3": return prefixLines("### ");
      case "bold": return wrap("**", "**", "đậm");
      case "italic": return wrap("*", "*", "nghiêng");
      case "code": return wrap("`", "`", "code");
      case "block": return codeBlock();
      case "link": return link();
      case "wiki": return wrap("[[", "]]", "tên bài");
      case "list": return prefixLines("- ");
      case "quote": return prefixLines("> ");
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "s") {
      e.preventDefault();
      save();
    } else if (k === "b" && e.target === taRef.current) {
      e.preventDefault();
      wrap("**", "**", "đậm");
    } else if (k === "i" && e.target === taRef.current) {
      e.preventDefault();
      wrap("*", "*", "nghiêng");
    }
  }

  const slugChanged = Boolean(initial && status !== "private" && slug !== initial.slug);

  return (
    <div className="space-y-5" onKeyDown={onKeyDown}>
      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/admin" className={buttonClass({ variant: "ghost", size: "sm" })}>
          ← Bài viết
        </Link>
        <span className={cn("text-label", dirty ? "text-warning-fg" : "text-fg-muted")} role="status">
          {dirty ? "Chưa lưu thay đổi" : id ? "Đã lưu" : ""}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ""; }} />
          <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            <IconUpload className="size-4" /> Nhập file .md
          </Button>
          {id && (
            <Button type="button" variant="secondary" size="sm" onClick={() => void openHistory()}>
              <IconClock className="size-4" /> Lịch sử
            </Button>
          )}
          {id && (
            <a href={`/admin/export?id=${id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
              <IconDownload className="size-4" /> Tải .md
            </a>
          )}
          {id && status !== "private" && (
            <Link href={`/p/${slug}`} target="_blank" className={buttonClass({ variant: "secondary", size: "sm" })}>
              <IconExternal className="size-4" /> Xem bài
            </Link>
          )}
          {id && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} className="text-danger-fg">
              <IconTrash className="size-4" /> Xóa
            </Button>
          )}
          <Button type="button" size="sm" onClick={save} disabled={pending || !title.trim()}>
            {pending ? "Đang lưu…" : "Lưu (Ctrl+S)"}
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {error}
        </p>
      )}

      {/* Details */}
      <div className="space-y-4">
        <input
          value={title}
          onChange={(e) => onTitle(e.target.value)}
          placeholder="Tiêu đề bài viết"
          aria-label="Tiêu đề"
          maxLength={200}
          className="w-full bg-transparent text-2xl font-semibold tracking-tight text-fg placeholder:text-fg-subtle focus-visible:outline-none sm:text-3xl"
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Đường dẫn (slug)" hint={slugChanged ? "Đổi slug sẽ làm link cũ của bài này không còn hoạt động." : `/p/${slug || "…"}`}>
            <Input
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              maxLength={100}
              spellCheck={false}
              className="font-mono text-meta"
            />
          </Field>
          <Field label="Trạng thái" hint={status === "unlisted" ? "Không hiện trong danh sách, chỉ ai có link mới xem được." : status === "private" ? "Chỉ bạn thấy." : "Hiện công khai, có thể tìm thấy."}>
            <select value={status} onChange={(e) => setStatus(e.target.value as NoteStatus)} className={inputClass}>
              {NOTE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tag" hint="Cách nhau bằng dấu phẩy, tối đa 10.">
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="docker, linux, devops" spellCheck={false} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Series (tùy chọn)" hint="Gom nhiều bài thành một chuỗi, ví dụ “Học Kubernetes từ 0”." className="sm:col-span-2">
            <Input value={series} onChange={(e) => setSeries(e.target.value)} list="series-titles" maxLength={100} placeholder="Để trống nếu bài không thuộc series nào" />
            <datalist id="series-titles">
              {seriesTitles.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
          <Field label="Thứ tự trong series" hint="Để trống: xếp cuối series.">
            <Input type="number" inputMode="numeric" min={0} max={9999} step={1} value={seriesOrder} onChange={(e) => setSeriesOrder(e.target.value)} disabled={!series.trim()} className="no-spin" />
          </Field>
        </div>
        <Field label="Tóm tắt" hint="Để trống thì tự lấy khoảng 200 ký tự đầu của bài.">
          <Textarea value={excerpt} onChange={(e) => setExcerpt(e.target.value)} rows={2} maxLength={500} className="min-h-0" />
        </Field>
      </div>

      {/* Editor + preview */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Định dạng Markdown">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.title}
              aria-label={t.title}
              onMouseDown={(e) => e.preventDefault()} // keep the selection in the textarea
              onClick={() => runTool(t.id)}
              className={cn("h-8 rounded-md px-2 text-label font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg", t.className)}
            >
              {t.label}
            </button>
          ))}
          <input ref={imageRef} type="file" accept={IMAGE_TYPES.join(",")} multiple hidden onChange={(e) => { void uploadImages(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          <button
            type="button"
            title="Chèn ảnh (hoặc dán, kéo thả vào ô soạn)"
            aria-label="Chèn ảnh"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => imageRef.current?.click()}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-label font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <IconImage className="size-4" /> Ảnh
          </button>
          {uploading > 0 && (
            <span role="status" className="px-2 text-label text-fg-muted">
              Đang tải {uploading} ảnh…
            </span>
          )}
          <div className="ml-auto flex gap-1 rounded-lg bg-surface-2 p-0.5 lg:hidden" role="tablist">
            {(["write", "preview"] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                type="button"
                onClick={() => setTab(k)}
                className={cn("h-7 rounded-md px-3 text-label font-medium", tab === k ? "bg-surface text-fg shadow-sm" : "text-fg-muted")}
              >
                {k === "write" ? "Viết" : "Xem trước"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className={cn(tab === "write" ? "block" : "hidden", "lg:block")}>
            <textarea
              ref={taRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onPaste={onPaste}
              onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
              onDrop={(e) => {
                const files = Array.from(e.dataTransfer.files);
                const images = files.filter((f) => isImageType(f.type));
                if (images.length > 0) {
                  e.preventDefault();
                  void uploadImages(images);
                } else if (files[0]) {
                  e.preventDefault();
                  void importFile(files[0]);
                }
              }}
              placeholder={"Viết bằng Markdown, dán nội dung file .md, hoặc dán / kéo thả ảnh vào đây…\n\n## Một tiêu đề\n\nĐoạn văn, `code`, danh sách, bảng…"}
              aria-label="Nội dung (Markdown)"
              spellCheck={false}
              className={cn(inputClass, "h-[70dvh] min-h-80 resize-none py-3 font-mono text-meta leading-6")}
            />
          </div>
          <div className={cn(tab === "preview" ? "block" : "hidden", "lg:block")}>
            <div className="h-[70dvh] min-h-80 overflow-y-auto rounded-lg border border-border bg-surface p-5" aria-label="Xem trước">
              {content.trim() ? <MarkdownPreview>{resolveWikilinks(content, noteIndex, { keepUnresolved: true })}</MarkdownPreview> : <p className="text-fg-subtle">Xem trước sẽ hiện ở đây.</p>}
            </div>
          </div>
        </div>
        <p className="text-label text-fg-muted">
          {content.length.toLocaleString("vi-VN")} ký tự · khoảng {readingMinutes(content)} phút đọc
        </p>
      </div>

      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} label="Lịch sử phiên bản" variant="wide">
        <div className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-card font-semibold">Lịch sử phiên bản</h2>
              <p className="text-label text-fg-muted">Bản cũ được lưu khi bạn sửa nội dung (tối đa một bản mỗi 5 phút, giữ 50 bản gần nhất).</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setHistoryOpen(false)}>
              Đóng
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
            <ul className="max-h-[55dvh] space-y-1 overflow-y-auto" aria-label="Các phiên bản">
              {revisions === null && <li className="text-meta text-fg-muted">Đang tải…</li>}
              {revisions?.length === 0 && <li className="text-meta text-fg-muted">Chưa có bản cũ nào. Bản cũ xuất hiện sau lần sửa nội dung đầu tiên.</li>}
              {revisions?.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => void pickRevision(r.id)}
                    aria-current={revision?.id === r.id}
                    className={cn("w-full rounded-lg px-3 py-2 text-left text-meta transition-colors hover:bg-surface-2", revision?.id === r.id && "bg-surface-2")}
                  >
                    <span className="block font-medium text-fg">{new Date(r.created_at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}</span>
                    <span className="block truncate text-label text-fg-muted">
                      {r.title} · {r.content_length.toLocaleString("vi-VN")} ký tự
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="min-h-40 rounded-lg border border-border p-4">
              {revision ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-fg">{revision.title}</p>
                    <Button size="sm" onClick={restoreRevision}>
                      Khôi phục bản này
                    </Button>
                  </div>
                  <div className="max-h-[48dvh] overflow-y-auto">
                    <MarkdownPreview>{revision.content_md}</MarkdownPreview>
                  </div>
                </div>
              ) : (
                <p className="text-meta text-fg-muted">{historyBusy ? "Đang tải…" : "Chọn một phiên bản để xem."}</p>
              )}
            </div>
          </div>
        </div>
      </Dialog>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} label="Xóa bài viết">
        <div className="space-y-4 p-6">
          <h2 className="text-card font-semibold">Xóa bài này?</h2>
          <p className="text-meta text-fg-muted">“{title || "Bài chưa đặt tên"}” sẽ bị xóa vĩnh viễn và không khôi phục được.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Hủy
            </Button>
            <Button variant="danger" onClick={remove} disabled={pending}>
              {pending ? "Đang xóa…" : "Xóa bài"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
