"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { QuizKind } from "@/lib/quiz";
import type { QuizOverview } from "@/lib/quiz-store";
import { POLL_MS, describeWrite, leftOutOf, post, writingNow, type LeftOutItem, type WriteNote, type WriteReport } from "./quiz-api";
import type { Phase } from "./quiz-phase";

type Args = {
  noteId: string;
  /** What the page already knows; without it the server is asked when the panel opens. */
  initial: QuizOverview | undefined;
  phase: Phase;
  setPhase: Dispatch<SetStateAction<Phase>>;
  setError: Dispatch<SetStateAction<string | null>>;
  /** Aborts the request before this one and returns the controller of the next. */
  controller: () => AbortController;
};

/** The questions saved for a post: loading them, which are ticked, and writing them with the AI (followed until it ends). */
export function useQuestionBank({ noteId, initial, phase, setPhase, setError, controller }: Args) {
  const [overview, setOverview] = useState<QuizOverview | null>(initial ?? null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [wrote, setWrote] = useState<{ count: number; tokens: number | null; notes: WriteNote[]; leftOut: LeftOutItem[] } | null>(null);
  /** The "which kinds" chooser is open (when questions are already saved; with none saved it is always shown). */
  const [picker, setPicker] = useState(false);
  /** The server said another run is already writing them (started in another window): wait for it. */
  const [elsewhere, setElsewhere] = useState(false);

  /** The saved questions and how they went, from the database (no AI). */
  async function loadOverview(): Promise<boolean> {
    const c = controller();
    const r = await post<{ overview: QuizOverview }>("/admin/ai/quiz/bank", { note_id: noteId }, c.signal);
    if (!r.ok) {
      if (r.error) setError(r.error);
      return false;
    }
    setOverview(r.data.overview);
    // A question that is no longer saved cannot stay ticked.
    setSelected((cur) => new Set([...cur].filter((id) => r.data.overview.questions.some((q) => q.id === id))));
    return true;
  }

  // Opened without what the page knows (the editor's dialog): ask the server once.
  useEffect(() => {
    if (initial) return;
    const c = new AbortController();
    void post<{ overview: QuizOverview }>("/admin/ai/quiz/bank", { note_id: noteId }, c.signal).then((r) => {
      if (c.signal.aborted) return; // closed, or the effect ran again
      if (r.ok) {
        setOverview(r.data.overview);
        setPhase(r.data.overview.generating || writingNow.has(noteId) ? "writing" : "home");
      } else {
        if (r.error) setError(r.error);
        setPhase("loadfailed");
      }
    });
    return () => c.abort();
  }, [initial, noteId, setPhase, setError]);

  // While the questions are being written: follow the run started from this tab (it may have been started before this panel was opened) …
  const since = overview?.createdAt ?? null;
  const remote = phase === "writing" && (elsewhere || !writingNow.has(noteId)); // started somewhere this panel cannot reach: it can only wait for it
  useEffect(() => {
    if (phase !== "writing") return;
    const run = writingNow.get(noteId);
    if (!run) return;
    let live = true;
    void run.done.then((r) => {
      if (!live) return;
      if (r.ok) {
        setOverview(r.data.overview);
        setSelected(new Set());
        setWrote({ count: r.data.wrote, tokens: r.data.usage.total, notes: describeWrite(r.data), leftOut: leftOutOf(r.data) });
        setPhase("home");
      } else if (r.code === "busy") {
        setElsewhere(true); // another window is writing them: wait for that one
      } else {
        if (r.error) setError(r.error);
        setPhase("home");
      }
    });
    return () => {
      live = false;
    };
  }, [phase, noteId, setPhase, setError]);

  // … or, when it was started elsewhere (another window, a page that was reloaded), ask the server now and then until it is done.
  useEffect(() => {
    if (!remote) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poller = new AbortController();
    const check = async () => {
      const r = await post<{ overview: QuizOverview }>("/admin/ai/quiz/bank", { note_id: noteId }, poller.signal);
      if (!live) return;
      if (!r.ok) {
        if (r.error) setError(r.error);
        setElsewhere(false);
        setPhase("home");
        return;
      }
      const o = r.data.overview;
      if (o.generating) {
        timer = setTimeout(() => void check(), POLL_MS);
        return;
      }
      setOverview(o);
      setSelected(new Set());
      setElsewhere(false);
      if (o.createdAt !== since) setWrote({ count: o.size, tokens: null, notes: [], leftOut: [] }); // the report of a run started elsewhere is not known here
      else setError("The questions were not written this time. You can try again.");
      setPhase("home");
    };
    timer = setTimeout(() => void check(), 1500);
    return () => {
      live = false;
      clearTimeout(timer);
      poller.abort();
    };
  }, [remote, noteId, since, setPhase, setError]);

  /** Write the questions of the chosen kinds with the AI. When some of those kinds are saved already, `replace` is what the confirmation sends. */
  function writeQuestions(kinds: QuizKind[], replace: boolean) {
    setPicker(false);
    setError(null);
    setWrote(null);
    setElsewhere(false);
    const c = new AbortController();
    const done = post<WriteReport>("/admin/ai/quiz/generate", { note_id: noteId, kinds, replace }, c.signal);
    const run = { abort: c, done };
    writingNow.set(noteId, run);
    void done.finally(() => {
      if (writingNow.get(noteId) === run) writingNow.delete(noteId);
    });
    setPhase("writing"); // the effect above follows the run until it ends
  }

  function cancelWriting() {
    const run = writingNow.get(noteId);
    run?.abort.abort(); // the server stops the call and saves nothing
    writingNow.delete(noteId);
    setPhase("home");
  }

  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return { overview, loadOverview, selected, setSelected, toggle, wrote, forgetWrote: () => setWrote(null), picker, setPicker, remote, writeQuestions, cancelWriting };
}

export type QuestionBank = ReturnType<typeof useQuestionBank>;
