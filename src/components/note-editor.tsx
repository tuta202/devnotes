"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteNote, loadRevision, loadRevisions, saveNote, snapshotNote } from "@/app/admin/actions";
import { MarkdownPreview } from "@/components/markdown-preview";
import { Button, buttonClass } from "@/components/ui/button";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { CloseWarning, useCloseGuard } from "@/components/ui/close-guard";
import { Dialog } from "@/components/ui/dialog";
import { IconClock, IconDownload, IconExternal, IconEye, IconImage, IconMenu, IconTrash, IconUpload } from "@/components/ui/icons";
import { Field, Input, RequiredMark, inputClass } from "@/components/ui/input";
import { FixHeadingsDialog } from "@/components/fix-headings-dialog";
import { RestructureDialog, IconSparkle } from "@/components/restructure-dialog";
import { QuizPanel } from "@/components/quiz-panel";
import { ReviewToggle } from "@/components/review-toggle";
import { SharePanel } from "@/components/share-panel";
import { SuggestDialog, type SuggestPick } from "@/components/suggest-dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { acceptWiki, backspacePair, calloutEdit, continueList, countWords, diagramEdit, filterNotes, indentLines, linkEdit, pasteUrlOverSelection, tableEdit, typeChar, wikiQuery, type Edit, type WikiQuery } from "@/lib/editor-keys";
import { hasFrontmatter, parseMarkdownFile } from "@/lib/frontmatter";
import type { RestructureResult } from "@/lib/restructure";
import type { Suggestion } from "@/lib/suggest";
import { draftKey, fieldsKey, isWorthKeeping, readDraft, removeDraft, writeDraft, type DraftFields, type NoteDraft } from "@/lib/note-draft";
import type { Revision, RevisionRow } from "@/lib/notes";
import { resolveWikilinks } from "@/lib/wikilinks";
import { IMAGE_TYPES, MAX_INPUT_BYTES, altFromFileName, formatBytes, imageProblem, isImageType } from "@/lib/images";
import { type NoteInput } from "@/lib/note-schema";
import { parseTags, readingMinutes, slugify } from "@/lib/text";
import { uploadNoteImage } from "@/lib/upload-image";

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
/** Typing pauses this long before the unsaved text is copied to the browser's draft storage. */
const DRAFT_DELAY_MS = 600;

/** The editor's fields as they are when the post is opened. */
const fieldsOf = (initial?: EditorInitial): DraftFields => ({
  title: initial?.title ?? "",
  slug: initial?.slug ?? "",
  tags: (initial?.tags ?? []).join(", "),
  content: initial?.content_md ?? "",
  series: initial?.series ?? "",
  order: initial?.series_order == null ? "" : String(initial.series_order),
});

type ToolId = "wiki" | "h2" | "h3" | "bold" | "italic" | "code" | "block" | "link" | "list" | "task" | "quote" | "callout" | "table" | "diagram";
const TOOLS: { id: ToolId; label: string; title: string; className?: string }[] = [
  { id: "h2", label: "H2", title: "Large heading" },
  { id: "h3", label: "H3", title: "Small heading" },
  { id: "bold", label: "B", title: "Bold (Ctrl+B)", className: "font-bold" },
  { id: "italic", label: "I", title: "Italic (Ctrl+I)", className: "italic" },
  { id: "code", label: "`code`", title: "Inline code", className: "font-mono" },
  { id: "block", label: "{ }", title: "Code block", className: "font-mono" },
  { id: "link", label: "Link", title: "Insert link (Ctrl+K)" },
  { id: "wiki", label: "[[ ]]", title: "Link to another post on this blog", className: "font-mono" },
  { id: "list", label: "• List", title: "List" },
  { id: "task", label: "☑ Tasks", title: "Task list" },
  { id: "quote", label: "❝ Quote", title: "Quote" },
  { id: "callout", label: "Callout", title: "Callout box: Note, Tip, Important, Warning or Caution" },
  { id: "table", label: "Table", title: "Table" },
  { id: "diagram", label: "Diagram", title: "Diagram (Mermaid)" },
];

