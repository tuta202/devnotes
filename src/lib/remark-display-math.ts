/**
 * remark-math treats $$…$$ as a block only when the $$ sit on their own lines. Pasted answers (from an AI, from a textbook) often
 * write it on one line, or inside a list item, and then it is parsed as inline math and drawn small. This plugin marks every
 * formula that was written with $$ as a display formula, so it is drawn centred and large wherever it appears. $…$ stays inline.
 */
type Node = { type: string; position?: { start: { offset?: number } }; data?: { hProperties?: { className?: string[] } }; children?: Node[] };

function mark(node: Node, source: string) {
  if (node.type === "inlineMath") {
    const at = node.position?.start.offset;
    if (at !== undefined && source.startsWith("$$", at)) {
      node.data = { ...node.data, hProperties: { ...node.data?.hProperties, className: ["language-math", "math-display"] } };
    }
  }
  for (const child of node.children ?? []) mark(child, source);
}

export function remarkDisplayMath() {
  return (tree: Node, file: { value: unknown }) => {
    if (typeof file.value === "string") mark(tree, file.value);
  };
}
