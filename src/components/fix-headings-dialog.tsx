"use client";

import { useMemo } from "react";
import { OutlineCompare } from "@/components/outline-compare";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { fixHeadingLevels } from "@/lib/heading-levels";

/**
 * "Fix heading levels": shows the headings of the note before and after they are put at consistent levels, and changes the editor only when
 * the person chooses "Apply". It is plain code (no AI, no allowance, works without a key). Only the "#"s of the headings change; the text is
 * the same, and an “Undo heading fix” button puts the old levels back.
 */
export function FixHeadingsDialog({ open, onClose, content, onApply }: { open: boolean; onClose: () => void; content: string; onApply: (text: string) => void }) {
  const fix = useMemo(() => (open ? fixHeadingLevels(content) : null), [open, content]);

  return (
    <Dialog open={open} onClose={onClose} label="Fix heading levels" variant="wide">
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-card font-semibold">Fix heading levels</h2>
            <p className="mt-1 text-meta text-fg-muted">
              Puts the headings of your note at consistent levels: sections are “##”, their subsections “###”, and no level is skipped. Only the “#” signs at the start of a heading change, never a word. It does not use AI.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        {fix && fix.headings === 0 && <p className="rounded-lg bg-surface-2 px-3 py-2 text-meta text-fg-muted">This note has no headings. A heading is a line that starts with “#”, “##”, “###”… followed by a space and a title.</p>}

        {fix && fix.headings > 0 && fix.changed === 0 && (
          <p role="status" className="rounded-lg bg-success-subtle px-3 py-2 text-meta text-success-fg">
            The {fix.headings} {fix.headings === 1 ? "heading is" : "headings are"} already at consistent levels: nothing to change.
          </p>
        )}

        {fix && fix.changed > 0 && (
          <>
            <OutlineCompare before={content} after={fix.text} labels={["Now", "After the fix"]} />
            <p className="text-meta text-fg-muted">
              {fix.changed} of {fix.headings} {fix.headings === 1 ? "heading changes" : "headings change"} level. A heading deeper than the one before it becomes its child; a heading back at an earlier level becomes a sibling of it. A single “#” at the very top is taken as the note’s title. Check that the outline on the right is the one you meant: the code cannot know that.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => onApply(fix.text)}>
                Apply
              </Button>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <span className="ml-auto text-label text-fg-muted">Nothing is saved until you press Save. “Undo heading fix” puts the old levels back.</span>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
