"use client";

import { Button } from "@/components/ui/button";
import { WritePicker } from "@/components/quiz-kinds-ui";
import { QUIZ_KINDS } from "@/lib/quiz";
import type { QuizOverview } from "@/lib/quiz-store";
import { cn } from "@/lib/cn";
import { plural, when } from "./quiz-api";
import { LeftOutList, QuizChooser, SavedQuestions } from "./quiz-views";
import type { QuestionBank } from "./use-question-bank";
import type { QuizChoice } from "./use-quiz-choice";

type Props = {
  overview: QuizOverview;
  bank: QuestionBank;
  choice: QuizChoice;
  busy: boolean;
  /** AI uses left today (null: no limit), and whether there is none. */
  usesLeft: number | null;
  noUses: boolean;
  onStart: () => void;
};

/** The panel's home: what a write just saved, the questions there are, how the next quiz picks from them, and writing more. */
export function QuizHome({ overview, bank, choice, busy, usesLeft, noUses, onStart }: Props) {
  const { selected, setSelected, toggle, wrote, picker, setPicker, writeQuestions } = bank;
  const { size, kindsSaved, leftOut, setLeftOut, countText, setCountText, count, maxCount, usable, outdatedN, unknownN, random, setRandom, toAsk } = choice;
  const plan = overview.plan;

  return (
    <div className="space-y-4">
      {wrote && (
        <p role="status" className="rounded-lg bg-success-subtle px-3 py-2 text-meta text-success-fg">
          Wrote and saved {plural(wrote.count, "question")}
          {wrote.tokens !== null && ` (${wrote.tokens.toLocaleString("en-US")} tokens)`}. Choose how to use them below.
          {wrote.notes.map((n) => (
            <span key={n.text} className={cn("mt-1 block", n.tone === "warning" ? "text-warning-fg" : "text-fg-muted")}>
              {n.text}
            </span>
          ))}
        </p>
      )}
      {wrote && <LeftOutList items={wrote.leftOut} />}

      {size === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-border px-4 py-4">
          <p className="text-card font-semibold text-fg">No questions yet for this post</p>
          {plan.tooShort ? (
            <p className="text-meta text-fg-muted">This post is too short to ask questions about. Write a little more first.</p>
          ) : plan.tooLong ? (
            <p className="text-meta text-fg-muted">This post is too long for a quiz (the limit is 60,000 characters).</p>
          ) : (
            <>
              <p className="text-meta text-fg-muted">The AI reads the post and writes questions with the right answers taken from it. The questions are then saved: every quiz after that is free to start.</p>
              <WritePicker overview={overview} usesLeft={usesLeft} disabled={busy || noUses} onWrite={writeQuestions} />
            </>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-1">
            <p className="text-card font-semibold text-fg">
              {plural(size, "question")} saved
              {overview.createdAt && <span className="text-meta font-normal text-fg-muted"> · written {when(overview.createdAt)}</span>}
            </p>
            <p className="text-meta text-fg-muted">
              {overview.last ? `Last quiz: ${overview.last.points} of ${overview.last.total} on ${when(overview.last.at)}${overview.last.source === "self" ? " (marked by you)" : ""}.` : "You have not taken a quiz on this post yet."}
            </p>
          </div>

          {overview.stale && (
            <div role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
              {outdatedN > 0
                ? `This post was edited. ${plural(outdatedN, "question")} of ${size} ${outdatedN === 1 ? "was" : "were"} written from text that has changed (marked “Out of date” below); ${size - outdatedN === 0 ? "none is left that still matches" : `the other ${size - outdatedN} still match`}. Out-of-date questions are skipped when you choose a number; tick them to use them anyway.`
                : unknownN === size
                  ? "This post was edited after these questions were written, so some may be out of date. You can still use them; or write new ones below."
                  : "This post was edited, but the text behind every question is unchanged. New text may not have any questions yet: write new questions to cover it."}
            </div>
          )}

          <SavedQuestions overview={overview} selected={selected} kindsSaved={kindsSaved} onToggle={toggle} setSelected={setSelected} />

          <QuizChooser
            overview={overview}
            selectedCount={selected.size}
            kindsSaved={kindsSaved}
            leftOut={leftOut}
            setLeftOut={setLeftOut}
            countText={countText}
            setCountText={setCountText}
            count={count}
            maxCount={maxCount}
            usable={usable}
            outdatedN={outdatedN}
            random={random}
            setRandom={setRandom}
            busy={busy}
            toAsk={toAsk}
            onStart={onStart}
          />

          {picker ? (
            <div className="space-y-3 rounded-xl border border-border px-4 py-3">
              <WritePicker overview={overview} usesLeft={usesLeft} disabled={busy || noUses || plan.tooShort || plan.tooLong} onWrite={writeQuestions} initial={QUIZ_KINDS.filter((k) => overview.kinds[k].saved === 0 && k !== "essay").slice(0, 1)} onCancel={() => setPicker(false)} />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-label text-fg-muted">
              <Button type="button" variant="ghost" size="sm" onClick={() => setPicker(true)} disabled={busy || noUses || plan.tooShort || plan.tooLong}>
                Write questions…
              </Button>
              <span>{outdatedN > 0 ? `Recommended: ${plural(outdatedN, "question")} out of date.` : overview.stale ? "The post changed; the questions still match its text." : kindsSaved.length < QUIZ_KINDS.length ? "Add fill-in-the-blank or multiple-choice questions, or write a kind again." : "Only if these no longer fit the post."}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
