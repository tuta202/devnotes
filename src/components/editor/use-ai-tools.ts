"use client";

import { useState } from "react";
import { snapshotNote } from "@/app/admin/actions";
import type { SuggestPick } from "@/components/suggest-dialog";
import { useToast } from "@/components/ui/toast";
import type { RestructureResult } from "@/lib/restructure";
import type { Suggestion } from "@/lib/suggest";
import { parseTags } from "@/lib/text";
import type { NoteFields } from "./use-note-fields";

type Undo = { title: string; slug: string; slugTouched: boolean; tags: string; content: string; series: string };

/**
 * The AI dialogs (restructure, suggest details, quiz) and "Fix heading levels": which one is open, what they put into the fields,
 * and how to take it back.
 */
export function useAiTools({ id, fields, showWrite }: { id: string | undefined; fields: NoteFields; showWrite: () => void }) {
  const { toast } = useToast();
  const { title, slug, slugTouched, tags, content, series, dirty } = fields;

  const [aiOpen, setAiOpen] = useState(false);
  // Each time the dialog is opened it starts fresh (a new key), so an old answer never sits next to text that has changed since.
  const [aiRun, setAiRun] = useState(0);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestRun, setSuggestRun] = useState(0);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizRun, setQuizRun] = useState(0);
  const [fixHeadingsOpen, setFixHeadingsOpen] = useState(false);
  // The text before and after "Fix heading levels". The undo button is offered only while the text is still the fixed one: after more typing it would throw that away.
  const [headingUndo, setHeadingUndo] = useState<{ before: string; after: string } | null>(null);
  // What the fields held just before the AI version went in: "Undo AI" puts it back, until the next save.
  const [aiUndo, setAiUndo] = useState<Undo | null>(null);

  function openRestructure() {
    setAiRun((n) => n + 1);
    setAiOpen(true);
  }
  function openSuggest() {
    setSuggestRun((n) => n + 1);
    setSuggestOpen(true);
  }
  function openQuiz() {
    setQuizRun((n) => n + 1);
    setQuizOpen(true);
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
    fields.setContent(r.content_md);
    setAiOpen(false);
    // A post that still lacks its title or tags is next in line for "Suggest details": open it, ready to click.
    // (Nothing is sent until the person clicks "Suggest" there.)
    const missing = title.trim() === "" || parseTags(tags).length === 0;
    if (missing) {
      openSuggest();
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
    fields.setContent(text);
    setFixHeadingsOpen(false);
    showWrite();
    toast("Heading levels fixed. Read the outline, then Save. “Undo heading fix” puts the old levels back.", "success");
  }

  function undoHeadingFix() {
    if (!headingUndo) return;
    fields.setContent(headingUndo.before);
    setHeadingUndo(null);
  }

  /** Fill in the fields the person ticked in "Suggest details". The text of the post is not touched. */
  function applySuggestion(s: Suggestion, pick: SuggestPick) {
    setAiUndo((u) => u ?? { title, slug, slugTouched, tags, content, series });
    if (pick.title && s.title) fields.onTitle(s.title);
    if (pick.tags && s.tags.length > 0) fields.setTags(s.tags.join(", "));
    if (pick.series && s.series) fields.setSeries(s.series);
    setSuggestOpen(false);
    toast("Details filled in. Check them, then Save. “Undo AI” puts the old ones back.", "success");
  }

  function undoAi() {
    if (!aiUndo) return;
    fields.setTitle(aiUndo.title);
    fields.setSlug(aiUndo.slug);
    fields.setSlugTouched(aiUndo.slugTouched);
    fields.setTags(aiUndo.tags);
    fields.setSeries(aiUndo.series);
    fields.setContent(aiUndo.content);
    setAiUndo(null);
  }

  /** After a save: the text before the AI version is in the history now (it was kept when the AI version went in), and a saved text is the starting point. */
  function forgetUndo() {
    setAiUndo(null);
    setHeadingUndo(null);
  }

  return {
    restructure: { open: aiOpen, run: aiRun, show: openRestructure, close: () => setAiOpen(false), apply: applyAi },
    suggest: { open: suggestOpen, run: suggestRun, show: openSuggest, close: () => setSuggestOpen(false), apply: applySuggestion },
    quiz: { open: quizOpen, run: quizRun, show: openQuiz, close: () => setQuizOpen(false) },
    headings: { open: fixHeadingsOpen, show: () => setFixHeadingsOpen(true), close: () => setFixHeadingsOpen(false), apply: applyHeadingFix },
    undoAi: aiUndo ? undoAi : null,
    undoHeadingFix: headingUndo && content === headingUndo.after ? undoHeadingFix : null,
    forgetUndo,
  };
}

export type AiTools = ReturnType<typeof useAiTools>;
