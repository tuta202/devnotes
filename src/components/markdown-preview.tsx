"use client";

import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { rehypeCodeBlocksBefore } from "@/lib/rehype-code-blocks";
import { remarkCallouts } from "@/lib/remark-callouts";
import { remarkDisplayMath } from "@/lib/remark-display-math";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/cn";
import { markdownComponents } from "@/components/markdown-components";
import { PROSE } from "@/components/prose";

/** Live preview in the editor: same Markdown rules as the article page (formulas, callouts, diagrams, code titles), without the code colours and line highlights. */
export function MarkdownPreview({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn(PROSE, className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath, remarkDisplayMath, remarkCallouts]} rehypePlugins={[rehypeSlug, [rehypeKatex, { throwOnError: false, strict: false }], rehypeCodeBlocksBefore]} components={markdownComponents}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
