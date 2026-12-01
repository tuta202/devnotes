-- Images used inside notes live in a public Storage bucket; a note only keeps the URL in its Markdown.
-- Only an admin can add, replace or delete files; anyone can read them (the bucket is public, so reads use the public URL).
-- SVG is left out on purpose: opened directly, an SVG file can run scripts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-images', 'note-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "admin uploads note images" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-images' and (select public.is_admin()));
create policy "admin replaces note images" on storage.objects for update to authenticated
  using (bucket_id = 'note-images' and (select public.is_admin()))
  with check (bucket_id = 'note-images' and (select public.is_admin()));
create policy "admin deletes note images" on storage.objects for delete to authenticated
  using (bucket_id = 'note-images' and (select public.is_admin()));
