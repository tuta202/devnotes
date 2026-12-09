"use client";

import type { Dispatch, SetStateAction } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconSparkle } from "@/components/restructure-dialog";
import { AnswerField, CheckedDetail, KindBadge, ReadPoint, showAnswer, type AskedQuestion } from "@/components/quiz-kinds-ui";
import { MIN_QUESTIONS_TO_SUGGEST, QUIZ_MAX_ITEMS, type Grade, type QuizKind, type Verdict } from "@/lib/quiz";
import type { LeftOutReason } from "@/lib/quiz-check";
import type { QuizOverview } from "@/lib/quiz-store";
import { GRADE_LABEL } from "@/lib/review";
import { plural, when, type LeftOutItem, type Summary } from "./quiz-api";

export const VERDICT: Record<Verdict, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  correct: { label: "Correct", tone: "success" },
  partial: { label: "Partly", tone: "warning" },
  wrong: { label: "Not quite", tone: "danger" },
  skipped: { label: "Skipped", tone: "neutral" },
};
const SELF_MARKS: { verdict: Verdict; label: string }[] = [
  { verdict: "correct", label: "Got it" },
  { verdict: "partial", label: "Partly" },
  { verdict: "wrong", label: "Missed" },
];

const LEFT_OUT_REASON: Record<LeftOutReason, { label: string; tone: "danger" | "warning" | "neutral" }> = {
  contradicts: { label: "Goes against the post", tone: "danger" },
  unsupported: { label: "Not in the post", tone: "warning" },
  no_verdict: { label: "The check gave no answer", tone: "neutral" },
  no_passage: { label: "No passage to check against", tone: "neutral" },
};

