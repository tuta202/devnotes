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

/** Formulas: $…$ inline and $$…$$ as a block. A broken formula shows as red source text instead of failing the page. */
const KATEX = { throwOnError: false, strict: false } as const;

/**
 * Without `langs` the plugin loads all 200+ grammars on the first render of every server process (about 4.7 s, even for a note with no code,
 * and a cold serverless instance pays it again). `lazy` loads a grammar only when a note has a block in that language; an unknown one still
 * falls back to plain text. The HTML is the same.
 */
export const SHIKI = { themes: { light: "github-light", dark: "github-dark" }, defaultColor: false, fallbackLanguage: "text", langs: [], lazy: true } as const;

/**
 * Renders a note's Markdown on the server. Raw HTML inside the Markdown is not rendered (no rehype-raw), and
 * javascript: links are dropped by react-markdown, so note content cannot run scripts.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn(PROSE, className)}>
      <MarkdownAsync
        remarkPlugins={[remarkGfm, remarkMath, remarkDisplayMath, remarkCallouts]}
        rehypePlugins={[
          rehypeSlug,
          [rehypeKatex, KATEX],
          rehypeCodeBlocksBefore,
          [rehypeShiki, SHIKI],
          rehypeCodeBlocksAfter,
        ]}
        components={markdownComponents}
      >
        {children}
      </MarkdownAsync>
    </div>
  );
}
