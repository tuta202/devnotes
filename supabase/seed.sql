-- Local development only (supabase db reset). A welcome note so the home page is not empty.
insert into public.notes (slug, title, excerpt, status, tags, content_md) values (
  'chao-mung-den-voi-devnotes',
  'Chào mừng đến với DevNotes',
  'Ghi chú và bài viết kỹ thuật, viết bằng Markdown.',
  'published',
  array['devnotes', 'markdown'],
  $md$
DevNotes lưu mọi thứ dưới dạng **Markdown**. Bạn có thể dán nội dung từ file `.md` vào trình soạn thảo, hoặc viết trực tiếp.

## Code có tô màu

```ts
type Note = { slug: string; title: string; tags: string[] };

export function byTag(notes: Note[], tag: string) {
  return notes.filter((n) => n.tags.includes(tag));
}
```

```bash
docker run --rm -p 8080:80 nginx:alpine
```

## Bảng

| Trạng thái | Ai xem được |
|---|---|
| private | Chỉ bạn |
| unlisted | Ai có link |
| published | Mọi người |

## Danh sách

- Gắn tag cho từng bài
- Tìm kiếm toàn văn
- Dark mode

> Viết một lần, đọc ở mọi nơi.
$md$
);
