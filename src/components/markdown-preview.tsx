"use client";

import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { remarkDisplayMath } from "@/lib/remark-display-math";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/cn";
import { markdownComponents } from "@/components/markdown-components";
import { PROSE } from "@/components/prose";

/** Live preview in the editor: same Markdown rules as the article page (formulas included), without the code colours. */
export function MarkdownPreview({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn(PROSE, className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath, remarkDisplayMath]} rehypePlugins={[rehypeSlug, [rehypeKatex, { throwOnError: false, strict: false }]]} components={markdownComponents}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
