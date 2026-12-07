"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MarkdownPreview } from "@/components/markdown-preview";
import { OutlineCompare } from "@/components/outline-compare";
import { Button } from "@/components/ui/button";
import { CloseWarning, useCloseGuard } from "@/components/ui/close-guard";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { MAX_INPUT_CHARS, MAX_INSTRUCTION_CHARS, SINGLE_CALL_MAX_CHARS, shrunkTo, splitForRestructure, type Added, type Missing, type NoteKind, type RestructureResult, type Usage } from "@/lib/restructure";

export const IconSparkle = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </svg>
);

type Answer = { result: RestructureResult; missing: Missing[]; added?: Added[]; words: { before: number; after: number }; usage: Usage; parts?: number };

const PRESETS = [
  { label: "Short and to the point", text: "Keep it short and to the point." },
  { label: "Step-by-step guide", text: "Write it as a step-by-step guide." },
  { label: "Cheat sheet", text: "Write it as a compact cheat sheet: lists and tables, little prose." },
  { label: "Keep my wording", text: "Change my wording as little as possible; mostly reorder and add structure." },
];

/** How many warnings are listed before "Show all N" (the whole list is one click away: a long list is a result worth reading, not hiding). */
const FOLD_AFTER = 12;

/** A list of "kind: text" warnings that shows the first few and opens to the whole list; a long list scrolls inside its own box. */
function FoldedList({ items }: { items: { kind: string; text: string }[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, FOLD_AFTER);
  return (
    <>
      <ul className={cn("list-disc space-y-0.5 pl-5", all && items.length > 30 && "max-h-[40dvh] overflow-auto")}>
        {shown.map((m, i) => (
          <li key={i} className="break-words">
            {m.kind}: <code className="rounded bg-surface px-1 py-0.5 text-label">{m.text.length > 140 ? `${m.text.slice(0, 140)}…` : m.text}</code>
          </li>
        ))}
      </ul>
      {items.length > FOLD_AFTER && (
        <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="font-medium underline underline-offset-2">
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

const KIND_LABEL: Record<NoteKind, string> = { unclear: "Unclear", contradiction: "Contradiction", missing: "Missing", merged: "Merged" };

/**
 * "Restructure with AI": sends the note to the AI model on the click, shows the reorganised post next to the original,
 * says what to double-check, and only changes the editor when the person chooses "Use this version".
 */
export function RestructureDialog({
  open, onClose, content, onApply,
}: {
  open: boolean;
  onClose: () => void;
  content: string;
  onApply: (result: RestructureResult) => Promise<void> | void;
}) {
  const [instruction, setInstruction] = useState("");
  const [phase, setPhase] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const abort = useRef<AbortController | null>(null);
  // Asks before closing while the AI works, and while its finished version has not been used or discarded on purpose.
  const guard = useCloseGuard(phase === "loading" || (phase === "done" && answer !== null), onClose);

  // Closing the dialog drops the request in flight (and with it the cost of waiting for an answer nobody will read).
  useEffect(() => {
    if (!open) {
      abort.current?.abort();
      abort.current = null;
    }
  }, [open]);

  const tooLong = content.length > MAX_INPUT_CHARS;
  // A note over the size of one call is restructured in parts, side by side: say so before the click (the same cut the server makes).
  const partCount = useMemo(() => (content.length > SINGLE_CALL_MAX_CHARS && !tooLong ? splitForRestructure(content).length : 1), [content, tooLong]);

  async function run() {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase("loading");
    setError(null);
    try {
      const res = await fetch("/admin/ai/restructure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_md: content, instruction: instruction.trim() || undefined }),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => null)) as ({ ok: true } & Answer) | { ok: false; error?: string } | null;
      if (!json || !json.ok) {
        setError((json && !json.ok && json.error) || "Something went wrong. Please try again.");
        setPhase("error");
        return;
      }
      setAnswer(json);
      setPhase("done");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError("Could not reach the server. Please try again.");
      setPhase("error");
    }
  }

  async function accept() {
    if (!answer || applying) return;
    setApplying(true);
    try {
      await onApply(answer.result);
    } finally {
      setApplying(false);
    }
  }

  const r = answer?.result;
  return (
    <Dialog open={open} onClose={guard.requestClose} guard={guard.working} label="Restructure with AI" variant="wide">
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-card font-semibold">
              <IconSparkle className="size-5" /> Restructure with AI
            </h2>
            <p className="mt-1 text-meta text-fg-muted">
              The AI reorganises your text into a post: same facts, clearer structure. It does not touch the title, summary or tags (use “Suggest details” for those). Nothing changes in the editor until you choose “Use this version”. Your note is sent to OpenAI only when you click “Restructure”.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={guard.requestClose}>
            Close
          </Button>
        </div>
        <CloseWarning guard={guard}>
          {phase === "loading"
            ? "The AI is still restructuring your text. If you close now, the result is thrown away and you will have to start again."
            : "You have not used the restructured version yet. If you close now, it is thrown away and you will have to start again."}
        </CloseWarning>

        <div className="space-y-2">
          <label className="block space-y-1.5">
            <span className="block text-meta font-medium text-fg">Instructions (optional)</span>
            <Textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={2} maxLength={MAX_INSTRUCTION_CHARS} className="min-h-0 text-meta" placeholder="For example: write it as a tutorial for beginners" />
          </label>
          <div className="flex flex-wrap gap-1.5" aria-label="Ready-made instructions">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => setInstruction(p.text)} className="rounded-full bg-surface-2 px-3 py-1 text-label font-medium text-fg-muted transition-colors hover:text-fg">
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {tooLong && (
          <p role="alert" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
            This note is {content.length.toLocaleString("en-US")} characters; the limit is {MAX_INPUT_CHARS.toLocaleString("en-US")}. Split it into parts and restructure each one.
          </p>
        )}

        {partCount > 1 && !tooLong && (
          <p role="status" className="rounded-lg bg-surface-2 px-3 py-2 text-meta text-fg-muted">
            This is a long note ({content.length.toLocaleString("en-US")} characters). It is cut at its headings into {partCount} parts that are restructured at the same time and joined in order. It still counts as one AI use. Sections are not moved from one part to another, and each part gets its own heading levels.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => void run()} disabled={phase === "loading" || tooLong || content.trim() === ""}>
            <IconSparkle className="size-4" /> {phase === "loading" ? "Working…" : phase === "done" || phase === "error" ? "Restructure again" : "Restructure"}
          </Button>
          {phase === "loading" && (
            <>
              <Button type="button" variant="ghost" onClick={() => { abort.current?.abort(); setPhase("idle"); }}>
                Cancel
              </Button>
              <span role="status" className="text-meta text-fg-muted">
                {partCount > 1 ? `Working on ${partCount} parts at once. This can take a couple of minutes.` : "This can take up to a minute for a long note."}
              </span>
            </>
          )}
        </div>

        {phase === "error" && error && (
          <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
            {error}
          </p>
        )}

        {phase === "done" && r && answer && (
          <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <section aria-label="Original" className="min-w-0 space-y-1.5">
                <h3 className="text-meta font-semibold text-fg-muted">Original ({answer.words.before.toLocaleString("en-US")} words)</h3>
                <pre className="max-h-[46dvh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-surface-2 p-3 font-sans text-meta text-fg">{content}</pre>
              </section>
              <section aria-label="Restructured" className="min-w-0 space-y-1.5">
                <h3 className="text-meta font-semibold text-fg-muted">Restructured ({answer.words.after.toLocaleString("en-US")} words)</h3>
                <div className="max-h-[46dvh] overflow-auto rounded-lg border border-border p-3">
                  <MarkdownPreview>{r.content_md}</MarkdownPreview>
                </div>
              </section>
            </div>

            <OutlineCompare before={content} after={r.content_md} />

            {shrunkTo(answer.words.before, answer.words.after) !== null && (
              <p role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
                The result is {Math.round((shrunkTo(answer.words.before, answer.words.after) ?? 0) * 100)}% as long as your original ({answer.words.after.toLocaleString("en-US")} of {answer.words.before.toLocaleString("en-US")} words). That is expected if you asked for a short version; otherwise some ideas may have been dropped, so read the original beside it before you use this one.
              </p>
            )}

            {answer.missing.length > 0 && (
              <div role="status" className="space-y-1.5 rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
                <p className="font-medium">Check these: they are in your original but not in the result exactly as written (code, links, images, [[wiki links]] and figures).</p>
                <FoldedList items={answer.missing} />
              </div>
            )}

            {answer.added && answer.added.length > 0 && (
              <div role="status" className="space-y-1.5 rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
                <p className="font-medium">May be new: these are in the result but not in your original (code, links, figures, names). Check that the AI did not add them. A fact added in plain words is not caught, so read the result too.</p>
                <FoldedList items={answer.added} />
              </div>
            )}

            {r.notes.length > 0 && (
              <div className="space-y-1.5 rounded-lg bg-surface-2 px-3 py-2 text-meta">
                <p className="font-medium text-fg">Notes for you</p>
                <ul className="space-y-1">
                  {r.notes.map((n, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-0.5 h-fit shrink-0 rounded-md bg-surface px-1.5 py-0.5 text-label font-medium text-fg-muted">{KIND_LABEL[n.kind]}</span>
                      <span className="text-fg-muted">{n.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => void accept()} disabled={applying}>
                {applying ? "Applying…" : "Use this version"}
              </Button>
              <Button type="button" variant="secondary" onClick={onClose}>
                Keep my original
              </Button>
              <span className="ml-auto text-label text-fg-muted">
                {answer.parts && answer.parts > 1 ? `${answer.parts} parts · ` : ""}{answer.usage.total.toLocaleString("en-US")} tokens used ({answer.usage.prompt.toLocaleString("en-US")} in, {answer.usage.completion.toLocaleString("en-US")} out)
              </span>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
