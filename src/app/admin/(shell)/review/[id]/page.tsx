import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { gradeReview } from "@/app/admin/actions";
import { Markdown } from "@/components/markdown";
import { QuizPanel } from "@/components/quiz-panel";
import { GradeButtons, QuizSuggestionProvider } from "@/components/quiz-suggestion";
import { TextSizeControl } from "@/components/text-size-control";
import { TagChip } from "@/components/tag-chip";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { IconArrowLeft, IconEdit } from "@/components/ui/icons";
import { aiAccess } from "@/lib/ai-route";
import { getNoteById, listOwnNoteIndex } from "@/lib/notes";
import { quizOverview } from "@/lib/quiz-store";
import { GRADE_LABEL, REVIEW_GRADES, daysBetween, describeDays, nextReview, todayLocal, type ReviewGrade } from "@/lib/review";
import { getReview } from "@/lib/reviews";
import { STATUS_LABEL } from "@/lib/note-schema";
import { formatDate } from "@/lib/text";
import { resolveWikilinks } from "@/lib/wikilinks";
import { orElse } from "@/lib/or-else";

export const metadata: Metadata = { title: "Review" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GRADE_STYLE: Record<ReviewGrade, string> = {
  good: buttonClass({ className: "flex-1 flex-col !h-auto py-2.5" }),
  partial: buttonClass({ variant: "secondary", className: "flex-1 flex-col !h-auto py-2.5" }),
  forgot: buttonClass({ variant: "secondary", className: "flex-1 flex-col !h-auto py-2.5" }),
};

export default async function ReviewNotePage({ params, searchParams }: PageProps<"/admin/review/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const [note, review, index, ai] = await Promise.all([getNoteById(id), getReview(id), listOwnNoteIndex(), aiAccess()]);
  if (!note || !review) notFound();

  const today = todayLocal();
  const overdue = daysBetween(review.due_on, today);
  const md = resolveWikilinks(note.content_md, index);
  // The saved questions with how each went, whether the note was edited since, and the last quiz: from the database only, no AI call.
  // When this fails the panel asks again by itself (and says so if it cannot).
  const quiz = ai.enabled ? await quizOverview(note.id, note.content_md).catch(orElse(undefined)) : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/admin/review" className="inline-flex items-center gap-1.5 text-meta font-medium text-fg-muted hover:text-fg">
        <IconArrowLeft className="size-4" /> Review list
      </Link>

      {sp.error !== undefined && (
        <p role="alert" className="rounded-xl bg-danger-subtle p-4 text-meta font-medium text-danger-fg">
          Could not save your answer. Please try again.
        </p>
      )}

      <QuizSuggestionProvider>
      {ai.enabled && (
        <section aria-labelledby="quiz-title" className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="space-y-1">
            <h2 id="quiz-title" className="text-card font-semibold">
              Test yourself
            </h2>
            <p className="text-meta text-fg-muted">Reading again is easy to mistake for remembering. Try the questions first, from memory, then read the note below to see what you missed.</p>
          </div>
          <QuizPanel noteId={note.id} showReminderHint initial={quiz} aiLeft={ai.left} aiLimit={ai.limit} />
        </section>
      )}

      <article className="rounded-2xl border border-border bg-surface p-5 sm:p-8">
        <header className="space-y-3 border-b border-border pb-5">
          {note.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {note.tags.map((t) => (
                <TagChip key={t} tag={t} href={`/admin?tag=${encodeURIComponent(t)}`} />
              ))}
            </div>
          )}
          <h1 className="text-balance text-2xl font-semibold leading-tight tracking-tight text-fg sm:text-3xl">{note.title}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-meta text-fg-muted">
            {note.status !== "private" && <Badge tone="warning">{STATUS_LABEL[note.status]}</Badge>}
            <span>{review.last_reviewed_on ? `Last read ${formatDate(review.last_reviewed_on)}` : "First time back"}</span>
            {overdue > 0 && <Badge tone="danger">{overdue} {overdue === 1 ? "day" : "days"} overdue</Badge>}
            <Link href={`/admin/${note.id}`} className="inline-flex items-center gap-1 font-medium hover:text-fg">
              <IconEdit className="size-4" /> Edit
            </Link>
            <TextSizeControl className="ml-auto" />
          </div>
        </header>
        <Markdown className="read-scale mt-6">{md}</Markdown>
      </article>

      <form action={gradeReview} className="sticky bottom-3 rounded-2xl border border-border bg-surface/95 p-3 shadow-xl backdrop-blur">
        <input type="hidden" name="note_id" value={note.id} />
        <p className="px-1 pb-2 text-meta font-medium text-fg">How well did you remember it?</p>
        <GradeButtons
          choices={REVIEW_GRADES.map((g) => ({
            grade: g,
            label: GRADE_LABEL[g],
            again: describeDays(daysBetween(today, nextReview(review.step, g, today).dueOn)),
            className: GRADE_STYLE[g],
          }))}
        />
      </form>
      </QuizSuggestionProvider>
    </div>
  );
}
