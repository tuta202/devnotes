import { parseCodeMeta } from "@/lib/code-meta";

/**
 * Two small rehype plugins for fenced code blocks, around the Shiki step:
 *
 *   rehypeCodeBlocksBefore  (runs BEFORE Shiki, which throws the code element's meta away)
 *     - ```mermaid           becomes <figure data-mermaid="source">, drawn as a diagram in the browser
 *     - title="…" / {2,4-6}  wraps the <pre> in <figure data-code-title data-code-lines>; a block without them is left untouched
 *   rehypeCodeBlocksAfter   (runs AFTER Shiki) marks the highlighted lines (class "line-highlight") using the numbers kept above
 *
 * Without Shiki (the editor preview) only the first one is used: titles and diagrams show, lines are not coloured.
 */
type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; data?: { meta?: string }; children?: Node[] };

const textOf = (n: Node): string => (n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(textOf).join(""));
// Markdown's own elements keep classes in `className` (a list), Shiki's in `class` (a string): read both, write back where it was.
const classesOf = (n: Node): string[] => {
  const c = n.properties?.className ?? n.properties?.class;
  return Array.isArray(c) ? c.map(String) : typeof c === "string" ? c.split(/\s+/).filter(Boolean) : [];
};
const withClass = (n: Node, name: string): Record<string, unknown> =>
  "class" in (n.properties ?? {}) ? { ...n.properties, class: [...classesOf(n), name].join(" ") } : { ...n.properties, className: [...classesOf(n), name] };
const isEl = (n: Node, tag: string) => n.type === "element" && n.tagName === tag;

/** First descendant element with this tag (Shiki puts an extra "root" node between the wrapper and the <pre>). */
function findEl(node: Node, tag: string): Node | undefined {
  for (const c of node.children ?? []) {
    if (isEl(c, tag)) return c;
    const deeper = findEl(c, tag);
    if (deeper) return deeper;
  }
  return undefined;
}

function walk(node: Node, fn: (parent: Node, index: number) => void) {
  const kids = node.children;
  if (!kids) return;
  for (let i = 0; i < kids.length; i++) {
    fn(node, i);
    walk(kids[i], fn);
  }
}

export function rehypeCodeBlocksBefore() {
  return (tree: Node) => {
    walk(tree, (parent, i) => {
      const pre = parent.children![i];
      if (parent.properties && "dataCodeBlock" in parent.properties) return; // already wrapped: the walk now visits the <pre> inside the wrapper
      const code = isEl(pre, "pre") ? pre.children?.find((c) => isEl(c, "code")) : undefined;
      if (!code) return;

      if (classesOf(code).includes("language-mermaid")) {
        parent.children![i] = { type: "element", tagName: "figure", properties: { dataMermaid: textOf(code).replace(/\n$/, "") }, children: [] };
        return;
      }
      const { title, lines } = parseCodeMeta(code.data?.meta);
      if (!title && lines.length === 0) return;
      const properties: Record<string, unknown> = { dataCodeBlock: "" };
      if (title) properties.dataCodeTitle = title;
      if (lines.length > 0) properties.dataCodeLines = lines.join(",");
      parent.children![i] = { type: "element", tagName: "figure", properties, children: [pre] };
    });
  };
}

export function rehypeCodeBlocksAfter() {
  return (tree: Node) => {
    walk(tree, (parent, i) => {
      const figure = parent.children![i];
      const raw = isEl(figure, "figure") ? figure.properties?.dataCodeLines : undefined;
      if (typeof raw !== "string") return;
      const wanted = new Set(raw.split(",").map(Number));
      const pre = findEl(figure, "pre");
      const code = pre && findEl(pre, "code");
      if (!code) return;
      let line = 0;
      for (const span of code.children ?? []) {
        if (!isEl(span, "span") || !classesOf(span).includes("line")) continue;
        line += 1;
        if (wanted.has(line)) span.properties = withClass(span, "line-highlight");
      }
    });
  };
}
