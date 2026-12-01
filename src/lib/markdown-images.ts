import { outsideCode } from "./markdown-code";

const IMAGE = /!\[([^\]]*)\]\(\s*(<[^>]+>|[^)\s]+)((?:\s+"[^"]*")?)\s*\)/g;
const REMOTE = /^([a-z][a-z0-9+.-]*:|\/\/|#|\/)/i;

const clean = (raw: string) => (raw.startsWith("<") ? raw.slice(1, -1) : raw);

/** Paths of images that point to files next to the .md file (not http(s), data:, or absolute paths), decoded (%20 → space). */
export function findLocalImages(md: string): string[] {
  const found = new Set<string>();
  outsideCode(md, (text) => {
    for (const m of text.matchAll(IMAGE)) {
      const src = clean(m[2]);
      if (!REMOTE.test(src)) {
        try {
          found.add(decodeURI(src.split(/[?#]/)[0]));
        } catch {
          found.add(src.split(/[?#]/)[0]);
        }
      }
    }
    return text;
  });
  return [...found];
}

/** Replaces the address of every local image for which `urlFor(path)` returns a URL; the others are left as they were. */
export function rewriteLocalImages(md: string, urlFor: (path: string) => string | null | undefined): string {
  return outsideCode(md, (text) =>
    text.replace(IMAGE, (whole, alt: string, rawSrc: string, title: string) => {
      const src = clean(rawSrc);
      if (REMOTE.test(src)) return whole;
      let path = src.split(/[?#]/)[0];
      try {
        path = decodeURI(path);
      } catch {
        /* keep as written */
      }
      const url = urlFor(path);
      return url ? `![${alt}](${url}${title})` : whole;
    }),
  );
}
