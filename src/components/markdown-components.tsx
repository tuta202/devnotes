import type { Components } from "react-markdown";
import { CopyButton } from "@/components/copy-button";

type HastNode = { type: string; value?: string; children?: HastNode[] };
const textOf = (n: HastNode): string => (n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(textOf).join(""));

/** Shared by the article page (server) and the editor preview (client). */
export const markdownComponents: Components = {
  a: ({ href, children, node: _node, ...props }) => {
    void _node;
    const external = typeof href === "string" && !href.startsWith("#") && !href.startsWith("/");
    return (
      <a href={href} {...props} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {children}
      </a>
    );
  },
  img: ({ src, alt }) =>
    typeof src !== "string" ? null : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ""} loading="lazy" className="h-auto max-w-full" />
    ),
  pre: ({ node, children, ...props }) => (
    <div className="group relative">
      <pre {...props}>{children}</pre>
      <CopyButton text={node ? textOf(node as unknown as HastNode).replace(/\n$/, "") : ""} />
    </div>
  ),
  table: ({ node: _node, children, ...props }) => {
    void _node;
    return (
      <div className="overflow-x-auto">
        <table {...props}>{children}</table>
      </div>
    );
  },
};
