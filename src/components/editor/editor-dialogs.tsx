"use client";

import { useState } from "react";
import { QuizPanel } from "@/components/quiz-panel";
import { Button } from "@/components/ui/button";
import { CloseWarning, useCloseGuard } from "@/components/ui/close-guard";
import { Dialog } from "@/components/ui/dialog";

export function DeleteNoteDialog({ open, title, pending, onClose, onDelete }: { open: boolean; title: string; pending: boolean; onClose: () => void; onDelete: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} label="Delete post">
      <div className="space-y-4 p-6">
        <h2 className="text-card font-semibold">Delete this post?</h2>
        <p className="text-meta text-fg-muted">“{title || "Untitled post"}” will be permanently deleted and cannot be recovered.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onDelete} disabled={pending}>
            {pending ? "Deleting…" : "Delete post"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** "Quiz me" from the editor: the quiz uses the saved version of the post. Closing while answers wait to be checked asks first. */
export function QuizDialog({ noteId, title, dirty, open, run, onClose, aiLeft = null, aiLimit = null }: { noteId: string; title: string; dirty: boolean; open: boolean; run: number; onClose: () => void; aiLeft?: number | null; aiLimit?: number | null }) {
  const [working, setWorking] = useState(false);
  const guard = useCloseGuard(working, onClose);
  return (
    <Dialog open={open} onClose={guard.requestClose} guard={working} label="Quiz me" variant="wide">
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-card font-semibold">Quiz me: {title || "this post"}</h2>
          <Button variant="ghost" size="sm" onClick={guard.requestClose}>
            Close
          </Button>
        </div>
        <CloseWarning guard={guard}>Your answers have not been checked yet. If you close now, they are lost and the quiz starts again next time.</CloseWarning>
        {dirty && (
          <p role="status" className="rounded-lg bg-warning-subtle px-3 py-2 text-meta text-warning-fg">
            You have changes that are not saved. The quiz uses the saved version of this post; save first if the questions should follow your edits.
          </p>
        )}
        {open && <QuizPanel key={`q${run}`} noteId={noteId} onWorkChange={setWorking} aiLeft={aiLeft} aiLimit={aiLimit} />}
      </div>
    </Dialog>
  );
}
