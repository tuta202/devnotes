"use client";

import { useRef } from "react";
import { IconImage } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { IMAGE_TYPES } from "@/lib/images";
import type { ToolId } from "./use-markdown-editing";

const TOOLS: { id: ToolId; label: string; title: string; className?: string }[] = [
  { id: "h2", label: "H2", title: "Large heading" },
  { id: "h3", label: "H3", title: "Small heading" },
  { id: "bold", label: "B", title: "Bold (Ctrl+B)", className: "font-bold" },
  { id: "italic", label: "I", title: "Italic (Ctrl+I)", className: "italic" },
  { id: "code", label: "`code`", title: "Inline code", className: "font-mono" },
  { id: "block", label: "{ }", title: "Code block", className: "font-mono" },
  { id: "link", label: "Link", title: "Insert link (Ctrl+K)" },
  { id: "wiki", label: "[[ ]]", title: "Link to another post on this blog", className: "font-mono" },
  { id: "list", label: "• List", title: "List" },
  { id: "task", label: "☑ Tasks", title: "Task list" },
  { id: "quote", label: "❝ Quote", title: "Quote" },
  { id: "callout", label: "Callout", title: "Callout box: Note, Tip, Important, Warning or Caution" },
  { id: "table", label: "Table", title: "Table" },
  { id: "diagram", label: "Diagram", title: "Diagram (Mermaid)" },
];

/** Formatting buttons, the image button and, on a phone, the Write / Preview tabs. The buttons keep the selection in the textarea. */
export function FormatToolbar({
  onTool,
  onImages,
  uploading,
  tab,
  onTab,
}: {
  onTool: (id: ToolId) => void;
  onImages: (files: File[]) => void;
  uploading: number;
  tab: "write" | "preview";
  onTab: (tab: "write" | "preview") => void;
}) {
  const imageRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-2">
      {/* One row that scrolls sideways on a phone, so the tools do not push the text down the screen. */}
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none]! lg:flex-wrap lg:overflow-visible lg:[mask-image:none]" role="toolbar" aria-label="Markdown formatting">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          title={t.title}
          aria-label={t.title}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onTool(t.id)}
          className={cn("h-8 min-w-8 shrink-0 whitespace-nowrap rounded-md px-2 text-label font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg pointer-coarse:h-10 pointer-coarse:min-w-10", t.className)}
        >
          {t.label}
        </button>
      ))}
      <input
        ref={imageRef}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        multiple
        hidden
        onChange={(e) => {
          onImages(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <button
        type="button"
        title="Insert image (or paste or drag it into the editor)"
        aria-label="Insert image"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => imageRef.current?.click()}
        className="flex h-8 shrink-0 items-center gap-1 rounded-md px-2 pointer-coarse:h-10 text-label font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
      >
        <IconImage className="size-4" /> Image
      </button>
      {uploading > 0 && (
        <span role="status" className="px-2 text-label text-fg-muted">
          Uploading {uploading} image…
        </span>
      )}
      </div>
      <div className="flex shrink-0 gap-1 rounded-lg bg-surface-2 p-0.5 lg:hidden" role="tablist">
        {(["write", "preview"] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            type="button"
            onClick={() => onTab(k)}
            className={cn("h-7 rounded-md px-3 text-label font-medium", tab === k ? "bg-surface text-fg shadow-sm" : "text-fg-muted")}
          >
            {k === "write" ? "Write" : "Preview"}
          </button>
        ))}
      </div>
    </div>
  );
}

export function WikiSuggestions({ matches, row, onPick }: { matches: { slug: string; title: string }[]; row: number; onPick: (note: { slug: string; title: string }) => void }) {
  return (
    <ul role="listbox" aria-label="Link to a post" className="absolute bottom-10 left-3 z-20 w-72 max-w-[calc(100%-1.5rem)] overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-lg">
      {matches.map((n, i) => (
        <li key={n.slug} role="option" aria-selected={i === row}>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(n)}
            className={cn("block w-full truncate rounded-lg px-2.5 py-2 text-left text-meta", i === row ? "bg-surface-2 font-medium text-fg" : "text-fg-muted hover:bg-surface-2")}
          >
            {n.title}
          </button>
        </li>
      ))}
      <li aria-hidden className="px-2.5 pb-1 pt-1.5 text-label text-fg-subtle">
        ↑ ↓ choose · Enter insert · Esc close
      </li>
    </ul>
  );
}
