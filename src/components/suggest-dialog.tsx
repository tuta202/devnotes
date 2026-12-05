"use client";

import { useEffect, useRef, useState } from "react";
import { IconSparkle } from "@/components/restructure-dialog";
import { Button } from "@/components/ui/button";
import { CloseWarning, useCloseGuard } from "@/components/ui/close-guard";
import { Dialog } from "@/components/ui/dialog";
import type { Suggestion } from "@/lib/suggest";
import type { Usage } from "@/lib/ai";

export type SuggestPick = { title: boolean; excerpt: boolean; tags: boolean; series: boolean };

/**
 * "Suggest details": asks the AI for a title, summary, tags and series from the post's text, shows them next to what the
 * post has now, and fills in only what the person ticks. The text is sent only when they click "Suggest".
 */
export function SuggestDialog({
  open, onClose, content, title, excerpt, tags, series, onApply,
}: {
  open: boolean;
  onClose: () => void;
  content: string;
  title: string;
  excerpt: string;
  tags: string[];
  series: string;
  onApply: (s: Suggestion, pick: SuggestPick) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [answer, setAnswer] = useState<{ result: Suggestion; usage: Usage } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<SuggestPick>({ title: false, excerpt: false, tags: false, series: false });
  const abort = useRef<AbortController | null>(null);
  const guard = useCloseGuard(phase === "loading", onClose);

  useEffect(() => {
    if (!open) {
      abort.current?.abort();
      abort.current = null;
    }
  }, [open]);

  async function run() {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase("loading");
    setError(null);
    try {
      const res = await fetch("/admin/ai/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_md: content, title, excerpt, tags }),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => null)) as { ok: true; result: Suggestion; usage: Usage } | { ok: false; error?: string } | null;
      if (!json || !json.ok) {
        setError((json && !json.ok && json.error) || "Something went wrong. Please try again.");
        setPhase("error");
        return;
      }
      const r = json.result;
      // Start with the empty fields ticked: what the person already wrote is only replaced if they choose so.
      setPick({ title: title.trim() === "" && r.title !== "", excerpt: excerpt.trim() === "" && r.excerpt !== "", tags: tags.length === 0 && r.tags.length > 0, series: series.trim() === "" && r.series !== "" });
      setAnswer({ result: r, usage: json.usage });
      setPhase("done");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError("Could not reach the server. Please try again.");
      setPhase("error");
    }
  }

  const rows = answer
    ? ([
        ["title", "Title", title, answer.result.title],
        ["excerpt", "Summary", excerpt, answer.result.excerpt],
        ["tags", "Tags", tags.join(", "), answer.result.tags.join(", ")],
        ["series", "Series", series, answer.result.series],
      ] as const)
    : [];

  return (
    <Dialog open={open} onClose={guard.requestClose} guard={guard.working} label="Suggest details" variant="wide">
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-card font-semibold">
              <IconSparkle className="size-5" /> Suggest details
            </h2>
            <p className="mt-1 text-meta text-fg-muted">
              The AI proposes a title, summary, tags and (if it clearly fits) one of your series, from the text of this post. Your text is not changed. It is sent to OpenAI only when you click “Suggest”.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={guard.requestClose}>
            Close
          </Button>
        </div>
        <CloseWarning guard={guard}>The AI is still working on the suggestions. If you close now, they are thrown away and you will have to ask again.</CloseWarning>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => void run()} disabled={phase === "loading" || content.trim() === ""}>
            <IconSparkle className="size-4" /> {phase === "loading" ? "Working…" : phase === "idle" ? "Suggest" : "Suggest again"}
          </Button>
          {phase === "loading" && (
            <Button type="button" variant="ghost" onClick={() => { abort.current?.abort(); setPhase("idle"); }}>
              Cancel
            </Button>
          )}
        </div>

        {phase === "error" && error && (
          <p role="alert" className="rounded-lg bg-danger-subtle px-3 py-2 text-meta text-danger-fg">
            {error}
          </p>
        )}

        {phase === "done" && answer && (
          <div className="space-y-4">
            <fieldset className="space-y-3 rounded-lg border border-border p-3">
              <legend className="px-1 text-meta font-medium text-fg">Use these</legend>
              {rows.map(([key, label, now, suggested]) => {
                const same = suggested.trim() !== "" && now.trim() === suggested.trim();
                return (
                  <label key={key} className="flex items-start gap-2 text-meta">
                    <input type="checkbox" checked={pick[key] && !same} disabled={same || suggested === ""} onChange={(e) => setPick((p) => ({ ...p, [key]: e.target.checked }))} className="mt-1 size-4 accent-brand" />
                    <span className="min-w-0 space-y-0.5">
                      <span className="font-medium text-fg">{label}: </span>
                      <span className="break-words text-fg">{suggested || "(none suggested)"}</span>
                      {same ? (
                        <span className="block text-label text-fg-muted">Same as now.</span>
                      ) : (
                        now.trim() !== "" && <span className="block break-words text-label text-fg-muted">Now: {now}</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => onApply(answer.result, pick)} disabled={!Object.values(pick).some(Boolean)}>
                Fill in the ticked fields
              </Button>
              <Button type="button" variant="secondary" onClick={onClose}>
                Keep mine
              </Button>
              <span className="ml-auto text-label text-fg-muted">{answer.usage.total.toLocaleString("en-US")} tokens used</span>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
