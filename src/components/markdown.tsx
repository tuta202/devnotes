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
          [rehypeShiki, { themes: { light: "github-light", dark: "github-dark" }, defaultColor: false, fallbackLanguage: "text" }],
          rehypeCodeBlocksAfter,
        ]}
        components={markdownComponents}
      >
        {children}
      </MarkdownAsync>
    </div>
  );
}
