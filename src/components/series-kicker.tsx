
/**
 * "Part 2 of 5 · Learn Kubernetes", above the title of a post that belongs to a series. Text only on the shared page (a visitor must not be
 * handed the links of other posts); on your own reading page it links to the series box under the text.
 */
export function SeriesKicker({ title, position, count, href }: { title: string; position: number; count: number; href?: string }) {
  const text = `Part ${position} of ${count} · ${title}`;
  return (
    <p className="text-meta font-medium text-fg-muted">
      {href ? (
        <a href={href} className="hover:text-fg hover:underline">
          {text}
        </a>
      ) : (
        text
      )}
    </p>
  );
}
