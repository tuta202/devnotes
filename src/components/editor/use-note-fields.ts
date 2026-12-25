"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { fieldsKey, type DraftFields } from "@/lib/note-draft";
import { slugify } from "@/lib/text";
import { useNoteDraft } from "./use-note-draft";

export type EditorInitial = {
  id: string;
  title: string;
  slug: string;
  content_md: string;
  /** The secret of the share link, when the post is shared. */
  share_token: string | null;
  tags: string[];
  series: string;
  series_order: number | null;
};

const fieldsOf = (initial?: EditorInitial): DraftFields => ({
  title: initial?.title ?? "",
  slug: initial?.slug ?? "",
  tags: (initial?.tags ?? []).join(", "),
  content: initial?.content_md ?? "",
  series: initial?.series ?? "",
  order: initial?.series_order == null ? "" : String(initial.series_order),
});

/** What the person writes (title, tags, text…), whether it differs from what is saved, and the copy kept in the browser meanwhile. */
export function useNoteFields(initial?: EditorInitial) {
  const { toast } = useToast();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [tags, setTags] = useState((initial?.tags ?? []).join(", "));
  const [content, setContent] = useState(initial?.content_md ?? "");
  const [series, setSeries] = useState(initial?.series ?? "");
  const [seriesOrder, setSeriesOrder] = useState(initial?.series_order == null ? "" : String(initial.series_order));

  const [saved, setSaved] = useState(() => fieldsKey(fieldsOf(initial)));
  const current: DraftFields = { title, slug, tags, content, series, order: seriesOrder };
  const dirty = fieldsKey(current) !== saved;

  const initialFields = useMemo(() => fieldsOf(initial), [initial]);
  const draft = useNoteDraft({ noteId: initial?.id, initial: initialFields, fields: current, dirty });

  function restoreDraft() {
    const f = draft.take();
    if (!f) return;
    setTitle(f.title);
    setSlug(f.slug);
    setSlugTouched(true);
    setTags(f.tags);
    setContent(f.content);
    setSeries(f.series);
    setSeriesOrder(f.order);
    toast("Draft restored. Click Save to keep it.", "info");
  }

  function onTitle(v: string) {
    setTitle(v);
    if (!slugTouched) setSlug(slugify(v, 100));
  }

  /** These fields are now what the database holds. */
  const markSaved = (fields: DraftFields) => setSaved(fieldsKey(fields));

  return { title, setTitle, onTitle, slug, setSlug, slugTouched, setSlugTouched, tags, setTags, content, setContent, series, setSeries, seriesOrder, setSeriesOrder, current, dirty, markSaved, draft, restoreDraft };
}

export type NoteFields = ReturnType<typeof useNoteFields>;
