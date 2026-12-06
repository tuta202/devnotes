import { parseTags, slugify } from "./text";

export type Imported = {
  title?: string;
  slug?: string;
  tags?: string[];
  excerpt?: string;
  status?: "private" | "unlisted";
  body: string;
};

const FRONTMATTER = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

function unquote(v: string): string {
  const s = v.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s) as string; // a double-quoted YAML string is a JSON string for the cases written by toMarkdownFile
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

/** The part of YAML that blog front matter uses: `key: value`, `key: [a, b]` and `key:` followed by `- item` lines. */
function parseYaml(block: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  let listKey: string | null = null;
  for (const line of block.split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line) ?? (listKey ? /^-\s+(.*)$/.exec(line) : null);
    if (item && listKey) {
      const list = out[listKey];
      if (Array.isArray(list)) list.push(unquote(item[1]));
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    const value = kv[2].trim();
    if (value === "") {
      out[key] = [];
      listKey = key;
      continue;
    }
    listKey = null;
    if (value.startsWith("[") && value.endsWith("]")) {
      out[key] = value.slice(1, -1).split(",").map(unquote).filter(Boolean);
    } else {
      out[key] = unquote(value);
    }
  }
  return out;
}

const asText = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(", ") : v)?.trim() || undefined;

/**
 * Reads a Markdown file that may start with a front matter block (--- … ---).
 * Understands title, slug, tags (or tag/categories), description (or excerpt/summary), draft and status.
 * Without a title in the front matter, a first "# Heading" line is used (and removed from the body).
 */
export function parseMarkdownFile(text: string): Imported {
  const normalized = text.replace(/\r\n/g, "\n");
  const match = FRONTMATTER.exec(normalized);
  let body = match ? normalized.slice(match[0].length) : normalized;
  const meta = match ? parseYaml(match[1]) : {};

  let title = asText(meta.title);
  if (!title) {
    const h1 = /^\s*#\s+(.+?)\s*#*\s*(?:\n|$)/.exec(body);
    if (h1) {
      title = h1[1].trim();
      body = body.slice(h1[0].length);
    }
  }

  const rawTags = meta.tags ?? meta.tag ?? meta.categories;
  const tags = rawTags ? parseTags(rawTags) : undefined;
  const slugSource = asText(meta.slug);
  const status = (() => {
    const s = asText(meta.status)?.toLowerCase();
    // Nothing is published to the world here: a file from a blog ("published", "draft: false") comes in private, and is shared by choice later.
    if (s === "private" || s === "unlisted") return s;
    if (s === "published") return "private" as const;
    const draft = asText(meta.draft)?.toLowerCase();
    if (draft === "true" || draft === "false") return "private" as const;
    return undefined;
  })();

  return {
    title,
    slug: slugSource ? slugify(slugSource, 100) || undefined : undefined,
    tags: tags && tags.length > 0 ? tags : undefined,
    excerpt: asText(meta.description ?? meta.excerpt ?? meta.summary),
    status,
    body: body.replace(/^\n+/, ""),
  };
}

export function hasFrontmatter(text: string) {
  return FRONTMATTER.test(text);
}

export type ExportableNote = {
  title: string;
  slug: string;
  tags: string[];
  excerpt: string;
  status: "private" | "unlisted";
  content_md: string;
};

/** A note as a .md file with front matter, readable by parseMarkdownFile (and by Hugo, Astro, Obsidian, …). */
export function toMarkdownFile(n: ExportableNote): string {
  const lines = ["---", `title: ${JSON.stringify(n.title)}`, `slug: ${n.slug}`];
  if (n.tags.length > 0) lines.push(`tags: [${n.tags.join(", ")}]`);
  if (n.excerpt) lines.push(`description: ${JSON.stringify(n.excerpt)}`);
  lines.push(`status: ${n.status}`);
  lines.push("---", "");
  return `${lines.join("\n")}\n${n.content_md.replace(/^\n+/, "").replace(/\s*$/, "\n")}`;
}
