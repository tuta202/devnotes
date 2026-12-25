"use client";

import { useState } from "react";
import { QUIZ_KINDS, QUIZ_MAX_ITEMS, type QuizKind } from "@/lib/quiz";
import type { QuizOverview } from "@/lib/quiz-store";

/** What the next quiz asks: the ticked questions, or a number of them from the chosen kinds. */
export function useQuizChoice(overview: QuizOverview | null, selected: Set<string>) {
  const [countText, setCountText] = useState("5");
  const [random, setRandom] = useState(false);
  /** Kinds left out of a quiz chosen by number (every kind is in by default). */
  const [leftOut, setLeftOut] = useState<Set<QuizKind>>(new Set());

  const size = overview?.size ?? 0;
  const kindsSaved = QUIZ_KINDS.filter((k) => (overview?.kinds[k].saved ?? 0) > 0);
  const useKinds = kindsSaved.filter((k) => !leftOut.has(k));
  const filtered = kindsSaved.length > 1 && useKinds.length < kindsSaved.length;
  // Questions whose passage of the note has changed are left out of automatic choices (they can still be ticked).
  const outdatedN = overview?.questions.filter((q) => q.outdated === true).length ?? 0;
  const unknownN = overview?.questions.filter((q) => q.outdated === null).length ?? 0;
  const usable = (filtered ? overview?.questions.filter((q) => useKinds.includes(q.kind)).length ?? 0 : size) - (filtered ? overview?.questions.filter((q) => useKinds.includes(q.kind) && q.outdated === true).length ?? 0 : outdatedN);
  const maxCount = Math.min(usable, QUIZ_MAX_ITEMS);
  const parsedCount = Number.parseInt(countText, 10);
  const count = Number.isFinite(parsedCount) ? Math.min(maxCount, Math.max(1, parsedCount)) : Math.min(5, maxCount);
  const picking = selected.size > 0;
  const toAsk = picking ? selected.size : count;
  /** What is sent to get the questions, besides the post. */
  const request = () => (picking ? { question_ids: [...selected] } : { count, random, ...(filtered ? { kinds: useKinds } : {}) });

  return { countText, setCountText, random, setRandom, leftOut, setLeftOut, size, kindsSaved, outdatedN, unknownN, usable, maxCount, count, toAsk, request };
}

export type QuizChoice = ReturnType<typeof useQuizChoice>;
