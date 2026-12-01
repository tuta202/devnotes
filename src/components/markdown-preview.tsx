"use client";

import ReactMarkdown from "react-markdown";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";
import { markdownComponents } from "@/components/markdown-components";
import { PROSE } from "@/components/prose";

/** Live preview in the editor: same Markdown rules as the article page, without the code colours. */
export function MarkdownPreview({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn(PROSE, className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSlug]} components={markdownComponents}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
