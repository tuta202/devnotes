"use client";

import { ReviewToggle } from "@/components/review-toggle";
import { SharePanel } from "@/components/share-panel";
import { IconChevronRight } from "@/components/ui/icons";
import { Field, Input } from "@/components/ui/input";
import { parseTags } from "@/lib/text";
import type { NoteFields } from "./use-note-fields";

type Props = {
  id: string | undefined;
  fields: NoteFields;
  seriesTitles: string[];
  shareToken: string | null;
  onShareToken: (token: string | null) => void;
  reviewDueOn: string | null;
  open: boolean;
  onOpen: (open: boolean) => void;
  slugOpen: boolean;
  onSlugOpen: (open: boolean) => void;
};

/**
 * Tags, series, sharing and the name for [[links]], folded under the title.
 * A native <details>: the fields stay mounted while folded, so what was typed or switched in them is kept.
 */
export function NoteDetails({ id, fields, seriesTitles, shareToken, onShareToken, reviewDueOn, open, onOpen, slugOpen, onSlugOpen }: Props) {
  const { tags, series, seriesOrder, slug } = fields;
  const tagList = parseTags(tags);
  const summary = [
    tagList.length > 0 ? tagList.map((t) => `#${t}`).join(" ") : "No tags",
    series.trim() ? `${series.trim()}${seriesOrder.trim() ? ` #${seriesOrder.trim()}` : ""}` : "No series",
    shareToken ? "Shared with a link" : "Private",
  ].join(" · ");

  return (
    <details open={open} onToggle={(e) => onOpen(e.currentTarget.open)} className="group rounded-xl border border-border">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 text-meta [&::-webkit-details-marker]:hidden">
        <IconChevronRight className="size-4 shrink-0 text-fg-muted transition-transform group-open:rotate-90" />
        <span className="shrink-0 font-semibold text-fg">Details</span>
        <span className="min-w-0 truncate text-fg-muted">{summary}</span>
      </summary>
      <div className="space-y-4 border-t border-border p-4">
        <Field label="Tag" hint="Separate with commas, up to 10.">
          <Input value={tags} onChange={(e) => fields.setTags(e.target.value)} placeholder="docker, linux, devops" spellCheck={false} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Series (optional)" hint="Group posts into a sequence, for example “Learn Kubernetes from 0”." className="sm:col-span-2">
            <Input value={series} onChange={(e) => fields.setSeries(e.target.value)} list="series-titles" maxLength={100} placeholder="Leave empty if the post is not part of a series" />
            <datalist id="series-titles">
              {seriesTitles.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
          <Field label="Order in series" hint="Leave empty to put it last in the series.">
            <Input type="number" inputMode="numeric" min={0} max={9999} step={1} value={seriesOrder} onChange={(e) => fields.setSeriesOrder(e.target.value)} disabled={!series.trim()} className="no-spin" />
          </Field>
        </div>
        <SharePanel noteId={id} token={shareToken} onToken={onShareToken} />
        <ReviewToggle noteId={id} initialDueOn={reviewDueOn} />
        <details open={slugOpen} onToggle={(e) => onSlugOpen(e.currentTarget.open)} className="rounded-xl border border-border px-4 py-3">
          <summary className="cursor-pointer py-1.5 text-meta font-medium text-fg-muted hover:text-fg">
            Advanced: name for [[links]] <code className="ml-1 font-mono text-label text-fg">{slug || "(made from the title)"}</code>
          </summary>
          <div className="mt-3 max-w-xl">
            <Field label="Name (slug)" hint="Made from the title. It is what [[name]] links and file names use; it is not part of a share link, and changing it breaks [[links]] to this post that use the old name.">
              <Input
                value={slug}
                onChange={(e) => {
                  fields.setSlugTouched(true);
                  fields.setSlug(e.target.value.toLowerCase());
                }}
                maxLength={100}
                spellCheck={false}
                className="font-mono text-meta"
              />
            </Field>
          </div>
        </details>
      </div>
    </details>
  );
}
