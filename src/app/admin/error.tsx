"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";

/**
 * Error boundary of the admin area (list, editor, review). It sits inside the admin shell, so the menu stays and only the page
 * is replaced. `retry()` fetches the page again. Unsaved text in the editor is also kept in this browser as a draft
 * (see `note-editor.tsx`), so a crash does not have to cost a note.
 */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">This page hit a problem</h1>
      <p className="text-meta text-fg-muted">
        Try again to reload it. If you were writing a note, the text you had not saved is kept as a draft in this browser and comes back when you open the note again.
      </p>
      {digest ? <p className="text-label text-fg-muted">Error reference: {digest}</p> : null}
      <div className="flex gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href="/admin" className={buttonClass({ variant: "secondary" })}>
          All notes
        </Link>
      </div>
    </div>
  );
}
