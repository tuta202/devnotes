-- DevNotes is a personal notebook now (step 2 of "more than one person can use DevNotes"): nothing is published to the world any more.
-- A note is `private` (only its owner) or `unlisted` (anyone with the link can open it, nobody can list it: the way to share one note).
--
--   * every note that was `published` becomes `unlisted`: its link keeps working, it just stops being listed, searchable and in the feed
--     (and, being unlisted, it asks search engines not to index it)
--   * the database refuses `published` from now on (a check on notes), so no code path can make a note public again by mistake
--   * the policy that let everybody read published notes is gone, and `anon` no longer has any access to the table: the only door for a
--     visitor is get_public_note(slug), which now answers for unlisted notes only
--
-- Safe to apply BEFORE deploying the code: the code that is running keeps working (its public pages simply have nothing to list), and the
-- functions it calls still exist. The functions that only served the public pages are dropped by the NEXT migration, to apply AFTER the deploy.

-- 1. published -> unlisted, without stamping every note as edited just now.
alter table public.notes disable trigger notes_before_write;
update public.notes set status = 'unlisted' where status = 'published';
alter table public.notes enable trigger notes_before_write;

alter table public.notes add constraint notes_never_public check (status <> 'published');

-- 2. Nobody reads notes except their owner.
drop policy "published notes are public" on public.notes;
revoke select on public.notes from anon;

drop policy "owner inserts own notes" on public.notes;
drop policy "owner updates own notes" on public.notes;
create policy "owner inserts own notes" on public.notes for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owner updates own notes" on public.notes for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- 3. A shared link opens an unlisted note, and only that.
create or replace function public.get_public_note(p_slug text)
returns table (
  id uuid, slug text, title text, content_md text, excerpt text,
  status public.note_status, tags text[], published_at timestamptz, updated_at timestamptz,
  series_title text, series_slug text, series_order integer
)
language sql stable security definer set search_path = '' as $$
  select n.id, n.slug, n.title, n.content_md, n.excerpt, n.status, n.tags, n.published_at, n.updated_at,
         n.series_title, n.series_slug, n.series_order
  from public.notes n
  where n.slug = p_slug and n.status = 'unlisted';
$$;
