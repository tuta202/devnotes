"use client";

import Link from "next/link";
import { ActionMenu, IconMore, menuItem } from "@/components/action-menu";
import { AiLeft } from "@/components/ai-left";
import { IconSparkle } from "@/components/restructure-dialog";
import { Button, buttonClass } from "@/components/ui/button";
import { IconArrowLeft, IconClock, IconDownload, IconExternal, IconEye, IconMenu, IconTrash, IconUpload } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { AiTools } from "./use-ai-tools";

type Props = {
  /** Nothing yet for a post that was never saved. */
  id: string | undefined;
  dirty: boolean;
  pending: boolean;
  shareToken: string | null;
  /** There is no text for the AI or the heading fix to work on. */
  empty: boolean;
  ai: AiTools;
  aiEnabled: boolean;
  aiHint?: string;
  aiLeft: number | null;
  aiLimit: number | null;
  onSave: () => void;
  onImport: () => void;
  onHistory: () => void;
  onDelete: () => void;
};

/** The row above the editor: back, whether it is saved, the undo buttons, the menus and Save. */
export function EditorBar({ id, dirty, pending, shareToken, empty, ai, aiEnabled, aiHint, aiLeft, aiLimit, onSave, onImport, onHistory, onDelete }: Props) {
  // Stays in view while the page scrolls: Save is never out of reach. Below the top bar on a phone, at the top on a wide screen.
  return (
    <div className="sticky top-16 z-10 -mx-4 flex flex-wrap items-center gap-1.5 border-b border-border-subtle bg-surface/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:gap-2 sm:px-6 lg:top-0 lg:mx-0 lg:px-0">
      <Link href="/admin" aria-label="Back to posts" className={buttonClass({ variant: "ghost", size: "sm" })}>
        <IconArrowLeft className="size-4" />
        <span className="hidden sm:inline">Posts</span>
      </Link>
      <span className={cn("mr-auto text-label", dirty ? "text-warning-fg" : "text-fg-muted")} role="status">
        {dirty ? "Unsaved changes" : id ? "Saved" : ""}
      </span>
      {ai.undoAi && (
        <Button type="button" variant="ghost" size="sm" onClick={ai.undoAi}>
          Undo AI
        </Button>
      )}
      {ai.undoHeadingFix && (
        <Button type="button" variant="ghost" size="sm" onClick={ai.undoHeadingFix}>
          Undo heading fix
        </Button>
      )}
      {id && (
        <Link href={`/admin/${id}/read`} prefetch={false} target="_blank" rel="noopener noreferrer" title="Opens the saved version of this post" className={buttonClass({ variant: "secondary", size: "sm" })}>
          <IconEye className="size-4" />
          <span className="sr-only sm:not-sr-only">Read</span>
        </Link>
      )}
      <ActionMenu
        label="AI tools"
        trigger={
          <>
            <IconSparkle className="size-4" /> AI
          </>
        }
      >
        {(run) => (
          <>
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              disabled={!aiEnabled || empty}
              onClick={run(ai.restructure.show)}
            >
              <IconSparkle className="size-4" /> Restructure with AI
            </button>
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              disabled={!aiEnabled || empty}
              onClick={run(ai.suggest.show)}
            >
              <IconSparkle className="size-4" /> Suggest details
            </button>
            {id && (
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                disabled={!aiEnabled}
                onClick={run(ai.quiz.show)}
              >
                <IconSparkle className="size-4" /> Quiz me
              </button>
            )}
            {/* Why the items are off, or what is left, said in words: a tooltip is out of reach on a touch screen. */}
            <div className="space-y-0.5 px-2.5 py-1.5">
              <p className="text-label text-fg-muted">
                {!aiEnabled ? (aiHint ?? "AI is not available") : empty ? "Write or paste some text first." : "They work on the text in the editor."}
              </p>
              {aiEnabled && <AiLeft left={aiLeft} limit={aiLimit} />}
            </div>
          </>
        )}
      </ActionMenu>
      <ActionMenu label="More actions" trigger={<IconMore />}>
        {(run) => (
          <>
            <button type="button" role="menuitem" className={menuItem} onClick={run(onImport)}>
              <IconUpload className="size-4" /> Import .md file
            </button>
            <button type="button" role="menuitem" className={menuItem} disabled={empty} onClick={run(ai.headings.show)}>
              <IconMenu className="size-4" /> Fix heading levels
            </button>
            {id && (
              <>
                <button type="button" role="menuitem" className={menuItem} onClick={run(onHistory)}>
                  <IconClock className="size-4" /> History
                </button>
                <a role="menuitem" href={`/admin/export?id=${id}`} className={menuItem} onClick={run()}>
                  <IconDownload className="size-4" /> Download .md
                </a>
                {shareToken && (
                  <Link role="menuitem" href={`/p/${shareToken}`} target="_blank" rel="noopener noreferrer" className={menuItem} onClick={run()}>
                    <IconExternal className="size-4" /> Open shared page
                  </Link>
                )}
                <div role="separator" className="my-1 h-px bg-border" />
                <button type="button" role="menuitem" className={cn(menuItem, "text-danger-fg! hover:bg-danger-subtle")} onClick={run(onDelete)}>
                  <IconTrash className="size-4" /> Delete post
                </button>
              </>
            )}
          </>
        )}
      </ActionMenu>
      <Button type="button" size="sm" onClick={onSave} disabled={pending} title="Save (Ctrl+S)">
        {pending ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}
