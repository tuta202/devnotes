-- Local development only (supabase db reset). A welcome note so the home page is not empty.
insert into public.notes (slug, title, excerpt, status, tags, content_md) values (
  'welcome-to-devnotes',
  'Welcome to DevNotes',
  'Technical notes and posts, written in Markdown.',
  'published',
  array['devnotes', 'markdown'],
  $md$
DevNotes stores everything as **Markdown**. You can paste the contents of a `.md` file into the editor, or write directly.

## Highlighted code

```ts
type Note = { slug: string; title: string; tags: string[] };

export function byTag(notes: Note[], tag: string) {
  return notes.filter((n) => n.tags.includes(tag));
}
```

```bash
docker run --rm -p 8080:80 nginx:alpine
```

## Table

| Status | Who can see it |
|---|---|
| private | Only you |
| unlisted | Anyone with the link |
| published | Everyone |

## List

- Tag every post
- Full-text search
- Dark mode

> Write once, read anywhere.
$md$
);
