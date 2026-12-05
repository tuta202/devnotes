"use client";

import { useEffect, useRef, useState } from "react";
import { MarkdownPreview } from "@/components/markdown-preview";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { MAX_INPUT_CHARS, MAX_INSTRUCTION_CHARS, type Missing, type NoteKind, type RestructureResult, type Usage } from "@/lib/restructure";

export const IconSparkle = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </svg>
);

type Answer = { result: RestructureResult; missing: Missing[]; words: { before: number; after: number }; usage: Usage };
export type ApplyChoice = { title: boolean; excerpt: boolean; tags: boolean };

const PRESETS = [
  { label: "Short and to the point", text: "Keep it short and to the point." },
  { label: "Step-by-step guide", text: "Write it as a step-by-step guide." },
  { label: "Cheat sheet", text: "Write it as a compact cheat sheet: lists and tables, little prose." },
  { label: "Keep my wording", text: "Change my wording as little as possible; mostly reorder and add structure." },
];

const KIND_LABEL: Record<NoteKind, string> = { unclear: "Unclear", contradiction: "Contradiction", missing: "Missing", merged: "Merged" };

/**
 * "Restructure with AI": sends the note to the AI model on the click, shows the reorganised post next to the original,
 * says what to double-check, and only changes the editor when the person chooses "Use this version".
 */
export function RestructureDialog({
  open, onClose, title, content, excerptSet, tagsSet, onApply,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  content: string;
  /** The note already has a summary / tags: those suggestions start unticked so they do not overwrite the person's own. */
  excerptSet: boolean;
  tagsSet: boolean;
  onApply: (result: RestructureResult, use: ApplyChoice) => Promise<void> | void;
}) {
  const [instruction, setInstruction] = useState("");
  const [phase, setPhase] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [use, setUse] = useState<ApplyChoice>({ title: false, excerpt: false, tags: false });
  const [applying, setApplying] = useState(false);
  const abort = useRef<AbortController | null>(null);

  // Closing the dialog drops the request in flight (and with it the cost of waiting for an answer nobody will read).
  useEffect(() => {
    if (!open) {
      abort.current?.abort();
      abort.current = null;
    }
  }, [open]);

  const tooLong = content.length > MAX_INPUT_CHARS;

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
        body: JSON.stringify({ content_md: content, title, instruction: instruction.trim() || undefined }),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => null)) as ({ ok: true } & Answer) | { ok: false; error?: string } | null;
      if (!json || !json.ok) {
        setError((json && !json.ok && json.error) || "Something went wrong. Please try again.");
        setPhase("error");
        return;
      }
      setAnswer(json);
      setUse({ title: title.trim() === "", excerpt: !excerptSet, tags: !tagsSet });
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
      await onApply(answer.result, use);
    } finally {
      setApplying(false);
    }
  }

  const r = answer?.result;
  return (
    <Dialog open={open} onClose={onClose} label="Restructure with AI" variant="wide">
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-card font-semibold">
              <IconSparkle className="size-5" /> Restructure with AI
            </h2>
            <p className="mt-1 text-meta text-fg-muted">
              The AI reorganises your text into a post: same facts, clearer structure. Nothing changes in the editor until you choose “Use this version”. Your note is sent to OpenAI only when you click “Restructure”.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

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
                This can take up to a minute for a long note.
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

            {answer.missing.length > 0 && (
              <div role="status" className="space-y-1.5 rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
                <p className="font-medium">Check these: they are in your original but not in the result exactly as written.</p>
                <ul className="list-disc space-y-0.5 pl-5">
                  {answer.missing.slice(0, 12).map((m, i) => (
                    <li key={i} className="break-words">
                      {m.kind}: <code className="rounded bg-surface px-1 py-0.5 text-label">{m.text.length > 140 ? `${m.text.slice(0, 140)}…` : m.text}</code>
                    </li>
                  ))}
                </ul>
                {answer.missing.length > 12 && <p>…and {answer.missing.length - 12} more.</p>}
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

            <fieldset className="space-y-2 rounded-lg border border-border p-3">
              <legend className="px-1 text-meta font-medium text-fg">Also fill in</legend>
              {([
                ["title", "Title", r.title],
                ["excerpt", "Summary", r.excerpt],
                ["tags", "Tags", r.tags.join(", ")],
              ] as const).map(([key, label, value]) => (
                <label key={key} className="flex items-start gap-2 text-meta">
                  <input type="checkbox" checked={use[key]} onChange={(e) => setUse((u) => ({ ...u, [key]: e.target.checked }))} className="mt-1 size-4 accent-brand" />
                  <span className="min-w-0">
                    <span className="font-medium text-fg">{label}: </span>
                    <span className="break-words text-fg-muted">{value || "(none suggested)"}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => void accept()} disabled={applying}>
                {applying ? "Applying…" : "Use this version"}
              </Button>
              <Button type="button" variant="secondary" onClick={onClose}>
                Keep my original
              </Button>
              <span className="ml-auto text-label text-fg-muted">
                {answer.usage.total.toLocaleString("en-US")} tokens used ({answer.usage.prompt.toLocaleString("en-US")} in, {answer.usage.completion.toLocaleString("en-US")} out)
              </span>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
