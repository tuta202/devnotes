/** Text only on the shared page: a visitor must not be handed the links of other posts. */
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
