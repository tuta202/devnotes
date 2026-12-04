import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownPreview } from "@/components/markdown-preview";

const html = (md: string) => renderToStaticMarkup(createElement(MarkdownPreview, null, md));

describe("formulas in Markdown", () => {
  it("renders $…$ inline", () => {
    const out = html("Lũy thừa của 2: $2^{10} = 1024$ nên gọn.");
    expect(out).toContain('class="katex"');
    expect(out).not.toContain("katex-display");
    expect(out).not.toContain("$2^{10}");
  });

  it("renders $$…$$ as a block", () => {
    const out = html("$$\\frac{256}{1024} = 0{,}25 \\text{ vCPU}$$");
    expect(out).toContain("katex-display");
    expect(out).toContain("vCPU");
  });

  it("renders a $$ formula inside a list item, as in a pasted answer", () => {
    const out = html("* **MiB** dùng cơ số 2:\n  $$1\\text{ MiB} = 1024 \\times 1024\\text{ bytes}$$");
    expect(out).toContain("katex-display");
    expect(out).not.toContain("$$");
  });

  it("shows a broken formula instead of failing", () => {
    const out = html("$\\frac{1}$ và $\\notacommand$");
    expect(out).toContain("katex");
  });

  it("leaves an escaped dollar sign and code alone", () => {
    expect(html("giá \\$5 và \\$10")).not.toContain("katex");
    const code = html("`$a$` và\n\n```\n$$x$$\n```");
    expect(code).not.toContain("katex");
    expect(code).toContain("$a$");
  });

  it("keeps tables, bold and code working next to formulas", () => {
    const out = html("| a | b |\n| - | - |\n| **x** | `y` |\n\n$k$");
    expect(out).toContain("<table>");
    expect(out).toContain("<strong>x</strong>");
    expect(out).toContain("<code>y</code>");
    expect(out).toContain("katex");
  });
});
