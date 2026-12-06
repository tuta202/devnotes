-- Search inside your own notes: the title, the slug AND the text.
--
-- Searching the list only looked at titles and slugs. Searching the text used to be done by the public pages, which are gone, and the
-- search column (kept up to date on every save, with every word both as written and without accents) was left unused. This function
-- uses it again, for the signed-in person's notes only:
--
--   * "lap trinh" finds "lập trình" and the other way round (the column holds both forms of every word); words are whole words
--   * a part of a title or a slug still matches, as before ("kube" finds "Kubernetes networking")
--   * order: matches in the name first, then the better match, then the newest edit
--   * snippet: the passage of the text that matched, with each matching word between chr(1) and chr(2) (null when only the name matched).
--     The text is Markdown source, so the app shows it as plain text and turns the two marks into highlighting.
--   * total: how many notes match in all (for the pages), the same on every row
--   * optional filters: status and one tag
--
-- Security definer, because it calls fold_accents (which the API roles may not run); that is why it checks the owner itself: it reads
-- the notes of the caller and nobody else's, and a caller who is not signed in gets nothing (and may not call it at all).
-- Additive: apply BEFORE deploying the code that calls it.

create function public.search_my_notes(
  p_query text,
  p_status text default null,
  p_tag text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid, slug text, title text, status public.note_status, share_token text, tags text[], updated_at timestamptz,
  series_slug text, series_title text, series_order integer, snippet text, total bigint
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
           n.content_md, count(*) over () as total,
           (n.title ilike q.pat or n.slug ilike q.pat) as name_hit, ts_rank(n.search, q.plain) as rank
      from public.notes n, q
     where n.owner_id = (select auth.uid())
       and (p_status is null or n.status::text = p_status)
       and (p_tag is null or n.tags @> array[p_tag])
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
         h.total
    from hit h, q
   order by h.name_hit desc, h.rank desc, h.updated_at desc, h.id;
$$;
revoke all on function public.search_my_notes(text, text, text, integer, integer) from public, anon;
grant execute on function public.search_my_notes(text, text, text, integer, integer) to authenticated;
