-- A search spent nearly all of its time cutting passages. Postgres had pulled the sub-query up, so a passage was cut once to see
-- whether it marked anything and once more to return it: two cuts where the words are in the text as written, three where they are found
-- only without accents. Now it is one and two. The rows and passages are the same as before.
--
-- Same name, arguments and columns, so the grants stay: apply it BEFORE or AFTER deploying, as you like.

create or replace function public.search_my_notes(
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
  -- The passage is cut out only for the rows of this page, and cutting is the slow part of a search. The text as written first; only
  -- when that marks nothing (the query had no accents and the text has) is it cut again from the text without accents: a hint of where,
  -- not a copy. Do not guess beforehand whether the first cut will find anything: the parser's idea of a word (tags, entities, how it
  -- lowercases) is not `strpos`'s. Each `offset 0` keeps Postgres from pulling a sub-query up and cutting twice.
  select h.id, h.slug, h.title, h.status, h.share_token, h.tags, h.updated_at, h.series_slug, h.series_title, h.series_order,
         (select coalesce(
                   w.written,
                   (select case when f.cut like '%' || chr(1) || '%' then f.cut end
                      from (select ts_headline('simple', public.fold_accents(h.content_md), q.folded, q.opts) as cut offset 0) f))
            from (select case when c.cut like '%' || chr(1) || '%' then c.cut end as written
                    from (select ts_headline('simple', h.content_md, q.plain, q.opts) as cut offset 0) c
                  offset 0) w) as snippet,
         h.total, h.bookmarked_at
    from hit h, q
   order by h.name_hit desc, h.rank desc, h.updated_at desc, h.id;
$$;
