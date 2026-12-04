import type { Components } from "react-markdown";
import { CopyButton } from "@/components/copy-button";
import { HeadingAnchor } from "@/components/heading-anchor";
import { MermaidDiagram } from "@/components/mermaid-diagram";
import { ZoomImage } from "@/components/zoom-image";

type HastNode = { type: string; value?: string; children?: HastNode[] };
const textOf = (n: HastNode): string => (n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(textOf).join(""));

/** h2–h4 get a "#" link next to the text and leave room under the sticky header when jumped to. */
function heading(Tag: "h2" | "h3" | "h4"): NonNullable<Components[typeof Tag]> {
  return function Heading({ node: _node, id, children, ...props }) {
    void _node;
    return (
      <Tag id={id} {...props} className="group/heading scroll-mt-20">
        {children}
        {id && <HeadingAnchor id={id} />}
      </Tag>
    );
  };
}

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
  h2: heading("h2"),
  h3: heading("h3"),
  h4: heading("h4"),
  img: ({ src, alt }) => (typeof src !== "string" ? null : <ZoomImage src={src} alt={alt ?? ""} />),
  pre: ({ node, children, ...props }) => (
    <div className="group relative">
      <pre {...props}>{children}</pre>
      <CopyButton text={node ? textOf(node as unknown as HastNode).replace(/\n$/, "") : ""} />
    </div>
  ),
  // Made by rehype-code-blocks: a ```mermaid block (drawn as a diagram) or a code block with a title and/or highlighted lines.
  figure: ({ node: _node, children, ...props }) => {
    void _node;
    const attrs = props as Record<string, unknown>;
    if (typeof attrs["data-mermaid"] === "string") return <MermaidDiagram source={attrs["data-mermaid"]} />;
    const title = attrs["data-code-title"];
    return (
      <div className="code-figure">
        {typeof title === "string" && <div className="code-title">{title}</div>}
        {children}
      </div>
    );
  },
  table: ({ node: _node, children, ...props }) => {
    void _node;
    return (
      <div className="overflow-x-auto">
        <table {...props}>{children}</table>
      </div>
    );
  },
};
