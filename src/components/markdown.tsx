import { MarkdownAsync } from "react-markdown";
import rehypeShiki from "@shikijs/rehype";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";
import { markdownComponents } from "@/components/markdown-components";
import { PROSE } from "@/components/prose";

/**
 * Renders a note's Markdown on the server. Raw HTML inside the Markdown is not rendered (no rehype-raw), and
 * javascript: links are dropped by react-markdown, so note content cannot run scripts.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn(PROSE, className)}>
      <MarkdownAsync
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          rehypeSlug,
          [rehypeShiki, { themes: { light: "github-light", dark: "github-dark" }, defaultColor: false, fallbackLanguage: "text" }],
        ]}
        components={markdownComponents}
      >
        {children}
      </MarkdownAsync>
    </div>
  );
}
