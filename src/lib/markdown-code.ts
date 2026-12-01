/** Runs `fn` on the Markdown outside code (fenced blocks and `inline code`), so examples that show syntax are left alone. */
export function outsideCode(md: string, fn: (text: string) => string): string {
  return md
    .split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g)
    .map((part, i) => (i % 2 === 1 ? part : fn(part)))
    .join("");
}