/** Shown so the person can judge whether the check was right. Not saved anywhere. */
export function LeftOutList({ items }: { items: LeftOutItem[] }) {
  if (items.length === 0) return null;
  return (
    <details className="rounded-lg border border-border px-3 py-2 text-meta">
      <summary className="cursor-pointer py-1 font-medium text-fg">Show what was left out ({items.length})</summary>
      <p className="mt-1 text-label text-fg-muted">Shown only now: closing this panel forgets the list. These questions were not saved and will never be asked.</p>
      <ol className="mt-2 space-y-3">
        {items.map((x, i) => (
          <li key={i} className="space-y-1.5 border-t border-border pt-2 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <KindBadge kind={x.kind} />
              <Badge tone={LEFT_OUT_REASON[x.reason].tone}>{LEFT_OUT_REASON[x.reason].label}</Badge>
            </div>
            <p className="font-medium text-fg">{x.question}</p>
            <p className="text-fg-muted">
              <span className="font-medium text-fg">AI&apos;s answer:</span> {x.answer}
            </p>
            {x.source && (
              <div>
                <p className="text-label font-medium text-fg">Your note says:</p>
                <p className="mt-0.5 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-surface-2 px-2 py-1.5 text-label text-fg-muted">{x.source}</p>
              </div>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function SavedQuestions({
  overview,
  selected,
  kindsSaved,
  onToggle,
  setSelected,
}: {
  overview: QuizOverview;
  selected: Set<string>;
  kindsSaved: QuizKind[];
  onToggle: (id: string) => void;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
}) {
  const size = overview.size;
  const picking = selected.size > 0;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-meta font-semibold text-fg">Questions</h3>
        <div className="flex items-center gap-2 text-label text-fg-muted">
          {picking ? <span>{selected.size} ticked</span> : <span>Tick the ones you want, or choose a number below</span>}
          {size <= QUIZ_MAX_ITEMS && selected.size < size && (
            <button type="button" onClick={() => setSelected(new Set(overview.questions.map((q) => q.id)))} className="font-medium text-fg hover:underline">
              Tick all
            </button>
          )}
          {picking && (
            <button type="button" onClick={() => setSelected(new Set())} className="font-medium text-fg hover:underline">
              Clear
            </button>
          )}
        </div>
      </div>
      <ul className="max-h-80 divide-y divide-border overflow-auto rounded-xl border border-border" aria-label="Saved questions">
        {overview.questions.map((q, i) => {
          const v = q.last_verdict ? VERDICT[q.last_verdict] : null;
          const blocked = !selected.has(q.id) && selected.size >= QUIZ_MAX_ITEMS;
          return (
            <li key={q.id}>
              <label className={`flex items-start gap-2.5 px-3 py-2.5 text-meta ${blocked ? "opacity-60" : "cursor-pointer hover:bg-surface-2"}`}>
                <input type="checkbox" checked={selected.has(q.id)} disabled={blocked} onChange={() => onToggle(q.id)} className="mt-1 size-4 shrink-0 accent-brand" />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block break-words text-fg">
                    {i + 1}. {q.question}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-label text-fg-muted">
                    {kindsSaved.length > 1 && <KindBadge kind={q.kind} />}
                    {q.topic && <Badge>{q.topic}</Badge>}
                    {q.outdated === true && <Badge tone="warning">Out of date</Badge>}
                    {q.asked_count === 0 || !v ? (
                      <Badge tone="info">Not asked yet</Badge>
                    ) : (
                      <>
                        <Badge tone={v.tone}>{v.label}</Badge>
                        <span>
                          asked {q.asked_count}×{q.last_asked_at ? `, last ${when(q.last_asked_at)}` : ""}
                        </span>
                      </>
                    )}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {size > QUIZ_MAX_ITEMS && <p className="text-label text-fg-muted">A quiz takes at most {QUIZ_MAX_ITEMS} questions.</p>}
    </div>
  );
}

export function QuizChooser({
  overview,
  selectedCount,
  kindsSaved,
  leftOut,
  setLeftOut,
  countText,
  setCountText,
  count,
  maxCount,
  usable,
  outdatedN,
  random,
  setRandom,
  busy,
  toAsk,
  onStart,
}: {
  overview: QuizOverview;
  selectedCount: number;
  kindsSaved: QuizKind[];
  leftOut: Set<QuizKind>;
  setLeftOut: Dispatch<SetStateAction<Set<QuizKind>>>;
  countText: string;
  setCountText: (v: string) => void;
  count: number;
  maxCount: number;
  usable: number;
  outdatedN: number;
  random: boolean;
  setRandom: (v: boolean) => void;
  busy: boolean;
  toAsk: number;
  onStart: () => void;
}) {
  const picking = selectedCount > 0;
  return (
    <div className="space-y-3 rounded-xl bg-surface-2 px-4 py-3">
      {picking ? (
        <p className="text-meta text-fg">
          Quiz on the <strong className="font-semibold">{plural(selectedCount, "question")}</strong> you ticked.
        </p>
      ) : (
        <div className="space-y-2">
          {kindsSaved.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Kinds of question to include">
              <span className="text-meta text-fg">Include</span>
              {kindsSaved.map((k) => {
                const on = !leftOut.has(k);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setLeftOut((cur) => {
                        const next = new Set(cur);
                        if (next.has(k)) next.delete(k);
                        else if (kindsSaved.length - next.size > 1) next.add(k); // at least one kind stays
                        return next;
                      })
                    }
                    className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${on ? "bg-brand text-on-brand" : "bg-surface text-fg-muted hover:text-fg"}`}
                  >
                    {on ? "✓ " : ""}
                    {k === "essay" ? "Open" : k === "blank" ? "Fill in the blank" : "Multiple choice"} ({overview.kinds[k].saved})
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2 text-meta text-fg">
              How many questions
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={maxCount}
                value={countText}
                onChange={(e) => setCountText(e.target.value)}
                onBlur={() => setCountText(String(count))}
                className="h-9 w-16 rounded-lg border border-border bg-surface px-2 text-center text-meta text-fg"
              />
              <span className="text-fg-muted">of {usable}{outdatedN > 0 ? ` (${outdatedN} out of date skipped)` : ""}</span>
            </label>
            <div className="flex items-center gap-1.5" role="group" aria-label="Quick choices">
              {[5, 10].filter((n) => n < maxCount).map((n) => (
                <button key={n} type="button" onClick={() => setCountText(String(n))} className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${count === n ? "bg-brand text-on-brand" : "bg-surface text-fg-muted hover:text-fg"}`}>
                  {n}
                </button>
              ))}
              <button type="button" onClick={() => setCountText(String(maxCount))} className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${count === maxCount ? "bg-brand text-on-brand" : "bg-surface text-fg-muted hover:text-fg"}`}>
                {maxCount === usable ? "All" : `Most (${maxCount})`}
              </button>
            </div>
          </div>
          <label className="flex items-start gap-2 text-meta text-fg">
            <input type="checkbox" checked={random} onChange={(e) => setRandom(e.target.checked)} className="mt-1 size-4 accent-brand" />
            <span>
              Pick at random
              <span className="block text-label text-fg-muted">{random ? "Any of the questions that are up to date, in any order." : "Not asked yet or answered badly last time come first."}</span>
            </span>
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={onStart} disabled={busy || toAsk < 1}>
          <IconSparkle className="size-4" /> Start quiz · {plural(toAsk, "question")}
        </Button>
        <span className="text-label text-fg-muted">Free: no AI is used to start.</span>
      </div>
    </div>
  );
}

export function AnsweringView({
  questions,
  answers,
  setAnswers,
  busy,
  onStop,
  onCheck,
  onShowAnswers,
}: {
  questions: AskedQuestion[];
  answers: string[];
  setAnswers: Dispatch<SetStateAction<string[]>>;
  busy: boolean;
  onStop: () => void;
  onCheck: () => void;
  onShowAnswers: () => void;
}) {
  const hasOpen = questions.some((q) => q.kind === "essay");
  return (
    <div className="space-y-4">
      {questions.some((q) => q.outdated) && (
        <p role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
          {plural(questions.filter((q) => q.outdated).length, "question")} here {questions.filter((q) => q.outdated).length === 1 ? "was" : "were"} written from text of the post that has since changed. The right answers shown afterwards come from the earlier text, so check them against the post.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta text-fg-muted">Answer from memory. Leave one empty to skip it.{questions.some((q) => q.kind !== "essay") && " Fill-in and multiple-choice questions are checked by the app, free."}</p>
        <Button type="button" variant="ghost" size="sm" onClick={onStop} disabled={busy}>
          Stop this quiz
        </Button>
      </div>
      <ol className="space-y-4">
        {questions.map((q, i) => (
          <li key={q.id} className="space-y-1.5">
            <p className="text-meta font-medium text-fg">
              {q.kind === "blank" ? <>{i + 1}. Fill in the blank{q.topic && <Badge className="ml-1 align-middle">{q.topic}</Badge>}</> : <>{i + 1}. {q.question} {q.topic && <Badge className="ml-1 align-middle">{q.topic}</Badge>}</>}
              {q.outdated && <Badge tone="warning" className="ml-1 align-middle">Out of date</Badge>}
            </p>
            <AnswerField q={q} index={i} value={answers[i] ?? ""} onChange={(v) => setAnswers((a) => a.map((x, j) => (j === i ? v : x)))} disabled={busy} />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={onCheck} disabled={busy}>
          {hasOpen && <IconSparkle className="size-4" />} {hasOpen ? "Check with AI" : "Check answers"}
        </Button>
        {hasOpen && (
          <Button type="button" variant="secondary" onClick={onShowAnswers} disabled={busy} title="Shows the saved answers so you can mark yourself. No AI, no tokens.">
            Show answers (free)
          </Button>
        )}
        {!hasOpen && <span className="text-label text-fg-muted">Checked by the app: free, no AI.</span>}
      </div>
    </div>
  );
}

export function SelfCheckView({
  noteId,
  questions,
  answers,
  references,
  coded,
  marks,
  setMarks,
  saving,
  onSave,
}: {
  noteId: string;
  questions: AskedQuestion[];
  answers: string[];
  references: string[];
  coded: (Grade | null)[];
  marks: (Verdict | null)[];
  setMarks: Dispatch<SetStateAction<(Verdict | null)[]>>;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <div className="space-y-4">
      <p className="text-meta text-fg-muted">Compare with the saved answers and mark yourself. No AI is used for this.</p>
      <ol className="space-y-3">
        {questions.map((q, i) => {
          const auto = coded[i];
          return (
            <li key={q.id} className="space-y-1.5 rounded-xl border border-border p-3 text-meta">
              <p className="flex flex-wrap items-center gap-2 font-medium text-fg">
                <span>
                  {i + 1}. {q.kind === "blank" ? "Fill in the blank" : q.question}
                </span>
                {auto && <Badge tone={VERDICT[auto.verdict].tone}>{VERDICT[auto.verdict].label}</Badge>}
                {q.outdated && <Badge tone="warning">Out of date</Badge>}
              </p>
              {auto ? (
                <>
                  <CheckedDetail q={q} grade={auto} />
                  {auto.feedback && <p className="text-fg">{auto.feedback}</p>}
                  <ReadPoint noteId={noteId} grade={auto} />
                </>
              ) : (
                <>
                  <p className="whitespace-pre-wrap break-words text-fg-muted">
                    <span className="font-medium">You: </span>
                    {showAnswer(q, answers[i] ?? "")}
                  </p>
                  <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-fg-muted">
                    <span className="font-medium text-fg">From your note{q.outdated ? " (as it was)" : ""}: </span>
                    {references[i] || "(no saved answer)"}
                  </p>
                  <div role="group" aria-label={`How did you do on question ${i + 1}?`} className="flex flex-wrap gap-1.5 pt-0.5">
                    {SELF_MARKS.map((m) => (
                      <button
                        key={m.verdict}
                        type="button"
                        aria-pressed={marks[i] === m.verdict}
                        onClick={() => setMarks((cur) => cur.map((x, j) => (j === i ? m.verdict : x)))}
                        className={`rounded-full px-3 py-1 text-label font-medium transition-colors ${marks[i] === m.verdict ? "bg-brand text-on-brand" : "bg-surface-2 text-fg-muted hover:text-fg"}`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ol>
      <Button type="button" onClick={onSave} disabled={saving || marks.some((m) => m === null)}>
        Save my marks
      </Button>
    </div>
  );
}

export function DoneView({
  noteId,
  summary,
  questions,
  answers,
  grades,
  saved,
  source,
  tokens,
  showReminderHint,
  onBack,
}: {
  noteId: string;
  summary: Summary;
  questions: AskedQuestion[];
  answers: string[];
  grades: Grade[];
  saved: boolean;
  source: "ai" | "self";
  tokens: number;
  showReminderHint: boolean;
  onBack: () => void;
}) {
  return (
    <div className="space-y-4">
      <div role="status" className="rounded-xl bg-surface-2 px-4 py-3 text-meta">
        <p className="text-card font-semibold text-fg">
          {summary.points} of {summary.total} ({summary.percent}%)
        </p>
        <p className="text-fg-muted">
          {summary.suggestion
            ? `That looks like “${GRADE_LABEL[summary.suggestion]}”.${showReminderHint ? " That button is outlined below. You still choose: the quiz does not change your schedule." : ""}`
            : `A quiz of ${plural(summary.total, "question")} is too short to suggest an answer for the reminder (${MIN_QUESTIONS_TO_SUGGEST} or more is enough).`}
        </p>
        {!saved && <p className="mt-1 text-warning-fg">The result could not be saved, so it will not count for the next quiz.</p>}
      </div>
      <ol className="space-y-3">
        {questions.map((q, i) => {
          const g = grades[i];
          if (!g) return null;
          return (
            <li key={q.id} className="space-y-1.5 rounded-xl border border-border p-3 text-meta">
              <p className="flex flex-wrap items-center gap-2 font-medium text-fg">
                <span>
                  {i + 1}. {q.kind === "blank" ? "Fill in the blank" : q.question}
                </span>
                <Badge tone={VERDICT[g.verdict].tone}>{VERDICT[g.verdict].label}</Badge>
                {q.outdated && <Badge tone="warning">Out of date</Badge>}
              </p>
              {q.kind === "essay" ? (
                <>
                  <p className="whitespace-pre-wrap break-words text-fg-muted">
                    <span className="font-medium">You: </span>
                    {showAnswer(q, answers[i] ?? "")}
                  </p>
                  {g.feedback && <p className="text-fg">{g.feedback}</p>}
                  {g.reference && (
                    <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-fg-muted">
                      <span className="font-medium text-fg">From your note{q.outdated ? " (as it was)" : ""}: </span>
                      {g.reference}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <CheckedDetail q={q} grade={g} />
                  {g.feedback && g.verdict !== "wrong" && <p className="text-fg">{g.feedback}</p>}
                </>
              )}
              <ReadPoint noteId={noteId} grade={g} />
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" onClick={onBack}>
          Back to the questions
        </Button>
        <span className="text-label text-fg-muted">{source === "self" ? "Marked by you: no tokens used." : tokens === 0 ? "Checked by the app: no tokens used." : `${tokens.toLocaleString("en-US")} tokens used for this quiz.`}</span>
      </div>
    </div>
  );
}
