/** URL-safe slug: no accents (đ → d), lower case, words joined by "-". */
export function slugify(input: string, max = 80): string {
  return input
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 40;

/** One tag: lower case, no accents, spaces become "-", only a-z 0-9 + # . - are kept. */
export function normalizeTag(input: string): string {
  return input
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9+#.-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_TAG_LENGTH);
}

/** "docker, Linux  #web" → ["docker", "linux", "web"] (no empties, no duplicates, at most MAX_TAGS). A "#" inside a tag ("c#") is kept. */
export function parseTags(input: string | string[]): string[] {
  const parts = Array.isArray(input) ? input : [input];
  const out: string[] = [];
  for (const raw of parts) {
    for (const piece of raw.split(/[,\n]+|\s+(?=#)/)) {
      const tag = normalizeTag(piece);
      if (tag && !out.includes(tag)) out.push(tag);
    }
  }
  return out.slice(0, MAX_TAGS);
}

/** Markdown with the formatting removed, so it can be used as plain text (excerpt, word count). */
export function stripMarkdown(md: string): string {
  return md
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, " ")
    .replace(/[*_~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** About 200 characters of the note, cut at a word boundary. */
export function makeExcerpt(md: string, max = 200): string {
  const text = stripMarkdown(md);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:!?-]+$/, "")}…`;
}

/** Minutes to read at about 200 words a minute (code blocks are not counted). */
export function readingMinutes(md: string): number {
  const words = stripMarkdown(md).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

const DATE = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
export function formatDate(iso: string | null | undefined): string {
  return iso ? DATE.format(new Date(iso)) : "";
}
