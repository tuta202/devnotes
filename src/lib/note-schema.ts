import { z } from "zod";
import { SLUG_RE, MAX_TAGS, MAX_TAG_LENGTH } from "./text";

/**
 * A note is private, or shared by its link (unlisted). Nothing is published to the world; the database refuses it too.
 * Saving a note never changes this: sharing has its own actions (shareNote, stopSharing, renewShareLink).
 */
export const NOTE_STATUSES = ["private", "unlisted"] as const;
export type NoteStatus = (typeof NOTE_STATUSES)[number];

export const STATUS_LABEL: Record<NoteStatus, string> = {
  private: "Private",
  unlisted: "Anyone with the link",
};

export const noteInputSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Enter a title.").max(200, "Title can be at most 200 characters."),
  slug: z
    .string()
    .trim()
    .min(1, "Enter a slug.")
    .max(100, "Slug can be at most 100 characters.")
    .regex(SLUG_RE, "Slug may only contain lowercase letters, digits and hyphens."),
  content_md: z.string().max(200000, "Content can be at most 200,000 characters."),
  excerpt: z.string().trim().max(500, "Summary can be at most 500 characters."),
  tags: z.array(z.string().min(1).max(MAX_TAG_LENGTH)).max(MAX_TAGS, `Up to ${MAX_TAGS} tags.`),
  /** Name of the series the note belongs to; empty = none. */
  series: z.string().trim().max(100, "Series name can be at most 100 characters."),
  /** Position in the series; null = put it last. */
  series_order: z.number().int("Order must be a whole number.").min(0, "Order must be 0 or more.").max(9999, "Order can be at most 9999.").nullable(),
});

export type NoteInput = z.infer<typeof noteInputSchema>;
