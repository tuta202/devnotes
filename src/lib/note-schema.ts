import { z } from "zod";
import { SLUG_RE, MAX_TAGS, MAX_TAG_LENGTH } from "./text";

export const NOTE_STATUSES = ["private", "unlisted", "published"] as const;
export type NoteStatus = (typeof NOTE_STATUSES)[number];

export const STATUS_LABEL: Record<NoteStatus, string> = {
  private: "Riêng tư",
  unlisted: "Chỉ ai có link",
  published: "Công khai",
};

export const noteInputSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Nhập tiêu đề.").max(200, "Tiêu đề tối đa 200 ký tự."),
  slug: z
    .string()
    .trim()
    .min(1, "Nhập đường dẫn (slug).")
    .max(100, "Slug tối đa 100 ký tự.")
    .regex(SLUG_RE, "Slug chỉ gồm chữ thường, số và dấu gạch ngang."),
  content_md: z.string().max(200000, "Nội dung tối đa 200.000 ký tự."),
  excerpt: z.string().trim().max(500, "Tóm tắt tối đa 500 ký tự."),
  status: z.enum(NOTE_STATUSES),
  tags: z.array(z.string().min(1).max(MAX_TAG_LENGTH)).max(MAX_TAGS, `Tối đa ${MAX_TAGS} tag.`),
  /** Name of the series the note belongs to; empty = none. */
  series: z.string().trim().max(100, "Tên series tối đa 100 ký tự."),
  /** Position in the series; null = put it last. */
  series_order: z.number().int("Thứ tự phải là số nguyên.").min(0, "Thứ tự từ 0 trở lên.").max(9999, "Thứ tự tối đa 9999.").nullable(),
});

export type NoteInput = z.infer<typeof noteInputSchema>;