/** Markdown editor: write on the left, live preview on the right (tabs on a phone). The note is saved as plain Markdown. */
export function NoteEditor({
  initial,
  seriesTitles = [],
  noteIndex = [],
  reviewDueOn = null,
  aiEnabled = false,
  aiHint,
  aiLeft = null,
}: {
  initial?: EditorInitial;
  /** The server has an AI key and this person has an allowance, so the AI buttons can work. */
  aiEnabled?: boolean;
  /** Why the AI buttons are off (shown as their tooltip). */
  aiHint?: string;
  /** AI uses left today; null when there is no limit (the owner of the site). */
  aiLeft?: number | null;
  /** Due date of the next review reminder, or null when the post is not in the schedule. */
  reviewDueOn?: string | null;
  /** Series that already exist, offered as suggestions. */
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
  const [quizWorking, setQuizWorking] = useState(false);
  const quizGuard = useCloseGuard(quizWorking, () => setQuizOpen(false));
  // What the fields held just before the AI version went in: "Undo AI" puts it back, until the next save.
  const [fixHeadingsOpen, setFixHeadingsOpen] = useState(false);
  // The text before and after "Fix heading levels". The undo button is offered only while the text is still the fixed one: after more typing it would throw that away.
  const [headingUndo, setHeadingUndo] = useState<{ before: string; after: string } | null>(null);
  const [aiUndo, setAiUndo] = useState<{ title: string; slug: string; slugTouched: boolean; tags: string; content: string; series: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<RevisionRow[] | null>(null);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState<string | null>(null);
  // Shown under the title after a Save was tried without one; it goes away as soon as there is a title.
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploading, setUploading] = useState(0);

  const snapshot = fieldsKey;
  const [saved, setSaved] = useState(() => snapshot(fieldsOf(initial)));
  const current = { title, slug, tags, content, series, order: seriesOrder };
  const dirty = snapshot(current) !== saved;

  /* ───────────── draft: unsaved text is kept in this browser and offered back after a crash or a closed tab ───────────── */
  const storageKey = draftKey(initial?.id);
  const [draftOffer, setDraftOffer] = useState<NoteDraft | null>(null);
  // false until the stored draft has been looked at, and while an offer waits for an answer: nothing is written or removed then.
  const draftReady = useRef(false);
  const draftChecked = useRef<string | null>(null);

  // Browser storage does not exist on the server, so it is read after the first paint (in a timer: the answer comes from outside React).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (draftChecked.current === storageKey) return; // once per post: a refresh after saving must not offer our own draft back
      draftChecked.current = storageKey;
      const draft = readDraft(storageKey, Date.now());
      if (draft && isWorthKeeping(draft.fields, fieldsOf(initial))) {
        setDraftOffer(draft);
        return;
      }
      removeDraft(storageKey);
      draftReady.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey, initial]);

  useEffect(() => {
    if (!draftReady.current) return;
    const timer = window.setTimeout(() => {
      if (!draftReady.current) return;
      if (dirty) writeDraft(storageKey, { title, slug, tags, content, series, order: seriesOrder }, Date.now());
      else removeDraft(storageKey);
    }, DRAFT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [dirty, storageKey, title, slug, tags, content, series, seriesOrder]);

  function restoreDraft() {
    if (!draftOffer) return;
    const f = draftOffer.fields;
    setTitle(f.title);
    setSlug(f.slug);
    setSlugTouched(true);
    setTags(f.tags);
    setContent(f.content);
    setSeries(f.series);
    setSeriesOrder(f.order);
    draftReady.current = true;
    setDraftOffer(null);
    toast("Draft restored. Click Save to keep it.", "info");
  }

  function discardDraft() {
    removeDraft(storageKey);
    draftReady.current = true;
    setDraftOffer(null);
  }

  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);
  // "[[" autocomplete: where the typed title starts and what was typed, the highlighted row, and the position the reader dismissed.
  const [wiki, setWiki] = useState<WikiQuery | null>(null);
  const [wikiRow, setWikiRow] = useState(0);
  const wikiDismissed = useRef<number | null>(null);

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
      return;
    }
    const input: NoteInput = { id, title, slug: slug.trim() || slugify(title, 100), content_md: content, tags: parseTags(tags), series, series_order: order };
    startTransition(async () => {
      const res = await saveNote(input);
      if (!res.ok) {
        setError(res.error);
        if (/slug/i.test(res.error)) setSlugOpen(true);
        toast(res.error, "danger");
        return;
      }
      setSlug(res.slug);
      setAiUndo(null); // the text before the AI version is in the history now (it was kept when the AI version went in)
      setHeadingUndo(null); // a saved text is the starting point now; the history keeps the one before
      setSaved(snapshot({ ...current, slug: res.slug }));
      removeDraft(storageKey); // what the draft held is now in the database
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
      removeDraft(storageKey);
      router.replace("/admin");
      router.refresh();
    });
  }

  /* ───────────── restructure with AI ───────────── */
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

  /**
   * Puts the text with its headings fixed into the editor. It is NOT done through the browser's editing command (as the small toolbar
   * buttons are): the text has many lines, the browser then types it as dozens of separate edits, the controlled textarea is re-rendered in
   * between and its undo history is lost, so Ctrl+Z could not be trusted. There is a button for it instead (`headingUndo`), like "Undo AI".
   */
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
    // The old version replaces the title, text and tags in the editor; what was typed since the last save would be gone.
    if (dirty && !window.confirm("Replace your unsaved changes with this old version?")) return;
    setTitle(revision.title);
    setContent(revision.content_md);
    setTags(revision.tags.join(", "));
    setHistoryOpen(false);
    toast("Old version loaded into the editor. Click Save to apply it, or reload the page to discard.", "info");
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
      insertAtCursor(`\n![${altFromFileName(file.name)}](${res.url})\n`);
      if (res.after < res.before * 0.8) toast(`Image optimized: ${formatBytes(res.before)} → ${formatBytes(res.after)}.`, "info");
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
      applyEdit(ta, linked);
      return;
    }
    if (!content.trim() && !title.trim() && text && (hasFrontmatter(text) || /^\s*#\s+\S/.test(text))) {
      e.preventDefault();
      applyImport(text);
    }
  }

  /* ───────────── toolbar ───────────── */
  /**
   * Puts an edit into the textarea through the browser's own editing command, so Ctrl+Z still undoes it step by step. Only the part that
   * changed is replaced. If the browser refuses (or the textarea is hidden on a phone's Preview tab) the text is set directly instead.
   */
  function applyEdit(ta: HTMLTextAreaElement, r: Edit) {
    const old = ta.value;
    const max = Math.min(old.length, r.value.length);
    let p = 0;
    while (p < max && old[p] === r.value[p]) p++;
    let so = old.length;
    let sn = r.value.length;
    while (so > p && sn > p && old[so - 1] === r.value[sn - 1]) {
      so--;
      sn--;
    }
    // Never cut an emoji in half.
    if (p > 0 && /[\uD800-\uDBFF]/.test(old[p - 1])) p--;
    if (so < old.length && /[\uDC00-\uDFFF]/.test(old[so])) {
      so++;
      sn++;
    }
    let done = false;
    try {
      ta.focus();
      ta.setSelectionRange(p, so);
      const inserted = r.value.slice(p, sn);
      done = inserted ? document.execCommand("insertText", false, inserted) : document.execCommand("delete");
    } catch {
      done = false;
    }
    if (done && ta.value === r.value) {
      ta.setSelectionRange(r.start, r.end);
      return;
    }
    pendingSelection.current = [r.start, r.end];
    setContent(r.value);
  }

  function edit(fn: (value: string, start: number, end: number) => Edit) {
    const ta = taRef.current;
    if (!ta) return;
    setTab("write");
    applyEdit(ta, fn(ta.value, ta.selectionStart, ta.selectionEnd));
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
  const link = () => edit(linkEdit);

  function runTool(id: ToolId) {
    switch (id) {
      case "h2": return prefixLines("## ");
      case "h3": return prefixLines("### ");
      case "bold": return wrap("**", "**", "bold");
      case "italic": return wrap("*", "*", "italic");
      case "code": return wrap("`", "`", "code");
      case "block": return codeBlock();
      case "link": return link();
      case "wiki": return wrap("[[", "]]", "post title");
      case "list": return prefixLines("- ");
      case "task": return prefixLines("- [ ] ");
      case "quote": return prefixLines("> ");
      case "callout": return edit(calloutEdit);
      case "table": return edit(tableEdit);
      case "diagram": return edit(diagramEdit);
    }
  }

  /* ───────────── typing aids in the textarea ───────────── */
  const words = countWords(content);
  const wikiMatches = wiki ? filterNotes(noteIndex, wiki.query) : [];
  const wikiOpen = wiki !== null && wikiMatches.length > 0;

  /** Opens, updates or closes the "[[" list from where the caret is now. */
  function syncWiki(ta: HTMLTextAreaElement) {
    const q = ta.selectionStart === ta.selectionEnd ? wikiQuery(ta.value, ta.selectionStart) : null;
    if (q && wikiDismissed.current === q.from) return setWiki(null);
    if (!q) wikiDismissed.current = null;
    if (wiki?.from === q?.from && wiki?.query === q?.query) return;
    setWikiRow(0);
    setWiki(q);
  }

  function acceptNote(ta: HTMLTextAreaElement, note: { slug: string; title: string }) {
    if (!wiki) return;
    applyEdit(ta, acceptWiki(ta.value, ta.selectionStart, wiki.from, note));
    setWiki(null);
  }

  function onEditorKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // While an accent or a Vietnamese tone is being composed (Telex, VNI) the keys are not ours.
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    const ta = e.currentTarget;

    if (wikiOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setWikiRow((r) => (r + (e.key === "ArrowDown" ? 1 : wikiMatches.length - 1)) % wikiMatches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        acceptNote(ta, wikiMatches[Math.min(wikiRow, wikiMatches.length - 1)]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        wikiDismissed.current = wiki?.from ?? null;
        setWiki(null);
        return;
      }
    }

    const { value, selectionStart: s, selectionEnd: en } = ta;
    let r: Edit | null = null;
    if (e.key === "Enter" && !e.shiftKey) r = continueList(value, s, en);
    else if (e.key === "Tab") r = indentLines(value, s, en, e.shiftKey);
    else if (e.key === "Backspace") r = backspacePair(value, s, en);
    else r = typeChar(value, s, en, e.key);
    if (r) {
      e.preventDefault();
      applyEdit(ta, r);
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
      wrap("**", "**", "bold");
    } else if (k === "i" && e.target === taRef.current) {
      e.preventDefault();
      wrap("*", "*", "italic");
    } else if (k === "k" && e.target === taRef.current) {
      e.preventDefault();
      link();
    }
  }

  const titleMessage = titleError && !title.trim() ? titleError : null;
  const aiOffHint = aiHint ?? "AI is not available";
  const leftNote = aiLeft === null ? "" : ` (${aiLeft} AI ${aiLeft === 1 ? "use" : "uses"} left today)`;

  return (
    <div className="space-y-5" onKeyDown={onKeyDown}>
      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/admin" className={buttonClass({ variant: "ghost", size: "sm" })}>
          ← Posts
        </Link>
        <span className={cn("text-label", dirty ? "text-warning-fg" : "text-fg-muted")} role="status">
          {dirty ? "Unsaved changes" : id ? "Saved" : ""}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ""; }} />
          <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            <IconUpload className="size-4" /> Import .md file
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => setFixHeadingsOpen(true)} disabled={content.trim() === ""} title={content.trim() === "" ? "Write or paste some text first" : "Put the headings at consistent levels (no AI)"}>
            <IconMenu className="size-4" /> Fix heading levels
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setAiRun((n) => n + 1);
              setAiOpen(true);
            }}
            disabled={!aiEnabled || content.trim() === ""}
            title={!aiEnabled ? aiOffHint : content.trim() === "" ? "Write or paste some text first" : `Reorganise this text into a well-structured post${leftNote}`}
          >
            <IconSparkle className="size-4" /> Restructure with AI
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setSuggestRun((n) => n + 1);
              setSuggestOpen(true);
            }}
            disabled={!aiEnabled || content.trim() === ""}
            title={!aiEnabled ? aiOffHint : content.trim() === "" ? "Write or paste some text first" : `Suggest a title, tags and series${leftNote}`}
          >
            <IconSparkle className="size-4" /> Suggest details
          </Button>
          {id && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuizRun((n) => n + 1);
                setQuizOpen(true);
              }}
              disabled={!aiEnabled}
              title={aiEnabled ? "Test yourself on the saved version of this post" : aiOffHint}
            >
              <IconSparkle className="size-4" /> Quiz me
            </Button>
          )}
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
            <Button type="button" variant="secondary" size="sm" onClick={() => void openHistory()}>
              <IconClock className="size-4" /> History
            </Button>
          )}
          {id && (
            <a href={`/admin/export?id=${id}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
              <IconDownload className="size-4" /> Download .md
            </a>
          )}
          {id && (
            <Link href={`/admin/${id}/read`} target="_blank" rel="noopener noreferrer" title="Opens the saved version of this post" className={buttonClass({ variant: "secondary", size: "sm" })}>
              <IconEye className="size-4" /> Read
            </Link>
          )}
          {id && shareToken && (
            <Link href={`/p/${shareToken}`} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary", size: "sm" })}>
              <IconExternal className="size-4" /> Open shared page
            </Link>
          )}
          {id && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} className="text-danger-fg">
              <IconTrash className="size-4" /> Delete
            </Button>
          )}
          <Button type="button" size="sm" onClick={save} disabled={pending}>
            {pending ? "Saving…" : "Save (Ctrl+S)"}
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
          {error}
        </p>
      )}

      {draftOffer && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-warning bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
          <p className="min-w-0 flex-1">
            Unsaved text from {new Date(draftOffer.savedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} was found in this browser. Restoring only loads it into the editor; nothing is saved until you click Save.
          </p>
          <Button type="button" size="sm" variant="secondary" onClick={restoreDraft}>
            Restore draft
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={discardDraft}>
            Discard
          </Button>
        </div>
      )}

      {/* Details */}
      <div className="space-y-4">
        <p className="text-label text-fg-muted">
          <span aria-hidden className="text-danger-fg">
            *
          </span>{" "}
          Required
        </p>
        <div className="space-y-1.5">
          <label htmlFor="note-title" className="block text-meta font-medium text-fg">
            Title <RequiredMark />
          </label>
          <input
            id="note-title"
            ref={titleRef}
            value={title}
            onChange={(e) => onTitle(e.target.value)}
            placeholder="Post title"
            required
            aria-invalid={titleMessage ? true : undefined}
            aria-describedby={titleMessage ? "note-title-error" : undefined}
            maxLength={200}
            className="w-full border-b-2 border-transparent bg-transparent pb-1 text-2xl font-semibold tracking-tight text-fg placeholder:text-fg-subtle focus-visible:outline-none aria-[invalid=true]:border-danger sm:text-3xl"
          />
          {titleMessage && (
            <p id="note-title-error" role="alert" className="text-meta text-danger-fg">
              {titleMessage}
            </p>
          )}
        </div>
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

      {/* Editor + preview */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Markdown formatting">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.title}
              aria-label={t.title}
              onMouseDown={(e) => e.preventDefault()} // keep the selection in the textarea
              onClick={() => runTool(t.id)}
              className={cn("h-8 min-w-8 rounded-md px-2 text-label font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg pointer-coarse:h-10 pointer-coarse:min-w-10", t.className)}
            >
              {t.label}
            </button>
          ))}
          <input ref={imageRef} type="file" accept={IMAGE_TYPES.join(",")} multiple hidden onChange={(e) => { void uploadImages(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          <button
            type="button"
            title="Insert image (or paste or drag it into the editor)"
            aria-label="Insert image"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => imageRef.current?.click()}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-label font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <IconImage className="size-4" /> Image
          </button>
          {uploading > 0 && (
            <span role="status" className="px-2 text-label text-fg-muted">
              Uploading {uploading} image…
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
                {k === "write" ? "Write" : "Preview"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className={cn(tab === "write" ? "block" : "hidden", "relative lg:block")}>
            <textarea
              ref={taRef}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                syncWiki(e.target);
              }}
              onKeyDown={onEditorKey}
              onKeyUp={(e) => !["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(e.key) && syncWiki(e.currentTarget)}
              onClick={(e) => syncWiki(e.currentTarget)}
              onBlur={() => setWiki(null)}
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
              className={cn(inputClass, "h-[70dvh] min-h-80 resize-none py-3 font-mono text-meta leading-6")}
            />
            {wikiOpen && (
              <ul role="listbox" aria-label="Link to a post" className="absolute bottom-10 left-3 z-20 w-72 max-w-[calc(100%-1.5rem)] overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-lg">
                {wikiMatches.map((n, i) => (
                  <li key={n.slug} role="option" aria-selected={i === wikiRow}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()} // keep the caret in the textarea
                      onClick={() => taRef.current && acceptNote(taRef.current, n)}
                      className={cn("block w-full truncate rounded-lg px-2.5 py-2 text-left text-meta", i === wikiRow ? "bg-surface-2 font-medium text-fg" : "text-fg-muted hover:bg-surface-2")}
                    >
                      {n.title}
                    </button>
                  </li>
                ))}
                <li aria-hidden className="px-2.5 pb-1 pt-1.5 text-label text-fg-subtle">
                  ↑ ↓ choose · Enter insert · Esc close
                </li>
              </ul>
            )}
            <p className="mt-1.5 text-label text-fg-muted" aria-live="off">
              {words.toLocaleString("en-US")} {words === 1 ? "word" : "words"} · {readingMinutes(content)} min read
            </p>
          </div>
          <div className={cn(tab === "preview" ? "block" : "hidden", "lg:block")}>
            <div className="h-[70dvh] min-h-80 overflow-y-auto rounded-lg border border-border bg-surface p-5" aria-label="Preview">
              {content.trim() ? <MarkdownPreview>{resolveWikilinks(content, noteIndex, { keepUnresolved: true, href: (n) => (n.id ? `/admin/${n.id}` : "") })}</MarkdownPreview> : <p className="text-fg-subtle">The preview will appear here.</p>}
            </div>
          </div>
        </div>
        <p className="text-label text-fg-muted">
          {content.length.toLocaleString("en-US")} characters · about {readingMinutes(content)} min read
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

      {aiEnabled && id && (
        <Dialog open={quizOpen} onClose={quizGuard.requestClose} guard={quizWorking} label="Quiz me" variant="wide">
          <div className="space-y-4 p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-card font-semibold">Quiz me: {title || "this post"}</h2>
              <Button variant="ghost" size="sm" onClick={quizGuard.requestClose}>
                Close
              </Button>
            </div>
            <CloseWarning guard={quizGuard}>Your answers have not been checked yet. If you close now, they are lost and the quiz starts again next time.</CloseWarning>
            {dirty && (
              <p role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
                You have changes that are not saved. The quiz uses the saved version of this post; save first if the questions should follow your edits.
              </p>
            )}
            {quizOpen && <QuizPanel key={`q${quizRun}`} noteId={id} onWorkChange={setQuizWorking} />}
          </div>
        </Dialog>
      )}

      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} label="Version history" variant="wide">
        <div className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-card font-semibold">Version history</h2>
              <p className="text-label text-fg-muted">Older versions are kept when you change the content (at most one every 5 minutes, the latest 50).</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setHistoryOpen(false)}>
              Close
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
            <ul className="max-h-[55dvh] space-y-1 overflow-y-auto" aria-label="Versions">
              {revisions === null && <li className="text-meta text-fg-muted">Loading…</li>}
              {revisions?.length === 0 && <li className="text-meta text-fg-muted">No older versions yet. They appear after the first edit to the content.</li>}
              {revisions?.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => void pickRevision(r.id)}
                    aria-current={revision?.id === r.id}
                    className={cn("w-full rounded-lg px-3 py-2 text-left text-meta transition-colors hover:bg-surface-2", revision?.id === r.id && "bg-surface-2")}
                  >
                    <span className="block font-medium text-fg">{new Date(r.created_at).toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" })}</span>
                    <span className="block truncate text-label text-fg-muted">
                      {r.title} · {r.content_length.toLocaleString("en-US")} characters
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
                      Restore this version
                    </Button>
                  </div>
                  <div className="max-h-[48dvh] overflow-y-auto">
                    <MarkdownPreview>{revision.content_md}</MarkdownPreview>
                  </div>
                </div>
              ) : (
                <p className="text-meta text-fg-muted">{historyBusy ? "Loading…" : "Select a version to view."}</p>
              )}
            </div>
          </div>
        </div>
      </Dialog>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} label="Delete post">
        <div className="space-y-4 p-6">
          <h2 className="text-card font-semibold">Delete this post?</h2>
          <p className="text-meta text-fg-muted">“{title || "Untitled post"}” will be permanently deleted and cannot be recovered.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} disabled={pending}>
              {pending ? "Deleting…" : "Delete post"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
