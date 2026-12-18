"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteNote, saveNote, snapshotNote } from "@/app/admin/actions";
import { MarkdownPreview } from "@/components/markdown-preview";
import { Button, buttonClass } from "@/components/ui/button";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { ActionMenu, IconMore, menuItem } from "@/components/action-menu";
import { IconArrowLeft, IconChevronRight, IconClock, IconDownload, IconExternal, IconEye, IconMenu, IconTrash, IconUpload } from "@/components/ui/icons";
import { Field, Input, inputClass } from "@/components/ui/input";
import { FixHeadingsDialog } from "@/components/fix-headings-dialog";
import { RestructureDialog, IconSparkle } from "@/components/restructure-dialog";
import { ReviewToggle } from "@/components/review-toggle";
import { SharePanel } from "@/components/share-panel";
import { SuggestDialog, type SuggestPick } from "@/components/suggest-dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { countWords, pasteUrlOverSelection } from "@/lib/editor-keys";
import { hasFrontmatter, parseMarkdownFile } from "@/lib/frontmatter";
import type { RestructureResult } from "@/lib/restructure";
import type { Suggestion } from "@/lib/suggest";
import { fieldsKey, type DraftFields } from "@/lib/note-draft";
import type { Revision } from "@/lib/notes";
import { resolveWikilinks } from "@/lib/wikilinks";
import { MAX_INPUT_BYTES, altFromFileName, formatBytes, imageProblem, isImageType } from "@/lib/images";
import { type NoteInput } from "@/lib/note-schema";
import { parseTags, readingMinutes, slugify } from "@/lib/text";
import { uploadNoteImage } from "@/lib/upload-image";
import { DeleteNoteDialog, QuizDialog } from "./editor/editor-dialogs";
import { FormatToolbar, WikiSuggestions } from "./editor/format-toolbar";
import { HistoryDialog } from "./editor/history-dialog";
import { useMarkdownEditing } from "./editor/use-markdown-editing";
import { useNoteDraft } from "./editor/use-note-draft";
import { AiLeft } from "./ai-left";

export type EditorInitial = {
  id: string;
  title: string;
  slug: string;
  content_md: string;
  /** The secret of the share link, when the post is shared. */
  share_token: string | null;
  tags: string[];
  series: string;
  series_order: number | null;
};

const MAX_IMPORT_BYTES = 1024 * 1024;

const fieldsOf = (initial?: EditorInitial): DraftFields => ({
  title: initial?.title ?? "",
  slug: initial?.slug ?? "",
  tags: (initial?.tags ?? []).join(", "),
  content: initial?.content_md ?? "",
  series: initial?.series ?? "",
  order: initial?.series_order == null ? "" : String(initial.series_order),
});

/** The title field and the hidden copy that sizes it are set in the same type. */
const titleText = "w-full min-w-0 wrap-anywhere border-b-2 border-transparent pb-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl";

