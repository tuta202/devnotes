"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconSparkle } from "@/components/restructure-dialog";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { MAX_ANSWER_CHARS, QUIZ_KINDS, type Grade, type QuizKind } from "@/lib/quiz";
import type { QuizOverview } from "@/lib/quiz-store";

/** What the browser is given of a question before it is answered (see publicQuestion): never which answer is right. */
export type AskedQuestion =
  | { id: string; kind: "essay"; question: string; topic: string; outdated?: boolean }
  | { id: string; kind: "blank"; question: string; topic: string; blanks: number; outdated?: boolean }
  | { id: string; kind: "choice"; question: string; topic: string; options: string[]; outdated?: boolean };

const BLANK_MARK = "_____";

export const KIND_NAME: Record<QuizKind, string> = { essay: "Open", blank: "Fill in", choice: "Choice" };
const KIND_LONG: Record<QuizKind, { title: string; text: string; free: boolean }> = {
  essay: { title: "Open questions", text: "You answer in your own words; the AI (or you) checks the answer against the post.", free: false },
  blank: { title: "Fill in the blank", text: "A sentence from the post with its key term hidden. Checked by the app: free and instant.", free: true },
  choice: { title: "Multiple choice", text: "Four options with one or two right, and tempting wrong ones. Checked by the app: free and instant.", free: true },
};

export const KindBadge = ({ kind }: { kind: QuizKind }) => <Badge tone={kind === "essay" ? "neutral" : "info"}>{KIND_NAME[kind]}</Badge>;

/* ───────────── answers: how each kind is held and sent ───────────── */

/** The empty answer of a question: "" for an open one, a JSON list for the others (the typed terms, or the numbers of the options ticked). */
export const emptyAnswer = (q: AskedQuestion): string => (q.kind === "blank" ? JSON.stringify(Array.from({ length: q.blanks }, () => "")) : q.kind === "choice" ? "[]" : "");

