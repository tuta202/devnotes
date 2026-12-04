/** What can follow the language of a fenced code block: ```ts title="app/page.tsx" {2,5-7} */
export type CodeMeta = { title: string | null; lines: number[] };

/** Upper bound on highlighted lines, so a typo such as {1-99999999} cannot make a page slow. */
const MAX_LINES = 2000;

export function parseCodeMeta(meta: string | null | undefined): CodeMeta {
  if (!meta) return { title: null, lines: [] };
  let title: string | null = null;
  const quoted = /\btitle=(?:"([^"]*)"|'([^']*)')/.exec(meta);
  if (quoted) title = (quoted[1] ?? quoted[2]).trim() || null;
  const rest = quoted ? meta.replace(quoted[0], " ") : meta;

  const lines = new Set<number>();
  const braces = /\{([^{}]*)\}/.exec(rest);
  if (braces) {
    for (const part of braces[1].split(",")) {
      const m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part);
      if (!m) continue;
      const from = Number(m[1]);
      const to = m[2] ? Number(m[2]) : from;
      if (from < 1 || to < from) continue;
      for (let n = from; n <= to && lines.size < MAX_LINES; n++) lines.add(n);
    }
  }
  return { title, lines: [...lines].sort((a, b) => a - b) };
}
