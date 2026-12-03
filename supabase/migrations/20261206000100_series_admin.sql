-- Series management (admin): see every post of a series, in any status, and put them in order with one save.
--
-- Three things, all additive for the app (nothing the app already calls changes shape), so this is safe to apply BEFORE deploying the code:
--
--   1. notes_before_write no longer treats "only series_order changed" as an edit of the note. Until now ANY update set updated_at = now() and
--      rebuilt the search vector, which reads the whole text of the note (up to 200,000 characters, twice with the accent folding). Moving a post
--      within its series would have changed the "updated" date readers see (and the sitemap) and cost a full re-index per post. Now such an update
--      keeps updated_at and the search vector as they were. An update that changes anything else behaves exactly as before.
--   2. admin_series_summary(): one row per series with how many posts it has in all and how many are public. It replaces reading up to 1,000 posts
--      just to list the series titles for the editor's suggestions.
--   3. reorder_series(): puts the posts of one series in a given order in ONE statement. Only the posts whose position really changes are written
--      (so a swap of two posts writes two rows, not the whole series), under a lock on the series so two saves cannot interleave, and it returns the
--      slugs of the posts readers can open (public or unlisted) so the app can refresh exactly those cached pages.

-- 1. updated_at / search vector are left alone when a note's only change is its place in the series.
create or replace function public.notes_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and new.series_order is distinct from old.series_order
     and (new.slug, new.title, new.content_md, new.excerpt, new.status, new.tags, new.published_at, new.series_title, new.series_slug)
         is not distinct from
         (old.slug, old.title, old.content_md, old.excerpt, old.status, old.tags, old.published_at, old.series_title, old.series_slug) then
    new.updated_at := old.updated_at;
    new.search := old.search;
    return new;
  end if;

  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  new.search := public.notes_search_vector(new.title, new.tags, new.content_md);
  return new;
end;
$$;
revoke all on function public.notes_before_write() from public, anon, authenticated;

-- 2. The series that exist, with their sizes. Security invoker, and empty unless the caller is the admin: row level security alone would let
--    anyone see the published part, and this is an admin tool.
create function public.admin_series_summary()
returns table (series_slug text, series_title text, note_count bigint, published_count bigint, last_updated timestamptz)
language sql stable security invoker set search_path = '' as $$
  select n.series_slug, min(n.series_title), count(*), count(*) filter (where n.status = 'published'), max(n.updated_at)
    from public.notes n
   where (select public.is_admin()) and n.series_slug is not null
   group by n.series_slug
   order by max(n.updated_at) desc, n.series_slug;
$$;
revoke all on function public.admin_series_summary() from public, anon;
grant execute on function public.admin_series_summary() to authenticated;

-- 3. Put the posts of a series in the given order: p_ids lists ALL of them, first to last, and they become 1, 2, 3...
--    The list must be exactly the posts of the series (no missing, extra, repeated or foreign id): if the series changed since the page
--    was loaded the whole call is refused and nothing is written, so a stale page cannot scramble a series.
--    Returns the slugs of the series' public and unlisted posts: those pages show the series box and must be refreshed.
create function public.reorder_series(p_series_slug text, p_ids uuid[])
returns text[]
language plpgsql security invoker set search_path = '' as $$
declare
  total integer;
  matched integer;
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_series_slug is null or p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then
    raise exception 'invalid series or list' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'a post is listed twice' using errcode = '22023';
  end if;

  -- Serialise concurrent saves of the same series.
  perform 1 from public.notes n where n.series_slug = p_series_slug order by n.id for update;
  select count(*) into total from public.notes n where n.series_slug = p_series_slug;
  select count(*) into matched from public.notes n where n.series_slug = p_series_slug and n.id = any (p_ids);
  if total <> cardinality(p_ids) or matched <> cardinality(p_ids) then
    raise exception 'the series has changed' using errcode = '22023';
  end if;

  update public.notes n
     set series_order = o.pos::integer
    from unnest(p_ids) with ordinality as o(id, pos)
   where n.id = o.id and n.series_slug = p_series_slug and n.series_order is distinct from o.pos::integer;

  return coalesce((select array_agg(n.slug order by n.slug) from public.notes n
                    where n.series_slug = p_series_slug and n.status in ('published', 'unlisted')), '{}');
end;
$$;
revoke all on function public.reorder_series(text, uuid[]) from public, anon;
grant execute on function public.reorder_series(text, uuid[]) to authenticated;