const parseList = (raw: string): unknown[] => {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

/** Has something been typed or ticked? */
export function isFilled(q: AskedQuestion, raw: string): boolean {
  if (q.kind === "essay") return raw.trim() !== "";
  const list = parseList(raw);
  return q.kind === "blank" ? list.some((v) => typeof v === "string" && v.trim() !== "") : list.length > 0;
}

/** What to show as "You: …" for an answer. */
export function showAnswer(q: AskedQuestion, raw: string): string {
  if (!isFilled(q, raw)) return "(no answer)";
  if (q.kind === "essay") return raw;
  const list = parseList(raw);
  if (q.kind === "blank") return list.map((v) => (typeof v === "string" && v.trim() ? v : "—")).join(" | ");
  return list.map((i) => (typeof i === "number" ? q.options[i] : "")).filter(Boolean).join(" | ");
}

/* ───────────── the answer field of each kind ───────────── */

export function AnswerField({ q, index, value, onChange, disabled }: { q: AskedQuestion; index: number; value: string; onChange: (v: string) => void; disabled: boolean }) {
  if (q.kind === "essay") {
    return <Textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} maxLength={MAX_ANSWER_CHARS} disabled={disabled} aria-label={`Answer to question ${index + 1}`} className="min-h-0 text-meta" />;
  }

  if (q.kind === "blank") {
    const typed = parseList(value).map((v) => (typeof v === "string" ? v : ""));
    const parts = q.question.split(BLANK_MARK);
    return (
      <p className="text-meta leading-9 text-fg">
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && (
              <input
                type="text"
                value={typed[i] ?? ""}
                onChange={(e) => onChange(JSON.stringify(Array.from({ length: q.blanks }, (_, j) => (j === i ? e.target.value : (typed[j] ?? "")))))}
                disabled={disabled}
                maxLength={200}
                autoComplete="off"
                spellCheck={false}
                aria-label={`Blank ${i + 1} of question ${index + 1}`}
                className="mx-1 h-8 w-40 max-w-full rounded-md border border-border bg-surface px-2 align-baseline text-meta text-fg focus:border-brand"
              />
            )}
          </span>
        ))}
      </p>
    );
  }

  const picked = new Set(parseList(value).filter((v): v is number => typeof v === "number"));
  const toggle = (i: number) => {
    const next = new Set(picked);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    onChange(JSON.stringify([...next].sort((a, b) => a - b)));
  };
  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="text-label text-fg-muted">Tick every correct answer (one or two are correct).</legend>
      {q.options.map((text, i) => (
        <label key={i} className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-meta transition-colors", picked.has(i) ? "border-brand bg-surface-2" : "border-border hover:bg-surface-2")}>
          <input type="checkbox" checked={picked.has(i)} onChange={() => toggle(i)} className="mt-1 size-4 shrink-0 accent-brand" />
          <span className="min-w-0 break-words text-fg">{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

/* ───────────── a checked answer: what was right and what was not ───────────── */

/** The detail of a question the app checked: the sentence with the blanks filled in, or the options with what each one was. */
export function CheckedDetail({ q, grade }: { q: AskedQuestion; grade: Grade }) {
  const d = grade.detail;
  if (!d) return null;

  if (d.kind === "blank") {
    const parts = q.question.split(BLANK_MARK);
    return (
      <p className="text-meta leading-7 text-fg">
        {parts.map((part, i) => {
          const b = d.blanks[i];
          return (
            <span key={i}>
              {part}
              {b && (
                <>
                  {!b.ok && b.given.trim() !== "" && <span className="mx-0.5 rounded bg-danger-subtle px-1.5 text-danger-fg line-through">{b.given}</span>}
                  <span className="mx-0.5 rounded bg-success-subtle px-1.5 font-semibold text-success-fg">{b.expected}</span>
                </>
              )}
            </span>
          );
        })}
      </p>
    );
  }

  return (
    <ul className="space-y-1.5">
      {d.options.map((o, i) => {
        const tone = o.correct ? (o.picked ? "border-success-solid/50 bg-success-subtle" : "border-warning-fg/40 bg-warning-subtle") : o.picked ? "border-danger-solid/50 bg-danger-subtle" : "border-border";
        const mark = o.correct ? (o.picked ? "Right" : "Missed") : o.picked ? "Not right" : "";
        return (
          <li key={i} className={cn("rounded-lg border px-3 py-2 text-meta", tone)}>
            <p className="flex flex-wrap items-baseline gap-x-2 text-fg">
              <span className="min-w-0 break-words font-medium">{o.text}</span>
              {mark && <span className="text-label font-semibold uppercase tracking-wide text-fg-muted">{mark}</span>}
            </p>
            {o.why && <p className="mt-0.5 text-label text-fg-muted">{o.why}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** For a question that was not answered right: the passage of the note it came from, and a link that opens the note at that section. */
export function ReadPoint({ noteId, grade }: { noteId: string; grade: Grade }) {
  if (!grade.source) return null;
  const href = `/admin/${noteId}/read${grade.anchor ? `#${grade.anchor}` : ""}`;
  return (
    <details className="rounded-lg border border-border px-3 py-2 text-meta">
      <summary className="cursor-pointer py-1 font-medium text-fg">Where this is in your note</summary>
      <p className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-label text-fg-muted">{grade.source}</p>
      <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-medium text-fg underline underline-offset-2 hover:text-brand">
        Read this part
      </a>
    </details>
  );
}

/* ───────────── writing questions: which kinds ───────────── */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * "Which kinds of question should the AI write?" Each ticked kind is its own set of AI calls (so one job at a time, one check at a time),
 * and writing a kind replaces only the questions of that kind. A kind that already has questions says so and asks before it replaces them.
 */
export function WritePicker({ overview, disabled, onWrite, initial = ["essay"], onCancel }: { overview: QuizOverview; disabled: boolean; onWrite: (kinds: QuizKind[], replace: boolean) => void; initial?: QuizKind[]; onCancel?: () => void }) {
  const [ticked, setTicked] = useState<Set<QuizKind>>(new Set(initial));
  const [confirming, setConfirming] = useState(false);
  const chosen = QUIZ_KINDS.filter((k) => ticked.has(k));
  const replacing = chosen.filter((k) => overview.kinds[k].saved > 0);
  const calls = chosen.reduce((n, k) => n + overview.kinds[k].calls, 0);
  const questions = chosen.reduce((n, k) => n + overview.kinds[k].questions, 0);
  const savedLost = replacing.reduce((n, k) => n + overview.kinds[k].saved, 0);

  const toggle = (k: QuizKind) => {
    setConfirming(false);
    setTicked((cur) => {
      const next = new Set(cur);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="text-meta font-semibold text-fg">Which questions should the AI write?</legend>
        {QUIZ_KINDS.map((k) => {
          const info = overview.kinds[k];
          return (
            <label key={k} className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-meta transition-colors", ticked.has(k) ? "border-brand bg-surface" : "border-border hover:bg-surface")}>
              <input type="checkbox" checked={ticked.has(k)} onChange={() => toggle(k)} disabled={disabled} className="mt-1 size-4 shrink-0 accent-brand" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-medium text-fg">
                  {KIND_LONG[k].title}
                  {KIND_LONG[k].free && <Badge tone="success">checked free</Badge>}
                  {info.saved > 0 && <span className="text-label font-normal text-fg-muted">{info.saved} saved: writing again replaces them</span>}
                </span>
                <span className="block text-label text-fg-muted">{KIND_LONG[k].text}</span>
                <span className="block text-label text-fg-muted">About {plural(info.questions, "question")}, in {plural(info.calls, "AI call")}.</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      {confirming ? (
        <div role="group" aria-label="Confirm writing new questions" className="space-y-3 rounded-xl border border-danger-solid/40 bg-danger-subtle px-4 py-3 text-meta text-danger-fg">
          <p className="font-semibold">Replace the {plural(savedLost, "saved question")}?</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>The saved {replacing.map((k) => KIND_NAME[k].toLowerCase()).join(" and ")} questions are deleted, with the record of how you did on each. This cannot be undone. The other kinds stay.</li>
            <li>Your past quiz results stay in the history.</li>
            <li>It uses tokens: {plural(calls, "AI call")}.</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="danger" size="sm" onClick={() => onWrite(chosen, true)} disabled={disabled}>
              Replace and write
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setConfirming(false)}>
              Keep what is saved
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => (replacing.length > 0 ? setConfirming(true) : onWrite(chosen, false))} disabled={disabled || chosen.length === 0}>
            <IconSparkle className="size-4" /> Write {chosen.length === 0 ? "…" : chosen.length === 1 ? KIND_LONG[chosen[0]].title.toLowerCase() : `${chosen.length} kinds`} with AI
          </Button>
          {chosen.length > 0 && <span className="text-label text-fg-muted">About {plural(questions, "question")}, {plural(calls, "AI call")}. That <strong className="font-semibold text-fg">uses tokens</strong>; every quiz after that is free to start.</span>}
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
