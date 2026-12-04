/**
 * Callouts, written like GitHub and Obsidian do:
 *
 *   > [!TIP]
 *   > Text of the tip.
 *
 *   > [!WARNING] Own title
 *   > Text.
 *
 * Kinds: NOTE, TIP, IMPORTANT, WARNING, CAUTION (any case). A quote that does not start with one of them stays a normal quote.
 */
export const CALLOUT_KINDS = ["note", "tip", "important", "warning", "caution"] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];
export const CALLOUT_LABEL: Record<CalloutKind, string> = { note: "Note", tip: "Tip", important: "Important", warning: "Warning", caution: "Caution" };

type Node = { type: string; value?: string; data?: Record<string, unknown>; children?: Node[] };

const MARKER = new RegExp(`^\\[!(${CALLOUT_KINDS.join("|")})\\][ \\t]*`, "i");

function convert(quote: Node) {
  const para = quote.children?.[0];
  const text = para?.type === "paragraph" ? para.children?.[0] : undefined;
  if (!para || !text || text.type !== "text" || text.value === undefined) return;
  const m = MARKER.exec(text.value);
  if (!m) return;
  const kind = m[1].toLowerCase() as CalloutKind;

  // Rest of the marker's own line = custom title; what follows the first line break = start of the body.
  const afterMarker = text.value.slice(m[0].length);
  const nl = afterMarker.indexOf("\n");
  const customTitle = (nl === -1 ? afterMarker : afterMarker.slice(0, nl)).trim();
  const body = nl === -1 ? "" : afterMarker.slice(nl + 1);

  const title: Node = { type: "paragraph", data: { hProperties: { className: ["callout-title"] } }, children: [{ type: "text", value: customTitle || CALLOUT_LABEL[kind] }] };
  if (body) text.value = body;
  else para.children!.shift();
  const rest = para.children!.length > 0 ? [para] : [];
  quote.children = [title, ...rest, ...quote.children!.slice(1)];
  quote.data = { ...quote.data, hName: "div", hProperties: { className: ["callout", `callout-${kind}`], role: "note" } };
}

function walk(node: Node) {
  if (node.type === "blockquote") convert(node);
  for (const child of node.children ?? []) walk(child);
}

export function remarkCallouts() {
  return (tree: Node) => walk(tree);
}
