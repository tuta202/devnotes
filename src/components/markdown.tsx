import type { ReactElement } from "react";
import { MarkdownAsync } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeShiki from "@shikijs/rehype";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { rehypeCodeBlocksAfter, rehypeCodeBlocksBefore } from "@/lib/rehype-code-blocks";
import { remarkCallouts } from "@/lib/remark-callouts";
import { remarkDisplayMath } from "@/lib/remark-display-math";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/cn";
import { markdownComponents } from "@/components/markdown-components";
import { PROSE } from "@/components/prose";
import { weightedCache } from "@/lib/weighted-cache";

/** Formulas: $…$ inline and $$…$$ as a block. A broken formula shows as red source text instead of failing the page. */
const KATEX = { throwOnError: false, strict: false } as const;

/**
 * Without `langs` the plugin loads all 200+ grammars on the first render of every server process (about 4.7 s, even for a note with no code,
 * and a cold serverless instance pays it again). `lazy` loads a grammar only when a note has a block in that language; an unknown one still
 * falls back to plain text. The HTML is the same.
 */
export const SHIKI = { themes: { light: "github-light", dark: "github-dark" }, defaultColor: false, fallbackLanguage: "text", langs: [], lazy: true } as const;

/**
 * A long post takes seconds to turn into elements, so what a text became is kept and given again for the same text. The elements depend
 * on the text alone (nothing about who asks goes into them). The limit is in characters of source; the elements take far more memory
 * than that, from some 15 times it for prose to 600 times for a text full of formulas. A server that has just started has none.
 */
const rendered = weightedCache<Promise<ReactElement>>(250_000);

function render(source: string): Promise<ReactElement> {
  const kept = rendered.get(source);
  if (kept) return kept;
  const tree = MarkdownAsync({
    children: source,
    remarkPlugins: [remarkGfm, remarkMath, remarkDisplayMath, remarkCallouts],
    rehypePlugins: [rehypeSlug, [rehypeKatex, KATEX], rehypeCodeBlocksBefore, [rehypeShiki, SHIKI], rehypeCodeBlocksAfter],
    components: markdownComponents,
  });
  rendered.set(source, tree, source.length);
  tree.catch(() => rendered.delete(source)); // a failure is not kept
  return tree;
}

/**
 * Renders a note's Markdown on the server. Raw HTML inside the Markdown is not rendered (no rehype-raw), and
 * javascript: links are dropped by react-markdown, so note content cannot run scripts.
 */
export async function Markdown({ children, className }: { children: string; className?: string }) {
  return <div className={cn(PROSE, className)}>{await render(children)}</div>;
}
