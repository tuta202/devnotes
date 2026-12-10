import rehypeShiki from "@shikijs/rehype";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownAsync } from "react-markdown";
import { describe, expect, it } from "vitest";
import { SHIKI } from "@/components/markdown";

const html = async (md: string) => renderToStaticMarkup(await MarkdownAsync({ children: md, rehypePlugins: [[rehypeShiki, SHIKI]] }));

describe("code highlighting (grammars load only when a note uses them)", () => {
  it("colours a block of a language nobody asked for in advance, and knows its aliases", async () => {
    const ts = await html("```ts\nconst a: number = 1\n```");
    expect(ts).toContain("shiki");
    expect(ts).toContain("--shiki-light");
    expect(await html("```sh\nnpm i\n```")).toContain("--shiki-light");
    expect(await html("```yml\na: 1\n```")).toContain("--shiki-light");
  });

  it("shows an unknown language, and a block with no language, as plain text instead of failing", async () => {
    const odd = await html("```nonsense\nwhat\n```");
    expect(odd).toContain("what");
    expect(odd).toContain("<pre");
    expect(await html("```\nno lang\n```")).toContain("no lang");
  });

  it("renders a note with no code at all", async () => {
    expect(await html("# Hi\n\nJust `inline` text.")).toContain("<h1>Hi</h1>");
  });
});
