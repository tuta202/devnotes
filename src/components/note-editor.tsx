"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteNote, saveNote } from "@/app/admin/actions";
import { MarkdownPreview } from "@/components/markdown-preview";
import { Button } from "@/components/ui/button";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { inputClass } from "@/components/ui/input";
import { FixHeadingsDialog } from "@/components/fix-headings-dialog";
import { RestructureDialog } from "@/components/restructure-dialog";
import { SuggestDialog } from "@/components/suggest-dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { countWords } from "@/lib/editor-keys";
import type { Revision } from "@/lib/notes";
import { resolveWikilinks } from "@/lib/wikilinks";
import { type NoteInput } from "@/lib/note-schema";
import { parseTags, readingMinutes, slugify } from "@/lib/text";
import { EditorBar } from "./editor/editor-bar";
import { DeleteNoteDialog, QuizDialog } from "./editor/editor-dialogs";
import { FormatToolbar, WikiSuggestions } from "./editor/format-toolbar";
import { HistoryDialog } from "./editor/history-dialog";
import { NoteDetails } from "./editor/note-details";
import { TitleField } from "./editor/title-field";
import { useAiTools } from "./editor/use-ai-tools";
import { useMarkdownEditing } from "./editor/use-markdown-editing";
import { useNoteFields, type EditorInitial } from "./editor/use-note-fields";
import { useNoteFiles } from "./editor/use-note-files";

export type { EditorInitial };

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
  const fields = useNoteFields(initial);
  const { title, slug, content, series, seriesOrder, tags, current, dirty, draft, setContent } = fields;
  // The name is tucked away; it opens by itself when a save was refused because of it.
  const [slugOpen, setSlugOpen] = useState(false);
  // Tags, series and sharing are folded under the title so that the text comes first.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(initial?.share_token ?? null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState<string | null>(null);
  // Shown under the title after a Save was tried without one; it goes away as soon as there is a title.
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const md = useMarkdownEditing({ taRef, content, setContent, showWrite: () => setTab("write"), noteIndex });
  const files = useNoteFiles({ fields, md });
  const ai = useAiTools({ id, fields, showWrite: () => setTab("write") });

  // Unsaved text, or an image still uploading (its link would be put in a page that is gone).
  useLeaveWarning(dirty || files.uploading > 0, "You have changes that are not saved. Leave this page and lose them?");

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
      fields.setSlug(res.slug);
      ai.forgetUndo();
      fields.markSaved({ ...current, slug: res.slug });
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
      fields.markSaved(current); // no "unsaved changes" warning on the way out
      draft.clear();
      router.replace("/admin");
      router.refresh();
    });
  }

  function restoreRevision(revision: Revision) {
    // The old version replaces the title, text and tags in the editor; what was typed since the last save would be gone.
    if (dirty && !window.confirm("Replace your unsaved changes with this old version?")) return;
    fields.setTitle(revision.title);
    setContent(revision.content_md);
    fields.setTags(revision.tags.join(", "));
    setHistoryOpen(false);
    toast("Old version loaded into the editor. Click Save to apply it, or reload the page to discard.", "info");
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

  return (
    <div className="space-y-4" onKeyDown={onKeyDown}>
      <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden onChange={(e) => { void files.importFile(e.target.files?.[0]); e.target.value = ""; }} />
      <EditorBar
        id={id}
        dirty={dirty}
        pending={pending}
        shareToken={shareToken}
        empty={content.trim() === ""}
        ai={ai}
        aiEnabled={aiEnabled}
        aiHint={aiHint}
        aiLeft={aiLeft}
        aiLimit={aiLimit}
        onSave={save}
        onImport={() => fileRef.current?.click()}
        onHistory={() => setHistoryOpen(true)}
        onDelete={() => setConfirmDelete(true)}
      />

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
          <Button type="button" size="sm" variant="secondary" onClick={fields.restoreDraft}>
            Restore draft
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={draft.discard}>
            Discard
          </Button>
        </div>
      )}

      <div className="space-y-2">
        <TitleField value={title} error={titleError && !title.trim() ? titleError : null} inputRef={titleRef} onChange={fields.onTitle} />

        <NoteDetails
          id={id}
          fields={fields}
          seriesTitles={seriesTitles}
          shareToken={shareToken}
          onShareToken={setShareToken}
          reviewDueOn={reviewDueOn}
          open={detailsOpen}
          onOpen={setDetailsOpen}
          slugOpen={slugOpen}
          onSlugOpen={setSlugOpen}
        />
      </div>

      <div className="space-y-2">
        <FormatToolbar onTool={md.runTool} onImages={(images) => void files.uploadImages(images)} uploading={files.uploading} tab={tab} onTab={setTab} />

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
              onPaste={files.onPaste}
              onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
              onDrop={files.onDrop}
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

      <FixHeadingsDialog open={ai.headings.open} onClose={ai.headings.close} content={content} onApply={ai.headings.apply} />

      {aiEnabled && (
        <RestructureDialog
          key={ai.restructure.run}
          open={ai.restructure.open}
          onClose={ai.restructure.close}
          content={content}
          onApply={ai.restructure.apply}
        />
      )}

      {aiEnabled && (
        <SuggestDialog
          key={`s${ai.suggest.run}`}
          open={ai.suggest.open}
          onClose={ai.suggest.close}
          content={content}
          title={title}
          tags={parseTags(tags)}
          series={series}
          onApply={ai.suggest.apply}
        />
      )}

      {aiEnabled && id && <QuizDialog noteId={id} title={title} dirty={dirty} open={ai.quiz.open} run={ai.quiz.run} onClose={ai.quiz.close} aiLeft={aiLeft} aiLimit={aiLimit} />}

      {id && <HistoryDialog noteId={id} open={historyOpen} onClose={() => setHistoryOpen(false)} onRestore={restoreRevision} />}

      <DeleteNoteDialog open={confirmDelete} title={title} pending={pending} onClose={() => setConfirmDelete(false)} onDelete={remove} />
    </div>
  );
}
