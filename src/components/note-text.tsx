import { Fragment } from "react";
import { cn } from "@/lib/cn";
import { parseNote, type Inline } from "@/lib/note-markdown";

/** Elements only, never HTML: whatever a note holds is shown as text. */
function inline(parts: Inline[]) {
  return parts.map((p, i) => {
    switch (p.type) {
      case "text":
        return <Fragment key={i}>{p.text}</Fragment>;
      case "code":
        return (
          <code key={i} className="rounded bg-border-subtle px-1 font-mono text-[0.9em]">
            {p.text}
          </code>
        );
      case "strong":
        return (
          <strong key={i} className="font-semibold">
            {inline(p.children)}
          </strong>
        );
      case "em":
        return <em key={i}>{inline(p.children)}</em>;
      case "link":
        return (
          <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-fg underline underline-offset-2">
            {inline(p.children)}
          </a>
        );
    }
  });
}

/** A highlight note with its little Markdown (lib/note-markdown). */
export function NoteText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("space-y-1.5 break-words text-fg", className)}>
      {parseNote(text).map((b, i) => {
        if (b.type === "code") {
          return (
            <pre key={i} className="overflow-x-auto rounded-md bg-border-subtle p-2 font-mono text-label">
              <code>{b.text}</code>
            </pre>
          );
        }
        if (b.type === "heading") {
          return (
            <p key={i} className="font-semibold">
              {inline(b.text)}
            </p>
          );
        }
        if (b.type === "list") {
          const List = b.ordered ? "ol" : "ul";
          return (
            <List key={i} start={b.ordered ? b.start : undefined} className={cn("space-y-0.5 pl-5", b.ordered ? "list-decimal" : "list-disc")}>
              {b.items.map((item, j) => (
                <li key={j}>{inline(item)}</li>
              ))}
            </List>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {b.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
