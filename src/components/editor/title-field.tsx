"use client";

import type { Ref } from "react";
import { cn } from "@/lib/cn";

/** The title field and the hidden copy that sizes it are set in the same type. */
const titleText = "w-full min-w-0 wrap-anywhere border-b-2 border-transparent pb-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl";

/** The post's title; `error` says why a save was refused. */
export function TitleField({ value, error, inputRef, onChange }: { value: string; error: string | null; inputRef: Ref<HTMLTextAreaElement>; onChange: (value: string) => void }) {
  return (
    <div>
      <label htmlFor="note-title" className="sr-only">
        Title
      </label>
      {/* The hidden copy under the field gives the row its height, so a long title wraps instead of running out of sight. */}
      <div className="grid *:[grid-area:1/1]">
        <textarea
          id="note-title"
          ref={inputRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, " "))}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          placeholder="Post title"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "note-title-error" : undefined}
          maxLength={200}
          className={cn(titleText, "h-full resize-none overflow-hidden bg-transparent text-fg placeholder:text-fg-subtle focus-visible:border-border focus-visible:outline-none aria-[invalid=true]:border-danger")}
        />
        <div aria-hidden className={cn(titleText, "invisible whitespace-pre-wrap")}>
          {value}{" "}
        </div>
      </div>
      {error && (
        <p id="note-title-error" role="alert" className="text-meta text-danger-fg">
          {error}
        </p>
      )}
    </div>
  );
}
