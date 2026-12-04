import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownPreview } from "@/components/markdown-preview";
import { parseCodeMeta } from "@/lib/code-meta";
import { rehypeCodeBlocksAfter } from "@/lib/rehype-code-blocks";

const html = (md: string) => renderToStaticMarkup(createElement(MarkdownPreview, null, md));

describe("callouts", () => {
  it("turns > [!TIP] into a callout with its title", () => {
    const out = html("> [!TIP]\n> Use **ECS Exec** to debug.");
    expect(out).toContain('class="callout callout-tip"');
    expect(out).toContain('<p class="callout-title">Tip</p>');
    expect(out).toContain("<strong>ECS Exec</strong>");
    expect(out).not.toContain("[!TIP]");
    expect(out).not.toContain("<blockquote");
  });

  it("knows every kind, in any case, and takes an own title", () => {
    for (const k of ["note", "tip", "important", "warning", "caution"]) expect(html(`> [!${k.toUpperCase()}]\n> x`)).toContain(`callout-${k}`);
    expect(html("> [!note]\n> x")).toContain("callout-note");
    const out = html("> [!WARNING] Costs money\n> Delete the NAT gateway.");
    expect(out).toContain('<p class="callout-title">Costs money</p>');
    expect(out).toContain("Delete the NAT gateway.");
  });

  it("keeps several paragraphs and lists inside the box", () => {
    const out = html("> [!NOTE]\n> First.\n>\n> Second.\n>\n> - a\n> - b");
    expect(out).toContain("First.");
    expect(out).toContain("Second.");
    expect(out).toContain("<li>a</li>");
  });

  it("works with a marker that has no body, and leaves ordinary quotes and unknown kinds alone", () => {
    expect(html("> [!TIP]")).toContain("callout-tip");
    expect(html("> just a quote")).toContain("<blockquote>");
    expect(html("> [!JOKE]\n> x")).toContain("<blockquote>");
    expect(html("[!TIP] not in a quote")).not.toContain("callout");
  });
});

describe("code block meta", () => {
  it("reads a title and highlighted lines", () => {
    expect(parseCodeMeta('title="app/page.tsx" {2,4-6}')).toEqual({ title: "app/page.tsx", lines: [2, 4, 5, 6] });
    expect(parseCodeMeta("{3}")).toEqual({ title: null, lines: [3] });
    expect(parseCodeMeta("title='a b.ts'")).toEqual({ title: "a b.ts", lines: [] });
    expect(parseCodeMeta('{1} title="x"')).toEqual({ title: "x", lines: [1] });
  });
  it("ignores what it does not understand", () => {
    expect(parseCodeMeta(null)).toEqual({ title: null, lines: [] });
    expect(parseCodeMeta("")).toEqual({ title: null, lines: [] });
    expect(parseCodeMeta("{a,b,0,5-2}")).toEqual({ title: null, lines: [] });
    expect(parseCodeMeta('title=""')).toEqual({ title: null, lines: [] });
  });
  it("caps a runaway range", () => {
    expect(parseCodeMeta("{1-99999999}").lines.length).toBe(2000);
  });
});

describe("code blocks in the preview", () => {
  it("shows the title above the code", () => {
    const out = html('```ts title="app.ts" {1}\nconst a = 1;\n```');
    expect(out).toContain('class="code-title">app.ts<');
    expect(out).toContain("const a = 1;");
  });
  it("leaves a plain block exactly as before", () => {
    const out = html("```ts\nconst a = 1;\n```");
    expect(out).not.toContain("code-figure");
    expect(out).not.toContain("code-title");
  });
  it("hands a mermaid block to the diagram component (source stays readable until it is drawn)", () => {
    const out = html("```mermaid\ngraph TD\n  A --> B\n```");
    expect(out).toContain("A --&gt; B");
    expect(out).not.toContain("shiki");
  });
});

describe("rehypeCodeBlocksAfter", () => {
  it("also works on lines written the way Shiki writes them (class as a string)", () => {
    type S = { type: string; value?: string; tagName?: string; properties?: { class: string }; children?: S[] };
    const line = (n: number): S => ({ type: "element", tagName: "span", properties: { class: "line" }, children: [{ type: "text", value: `l${n}` }] });
    const code: S = { type: "element", tagName: "code", children: [line(1), { type: "text", value: "\n" }, line(2)] };
    // As Shiki leaves it: an extra root node between the wrapper and the <pre>.
    const tree = { type: "root", children: [{ type: "element", tagName: "figure", properties: { dataCodeLines: "2" }, children: [{ type: "root", children: [{ type: "element", tagName: "pre", children: [code] }] }] }] };
    rehypeCodeBlocksAfter()(tree);
    expect(code.children!.filter((c) => c.type === "element").map((c) => c.properties!.class)).toEqual(["line", "line line-highlight"]);
  });

  type N = { type: string; value?: string; tagName?: string; properties?: { className: string[] }; children?: N[] };
  const span = (n: number): N => ({ type: "element", tagName: "span", properties: { className: ["line"] }, children: [{ type: "text", value: `l${n}` }] });
  const text: N = { type: "text", value: "\n" };
  it("marks only the wanted lines of a block that kept its numbers", () => {
    const code: N = { type: "element", tagName: "code", children: [span(1), text, span(2), text, span(3)] };
    const tree = { type: "root", children: [{ type: "element", tagName: "figure", properties: { dataCodeLines: "1,3" }, children: [{ type: "element", tagName: "pre", children: [code] }] }] };
    rehypeCodeBlocksAfter()(tree);
    const classes = code.children!.filter((c) => c.type === "element").map((c) => c.properties!.className.join(" "));
    expect(classes).toEqual(["line line-highlight", "line", "line line-highlight"]);
  });
});