export function NoteEditor({
  initial,
  seriesTitles = [],
  noteIndex = [],
  reviewDueOn = null,
  aiEnabled = false,
  aiHint,
  aiLeft = null,
  aiLimit = null,
}: {
  initial?: EditorInitial;
  /** The server has an AI key and this person has an allowance, so the AI buttons can work. */
  aiEnabled?: boolean;
  aiHint?: string;
  /** AI uses left today; null when there is no limit (the owner of the site). */
  aiLeft?: number | null;
  /** the daily allowance, for "N of M" */
  aiLimit?: number | null;
  /** Due date of the next review reminder, or null when the post is not in the schedule. */
  reviewDueOn?: string | null;
  seriesTitles?: string[];
  /** Published notes, so [[links]] in the preview can be checked. */
  noteIndex?: { id?: string; slug: string; title: string }[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();

  const [id, setId] = useState(initial?.id);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  // The name is tucked away; it opens by itself when a save was refused because of it.
  const [slugOpen, setSlugOpen] = useState(false);
  // Tags, series and sharing are folded under the title so that the text comes first.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [tags, setTags] = useState((initial?.tags ?? []).join(", "));
  const [shareToken, setShareToken] = useState<string | null>(initial?.share_token ?? null);
  const [content, setContent] = useState(initial?.content_md ?? "");
  const [series, setSeries] = useState(initial?.series ?? "");
  const [seriesOrder, setSeriesOrder] = useState(initial?.series_order == null ? "" : String(initial.series_order));
  const [aiOpen, setAiOpen] = useState(false);
  // Each time the dialog is opened it starts fresh (a new key), so an old answer never sits next to text that has changed since.
  const [aiRun, setAiRun] = useState(0);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestRun, setSuggestRun] = useState(0);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizRun, setQuizRun] = useState(0);
  // What the fields held just before the AI version went in: "Undo AI" puts it back, until the next save.
  const [fixHeadingsOpen, setFixHeadingsOpen] = useState(false);
  // The text before and after "Fix heading levels". The undo button is offered only while the text is still the fixed one: after more typing it would throw that away.
  const [headingUndo, setHeadingUndo] = useState<{ before: string; after: string } | null>(null);
  const [aiUndo, setAiUndo] = useState<{ title: string; slug: string; slugTouched: boolean; tags: string; content: string; series: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState<string | null>(null);
  // Shown under the title after a Save was tried without one; it goes away as soon as there is a title.
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploading, setUploading] = useState(0);

  const snapshot = fieldsKey;
  const [saved, setSaved] = useState(() => snapshot(fieldsOf(initial)));
  const current = { title, slug, tags, content, series, order: seriesOrder };
  const dirty = snapshot(current) !== saved;

  const initialFields = useMemo(() => fieldsOf(initial), [initial]);
  const draft = useNoteDraft({ noteId: initial?.id, initial: initialFields, fields: current, dirty });

  function restoreDraft() {
    const f = draft.take();
    if (!f) return;
    setTitle(f.title);
    setSlug(f.slug);
    setSlugTouched(true);
    setTags(f.tags);
    setContent(f.content);
    setSeries(f.series);
    setSeriesOrder(f.order);
    toast("Draft restored. Click Save to keep it.", "info");
  }

  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const md = useMarkdownEditing({ taRef, content, setContent, showWrite: () => setTab("write"), noteIndex });

  // Unsaved text, or an image still uploading (its link would be put in a page that is gone).
  useLeaveWarning(dirty || uploading > 0, "You have changes that are not saved. Leave this page and lose them?");

  function onTitle(v: string) {
    setTitle(v);
    if (!slugTouched) setSlug(slugify(v, 100));
  }

  function save() {
    if (pending) return;
    setError(null);
    // The button stays usable so the person is told what is missing, instead of facing a button that does nothing.
    if (!title.trim()) {
      setTitleError("Enter a title to save the post.");
      titleRef.current?.focus();
      return;
    }
    const order = seriesOrder.trim() === "" ? null : Number(seriesOrder);
    if (order !== null && !Number.isInteger(order)) {
      setError("The order in the series must be a whole number.");
      setDetailsOpen(true);
      return;
    }
    const input: NoteInput = { id, title, slug: slug.trim() || slugify(title, 100), content_md: content, tags: parseTags(tags), series, series_order: order };
    startTransition(async () => {
      const res = await saveNote(input);
      if (!res.ok) {
        setError(res.error);
        if (/slug/i.test(res.error)) {
          setDetailsOpen(true);
          setSlugOpen(true);
        }
        if (/series/i.test(res.error)) setDetailsOpen(true);
        toast(res.error, "danger");
        return;
      }
      setSlug(res.slug);
      setAiUndo(null); // the text before the AI version is in the history now (it was kept when the AI version went in)
      setHeadingUndo(null); // a saved text is the starting point now; the history keeps the one before
      setSaved(snapshot({ ...current, slug: res.slug }));
      draft.clear(); // what the draft held is now in the database
      toast("Post saved.", "success");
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
      draft.clear();
      router.replace("/admin");
      router.refresh();
    });
  }

  async function applyAi(r: RestructureResult) {
    // A saved note: keep the text being replaced in its history first (the history only keeps one version per 5 minutes).
    if (id) {
      const kept = await snapshotNote(id);
      if (!kept.ok) {
        toast(kept.error, "danger");
        return;
      }
    }
    setAiUndo({ title, slug, slugTouched, tags, content, series });
    setContent(r.content_md);
    setAiOpen(false);
    // A post that still lacks its title or tags is next in line for "Suggest details": open it, ready to click.
    // (Nothing is sent until the person clicks "Suggest" there.)
    const missing = title.trim() === "" || parseTags(tags).length === 0;
    if (missing) {
      setSuggestRun((n) => n + 1);
      setSuggestOpen(true);
      toast("The restructured text is in the editor. Next: suggest the missing details.", "success");
    } else if (dirty) {
      // The history keeps the SAVED text; what was typed since the last save lives only in "Undo AI" until the page is closed.
      toast("The restructured text is in the editor. Your unsaved edits are kept only by “Undo AI” until you leave the page: use it now if you want them back.", "success");
    } else {
      toast("The restructured text is in the editor. Read it through, then Save. “Undo AI” brings your text back.", "success");
    }
  }

  /** Not through the browser's editing command: many lines would arrive as dozens of edits and the undo history would be lost. `headingUndo` is the undo instead. */
  function applyHeadingFix(text: string) {
    setHeadingUndo({ before: content, after: text });
    setContent(text);
    setFixHeadingsOpen(false);
    setTab("write");
    toast("Heading levels fixed. Read the outline, then Save. “Undo heading fix” puts the old levels back.", "success");
  }

  function undoHeadingFix() {
    if (!headingUndo) return;
    setContent(headingUndo.before);
    setHeadingUndo(null);
  }

  /** Fill in the fields the person ticked in "Suggest details". The text of the post is not touched. */
  function applySuggestion(s: Suggestion, pick: SuggestPick) {
    setAiUndo((u) => u ?? { title, slug, slugTouched, tags, content, series });
    if (pick.title && s.title) onTitle(s.title);
    if (pick.tags && s.tags.length > 0) setTags(s.tags.join(", "));
    if (pick.series && s.series) setSeries(s.series);
    setSuggestOpen(false);
    toast("Details filled in. Check them, then Save. “Undo AI” puts the old ones back.", "success");
  }

  function undoAi() {
    if (!aiUndo) return;
    setTitle(aiUndo.title);
    setSlug(aiUndo.slug);
    setSlugTouched(aiUndo.slugTouched);
    setTags(aiUndo.tags);
    setSeries(aiUndo.series);
    setContent(aiUndo.content);
    setAiUndo(null);
  }

  function restoreRevision(revision: Revision) {
    // The old version replaces the title, text and tags in the editor; what was typed since the last save would be gone.
    if (dirty && !window.confirm("Replace your unsaved changes with this old version?")) return;
    setTitle(revision.title);
    setContent(revision.content_md);
    setTags(revision.tags.join(", "));
    setHistoryOpen(false);
    toast("Old version loaded into the editor. Click Save to apply it, or reload the page to discard.", "info");
  }

  async function uploadImages(files: File[]) {
    for (const file of files) {
      const problem = imageProblem(file, MAX_INPUT_BYTES);
      if (problem) {
        toast(`${file.name || "Image"}: ${problem}`, "danger");
        continue;
      }
      setUploading((n) => n + 1);
      const res = await uploadNoteImage(file);
      setUploading((n) => n - 1);
      if (!res.ok) {
        toast(res.error, "danger");
        continue;
      }
      md.insertAtCursor(`\n![${altFromFileName(file.name)}](${res.url})\n`);
      if (res.after < res.before * 0.8) toast(`Image optimized: ${formatBytes(res.before)} → ${formatBytes(res.after)}.`, "info");
    }
  }

  function applyImport(text: string) {
    const doc = parseMarkdownFile(text);
    if (doc.title) {
      setTitle(doc.title);
      if (!slugTouched || !slug) setSlug(doc.slug ?? slugify(doc.title, 100));
    }
    if (doc.slug && (!slugTouched || !slug)) setSlug(doc.slug);
    if (doc.tags) setTags(doc.tags.join(", "));
    setContent(doc.body);
    toast("Markdown content imported.", "success");
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      toast("File is too large (max 1 MB).", "danger");
      return;
    }
    if (content.trim() && !window.confirm("Replace the current content with this file?")) return;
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
    const ta = e.currentTarget;
    const linked = pasteUrlOverSelection(ta.value, ta.selectionStart, ta.selectionEnd, text);
    if (linked) {
      e.preventDefault();
      md.applyEdit(ta, linked);
      return;
    }
    if (!content.trim() && !title.trim() && text && (hasFrontmatter(text) || /^\s*#\s+\S/.test(text))) {
      e.preventDefault();
      applyImport(text);
    }
  }

  const words = countWords(content);

  function onKeyDown(e: React.KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "s") {
      e.preventDefault();
      save();
    } else if (k === "b" && e.target === taRef.current) {
      e.preventDefault();
      md.wrap("**", "**", "bold");
    } else if (k === "i" && e.target === taRef.current) {
      e.preventDefault();
      md.wrap("*", "*", "italic");
    } else if (k === "k" && e.target === taRef.current) {
      e.preventDefault();
      md.link();
    }
  }

  const titleMessage = titleError && !title.trim() ? titleError : null;
  const tagList = parseTags(tags);
  const summary = [
    tagList.length > 0 ? tagList.map((t) => `#${t}`).join(" ") : "No tags",
    series.trim() ? `${series.trim()}${seriesOrder.trim() ? ` #${seriesOrder.trim()}` : ""}` : "No series",
    shareToken ? "Shared with a link" : "Private",
  ].join(" · ");
  const aiOffHint = aiHint ?? "AI is not available";

  return (
    <div className="space-y-4" onKeyDown={onKeyDown}>
      <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ""; }} />
      {/* Stays in view while the page scrolls: Save is never out of reach. Below the top bar on a phone, at the top on a wide screen. */}
      <div className="sticky top-16 z-10 -mx-4 flex flex-wrap items-center gap-1.5 border-b border-border-subtle bg-surface/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:gap-2 sm:px-6 lg:top-0 lg:mx-0 lg:px-0">
        <Link href="/admin" aria-label="Back to posts" className={buttonClass({ variant: "ghost", size: "sm" })}>
          <IconArrowLeft className="size-4" />
          <span className="hidden sm:inline">Posts</span>
        </Link>
        <span className={cn("mr-auto text-label", dirty ? "text-warning-fg" : "text-fg-muted")} role="status">
          {dirty ? "Unsaved changes" : id ? "Saved" : ""}
        </span>
        {aiUndo && (
          <Button type="button" variant="ghost" size="sm" onClick={undoAi}>
            Undo AI
          </Button>
        )}
        {headingUndo && content === headingUndo.after && (
          <Button type="button" variant="ghost" size="sm" onClick={undoHeadingFix}>
            Undo heading fix
          </Button>
        )}
        {id && (
          <Link href={`/admin/${id}/read`} target="_blank" rel="noopener noreferrer" title="Opens the saved version of this post" className={buttonClass({ variant: "secondary", size: "sm" })}>
            <IconEye className="size-4" />
            <span className="sr-only sm:not-sr-only">Read</span>
          </Link>
        )}
        <ActionMenu
          label="AI tools"
          trigger={
            <>
              <IconSparkle className="size-4" /> AI
            </>
          }
        >
          {(run) => (
            <>
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                disabled={!aiEnabled || content.trim() === ""}
                onClick={run(() => {
                  setAiRun((n) => n + 1);
                  setAiOpen(true);
                })}
              >
                <IconSparkle className="size-4" /> Restructure with AI
              </button>
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                disabled={!aiEnabled || content.trim() === ""}
                onClick={run(() => {
                  setSuggestRun((n) => n + 1);
                  setSuggestOpen(true);
                })}
              >
                <IconSparkle className="size-4" /> Suggest details
              </button>
              {id && (
                <button
                  type="button"
                  role="menuitem"
                  className={menuItem}
                  disabled={!aiEnabled}
                  onClick={run(() => {
                    setQuizRun((n) => n + 1);
                    setQuizOpen(true);
                  })}
                >
                  <IconSparkle className="size-4" /> Quiz me
                </button>
              )}
              {/* Why the items are off, or what is left, said in words: a tooltip is out of reach on a touch screen. */}
              <div className="space-y-0.5 px-2.5 py-1.5">
                <p className="text-label text-fg-muted">
                  {!aiEnabled ? aiOffHint : content.trim() === "" ? "Write or paste some text first." : "They work on the text in the editor."}
                </p>
                {aiEnabled && <AiLeft left={aiLeft} limit={aiLimit} />}
              </div>
            </>
          )}
        </ActionMenu>
        <ActionMenu label="More actions" trigger={<IconMore />}>
          {(run) => (
            <>
              <button type="button" role="menuitem" className={menuItem} onClick={run(() => fileRef.current?.click())}>
                <IconUpload className="size-4" /> Import .md file
              </button>
              <button type="button" role="menuitem" className={menuItem} disabled={content.trim() === ""} onClick={run(() => setFixHeadingsOpen(true))}>
                <IconMenu className="size-4" /> Fix heading levels
              </button>
              {id && (
                <>
                  <button type="button" role="menuitem" className={menuItem} onClick={run(() => setHistoryOpen(true))}>
                    <IconClock className="size-4" /> History
                  </button>
                  <a role="menuitem" href={`/admin/export?id=${id}`} className={menuItem} onClick={run()}>
                    <IconDownload className="size-4" /> Download .md
                  </a>
                  {shareToken && (
                    <Link role="menuitem" href={`/p/${shareToken}`} target="_blank" rel="noopener noreferrer" className={menuItem} onClick={run()}>
                      <IconExternal className="size-4" /> Open shared page
                    </Link>
                  )}
                  <div role="separator" className="my-1 h-px bg-border" />
                  <button type="button" role="menuitem" className={cn(menuItem, "text-danger-fg! hover:bg-danger-subtle")} onClick={run(() => setConfirmDelete(true))}>
                    <IconTrash className="size-4" /> Delete post
                  </button>
                </>
              )}
            </>
          )}
        </ActionMenu>
        <Button type="button" size="sm" onClick={save} disabled={pending} title="Save (Ctrl+S)">
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {error}
        </p>
      )}

      {draft.offer && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-warning bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
          <p className="min-w-0 flex-1">
            Unsaved text from {new Date(draft.offer.savedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} was found in this browser. Restoring only loads it into the editor; nothing is saved until you click Save.
          </p>
          <Button type="button" size="sm" variant="secondary" onClick={restoreDraft}>
            Restore draft
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={draft.discard}>
            Discard
          </Button>
        </div>
      )}

      <div className="space-y-2">
        <div>
          <label htmlFor="note-title" className="sr-only">
            Title
          </label>
          {/* The hidden copy under the field gives the row its height, so a long title wraps instead of running out of sight. */}
          <div className="grid *:[grid-area:1/1]">
            <textarea
              id="note-title"
              ref={titleRef}
              rows={1}
              value={title}
              onChange={(e) => onTitle(e.target.value.replace(/[\r\n]+/g, " "))}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="Post title"
              required
              aria-invalid={titleMessage ? true : undefined}
              aria-describedby={titleMessage ? "note-title-error" : undefined}
              maxLength={200}
              className={cn(titleText, "h-full resize-none overflow-hidden bg-transparent text-fg placeholder:text-fg-subtle focus-visible:border-border focus-visible:outline-none aria-[invalid=true]:border-danger")}
            />
            <div aria-hidden className={cn(titleText, "invisible whitespace-pre-wrap")}>
              {title}{" "}
            </div>
          </div>
          {titleMessage && (
            <p id="note-title-error" role="alert" className="text-meta text-danger-fg">
              {titleMessage}
            </p>
          )}
        </div>

        {/* A native <details>: the fields stay mounted while folded, so what was typed or switched in them is kept. */}
        <details open={detailsOpen} onToggle={(e) => setDetailsOpen(e.currentTarget.open)} className="group rounded-xl border border-border">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 text-meta [&::-webkit-details-marker]:hidden">
            <IconChevronRight className="size-4 shrink-0 text-fg-muted transition-transform group-open:rotate-90" />
            <span className="shrink-0 font-semibold text-fg">Details</span>
            <span className="min-w-0 truncate text-fg-muted">{summary}</span>
          </summary>
          <div className="space-y-4 border-t border-border p-4">
            <Field label="Tag" hint="Separate with commas, up to 10.">
              <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="docker, linux, devops" spellCheck={false} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Series (optional)" hint="Group posts into a sequence, for example “Learn Kubernetes from 0”." className="sm:col-span-2">
                <Input value={series} onChange={(e) => setSeries(e.target.value)} list="series-titles" maxLength={100} placeholder="Leave empty if the post is not part of a series" />
                <datalist id="series-titles">
                  {seriesTitles.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </Field>
              <Field label="Order in series" hint="Leave empty to put it last in the series.">
                <Input type="number" inputMode="numeric" min={0} max={9999} step={1} value={seriesOrder} onChange={(e) => setSeriesOrder(e.target.value)} disabled={!series.trim()} className="no-spin" />
              </Field>
            </div>
            <SharePanel noteId={id} token={shareToken} onToken={setShareToken} />
            <ReviewToggle noteId={id} initialDueOn={reviewDueOn} />
            <details open={slugOpen} onToggle={(e) => setSlugOpen(e.currentTarget.open)} className="rounded-xl border border-border px-4 py-3">
              <summary className="cursor-pointer py-1.5 text-meta font-medium text-fg-muted hover:text-fg">
                Advanced: name for [[links]] <code className="ml-1 font-mono text-label text-fg">{slug || "(made from the title)"}</code>
              </summary>
              <div className="mt-3 max-w-xl">
                <Field label="Name (slug)" hint="Made from the title. It is what [[name]] links and file names use; it is not part of a share link, and changing it breaks [[links]] to this post that use the old name.">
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
              </div>
            </details>
          </div>
        </details>
      </div>

      <div className="space-y-2">
        <FormatToolbar onTool={md.runTool} onImages={(files) => void uploadImages(files)} uploading={uploading} tab={tab} onTab={setTab} />

        <div className="grid gap-4 lg:grid-cols-2">
          <div className={cn(tab === "write" ? "block" : "hidden", "relative lg:block")}>
            <textarea
              ref={taRef}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                md.syncWiki(e.target);
              }}
              onKeyDown={md.onEditorKey}
              onKeyUp={(e) => !["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(e.key) && md.syncWiki(e.currentTarget)}
              onClick={(e) => md.syncWiki(e.currentTarget)}
              onBlur={md.closeWiki}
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
              placeholder={"Write in Markdown, paste the contents of a .md file, or paste / drag images here…\n\n## A heading\n\nA paragraph, `code`, a list, a table…"}
              aria-label="Content (Markdown)"
              spellCheck={false}
              className={cn(inputClass, "block h-[60dvh] min-h-80 resize-none py-3 font-mono text-meta leading-6 lg:h-[calc(100dvh-17.5rem)]")}
            />
            {md.wiki.open && <WikiSuggestions matches={md.wiki.matches} row={md.wiki.row} onPick={(n) => taRef.current && md.wiki.accept(taRef.current, n)} />}
          </div>
          <div className={cn(tab === "preview" ? "block" : "hidden", "lg:block")}>
            <div className="h-[60dvh] min-h-80 overflow-y-auto rounded-lg border border-border bg-surface p-5 lg:h-[calc(100dvh-17.5rem)]" aria-label="Preview">
              {content.trim() ? <MarkdownPreview>{resolveWikilinks(content, noteIndex, { keepUnresolved: true, href: (n) => (n.id ? `/admin/${n.id}` : "") })}</MarkdownPreview> : <p className="text-fg-subtle">The preview will appear here.</p>}
            </div>
          </div>
        </div>
        <p className="text-label tabular-nums text-fg-muted">
          {words.toLocaleString("en-US")} {words === 1 ? "word" : "words"} · {content.length.toLocaleString("en-US")} characters · {readingMinutes(content)} min read
        </p>
      </div>

      <FixHeadingsDialog open={fixHeadingsOpen} onClose={() => setFixHeadingsOpen(false)} content={content} onApply={applyHeadingFix} />

      {aiEnabled && (
        <RestructureDialog
          key={aiRun}
          open={aiOpen}
          onClose={() => setAiOpen(false)}
          content={content}
          onApply={applyAi}
        />
      )}

      {aiEnabled && (
        <SuggestDialog
          key={`s${suggestRun}`}
          open={suggestOpen}
          onClose={() => setSuggestOpen(false)}
          content={content}
          title={title}
          tags={parseTags(tags)}
          series={series}
          onApply={applySuggestion}
        />
      )}

      {aiEnabled && id && <QuizDialog noteId={id} title={title} dirty={dirty} open={quizOpen} run={quizRun} onClose={() => setQuizOpen(false)} aiLeft={aiLeft} aiLimit={aiLimit} />}

      {id && <HistoryDialog noteId={id} open={historyOpen} onClose={() => setHistoryOpen(false)} onRestore={restoreRevision} />}

      <DeleteNoteDialog open={confirmDelete} title={title} pending={pending} onClose={() => setConfirmDelete(false)} onDelete={remove} />
    </div>
  );
}
