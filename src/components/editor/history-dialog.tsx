"use client";

import { useEffect, useState } from "react";
import { loadRevision, loadRevisions } from "@/app/admin/actions";
import { MarkdownPreview } from "@/components/markdown-preview";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { Revision, RevisionRow } from "@/lib/notes";

/** The list of earlier versions loads each time the dialog opens. */
export function HistoryDialog({ noteId, open, onClose, onRestore }: { noteId: string; open: boolean; onClose: () => void; onRestore: (revision: Revision) => void }) {
  const { toast } = useToast();
  const [revisions, setRevisions] = useState<RevisionRow[] | null>(null);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [busy, setBusy] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setRevision(null);
      setBusy(true);
    }
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadRevisions(noteId).then((res) => {
      if (cancelled) return;
      setBusy(false);
      if (res.ok) setRevisions(res.revisions);
      else toast(res.error, "danger");
    });
    return () => {
      cancelled = true;
    };
  }, [open, noteId, toast]);

  async function pick(revisionId: string) {
    setBusy(true);
    const res = await loadRevision(revisionId);
    setBusy(false);
    if (res.ok) setRevision(res.revision);
    else toast(res.error, "danger");
  }

  return (
    <Dialog open={open} onClose={onClose} label="Version history" variant="wide">
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-card font-semibold">Version history</h2>
            <p className="text-label text-fg-muted">Older versions are kept when you change the content (at most one every 5 minutes, the latest 50).</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
          <ul className="max-h-[55dvh] space-y-1 overflow-y-auto" aria-label="Versions">
            {revisions === null && <li className="text-meta text-fg-muted">Loading…</li>}
            {revisions?.length === 0 && <li className="text-meta text-fg-muted">No older versions yet. They appear after the first edit to the content.</li>}
            {revisions?.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => void pick(r.id)}
                  aria-current={revision?.id === r.id}
                  className={cn("w-full rounded-lg px-3 py-2 text-left text-meta transition-colors hover:bg-surface-2", revision?.id === r.id && "bg-surface-2")}
                >
                  <span className="block font-medium text-fg">{new Date(r.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
                  <span className="block truncate text-label text-fg-muted">
                    {r.title} · {r.content_length.toLocaleString("en-US")} characters
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="min-h-40 rounded-lg border border-border p-4">
            {revision ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-fg">{revision.title}</p>
                  <Button size="sm" onClick={() => onRestore(revision)}>
                    Restore this version
                  </Button>
                </div>
                <div className="max-h-[48dvh] overflow-y-auto">
                  <MarkdownPreview>{revision.content_md}</MarkdownPreview>
                </div>
              </div>
            ) : (
              <p className="text-meta text-fg-muted">{busy ? "Loading…" : "Select a version to view."}</p>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
