-- Bookmarks: a person can mark some of their posts to find them again quickly (a "saved" list).
--
-- Until the public pages were removed, the reading list lived in the reader's browser. Now every post belongs to a person, so the mark
-- belongs in the database and follows them between devices.
--
--   * notes.bookmarked_at: when the post was bookmarked; null = not bookmarked. A time (not a boolean) so the bookmarked list can show
--     the most recent bookmark first. It is the owner's own data: the existing row level security ("owner updates own notes") already
--     decides who may change it, and nothing else reads it. In particular get_shared_note does not return it.
--   * Bookmarking is not an edit: like moving a post inside its series or sharing it, it must not change the "updated" date or rebuild
--     the search column. notes_before_write already knows this for series_order / status / share_token; bookmarked_at joins them.
--   * search_my_notes gets a filter (p_bookmarked) and returns bookmarked_at, so a search can be narrowed to the bookmarked posts and the
--     rows can show the mark. It is dropped and made again because the columns it returns change; the old call (five arguments) still
--     works against the new function (the new argument has a default and the extra column is ignored), so this is safe to apply BEFORE
--     deploying the code that uses it.
--   * Index: the bookmarked posts of one person, newest bookmark first. Partial, so it stays tiny (most posts are not bookmarked).

alter table public.notes add column bookmarked_at timestamptz;
create index notes_bookmarked_idx on public.notes (owner_id, bookmarked_at desc) where bookmarked_at is not null;

create or replace function public.notes_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- The token follows the status and nothing else: made here when the note becomes unlisted, kept while it stays unlisted, gone when it
  -- is private again. Whatever a client sends for it is ignored.
  if new.status = 'unlisted' then
    if tg_op = 'INSERT' or old.share_token is null then
      new.share_token := replace(gen_random_uuid()::text, '-', '');
    else
      new.share_token := old.share_token;
    end if;
  else
    new.share_token := null;
  end if;

  -- Moving a post inside its series, sharing / unsharing it, or bookmarking it does not touch its text: it is not an edit.
  if tg_op = 'UPDATE'
     and (new.series_order is distinct from old.series_order or new.status is distinct from old.status or new.share_token is distinct from old.share_token
          or new.bookmarked_at is distinct from old.bookmarked_at)
     and (new.slug, new.title, new.content_md, new.excerpt, new.tags, new.series_title, new.series_slug)
         is not distinct from
         (old.slug, old.title, old.content_md, old.excerpt, old.tags, old.series_title, old.series_slug) then
    new.updated_at := old.updated_at;
    new.search := old.search;
    return new;
  end if;

  new.updated_at := now();
  new.search := public.notes_search_vector(new.title, new.tags, new.content_md);
  return new;
end;
$$;
revoke all on function public.notes_before_write() from public, anon, authenticated;

-- Search in your own notes, now also narrowed to the bookmarked ones (p_bookmarked = true; null or false = no narrowing).
drop function public.search_my_notes(text, text, text, integer, integer);
create function public.search_my_notes(
  p_query text,
  p_status text default null,
  p_tag text default null,
  p_limit integer default 25,
  p_offset integer default 0,
  p_bookmarked boolean default null
)
returns table (
  id uuid, slug text, title text, status public.note_status, share_token text, tags text[], updated_at timestamptz,
  series_slug text, series_title text, series_order integer, snippet text, total bigint, bookmarked_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  with q as (
    select websearch_to_tsquery('simple', coalesce(p_query, '')) as plain,
           websearch_to_tsquery('simple', public.fold_accents(coalesce(p_query, ''))) as folded,
           '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat,
           'MaxFragments=2, MaxWords=24, MinWords=8, FragmentDelimiter=" … ", StartSel=' || chr(1) || ', StopSel=' || chr(2) as opts
  ),
  hit as (
    select n.id, n.slug, n.title, n.status, n.share_token, n.tags, n.updated_at, n.series_slug, n.series_title, n.series_order,
           n.bookmarked_at, n.content_md, count(*) over () as total,
           (n.title ilike q.pat or n.slug ilike q.pat) as name_hit, ts_rank(n.search, q.plain) as rank
      from public.notes n, q
     where n.owner_id = (select auth.uid())
       and (p_status is null or n.status::text = p_status)
       and (p_tag is null or n.tags @> array[p_tag])
       and (p_bookmarked is not true or n.bookmarked_at is not null)
       and (n.search @@ q.plain or n.title ilike q.pat or n.slug ilike q.pat)
     order by name_hit desc, rank desc, n.updated_at desc, n.id
     limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  -- The passage is cut out only for the rows of this page. The text as written first; when the query had no accents and the text has,
  -- the words match only without them, so the passage is taken from the text without accents (it is a hint of where, not a copy).
  select h.id, h.slug, h.title, h.status, h.share_token, h.tags, h.updated_at, h.series_slug, h.series_title, h.series_order,
         (select case
                   when a like '%' || chr(1) || '%' then a
                   when b like '%' || chr(1) || '%' then b
                 end
            from (select ts_headline('simple', h.content_md, q.plain, q.opts) as a,
                         ts_headline('simple', public.fold_accents(h.content_md), q.folded, q.opts) as b) s) as snippet,
         h.total, h.bookmarked_at
    from hit h, q
   order by h.name_hit desc, h.rank desc, h.updated_at desc, h.id;
$$;
revoke all on function public.search_my_notes(text, text, text, integer, integer, boolean) from public, anon;
grant execute on function public.search_my_notes(text, text, text, integer, integer, boolean) to authenticated;
