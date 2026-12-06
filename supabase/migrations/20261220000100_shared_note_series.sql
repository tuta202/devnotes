-- A shared note says which series it is part of, and where: "Part 2 of 5 in <series>". Text only: a visitor with one link learns the
-- name of the series and two numbers, never the title, slug or link of another note (those would hand out other notes' secrets).
--
-- get_shared_note gains three columns, so it is dropped and made again (a function's result type cannot change in place). The code that is
-- running keeps working: it reads the columns it knows and ignores the new ones. Safe to apply BEFORE deploying.
--
--   series_title     the name of the series, or null when the note is in none
--   series_position  its place among ALL the posts of that series of the same owner (any status), in the order the owner reads them:
--                    position, then creation date, then slug (the same order as the series page)
--   series_count     how many posts the series has
--
-- Only the owner's own posts are counted: two people may both have a series called "react".

drop function public.get_shared_note(text);

create function public.get_shared_note(p_token text)
returns table (title text, content_md text, excerpt text, updated_at timestamptz, series_title text, series_position integer, series_count integer)
language sql stable security definer set search_path = '' as $$
  select n.title, n.content_md, n.excerpt, n.updated_at, n.series_title,
         case when n.series_slug is null then null else
           (select count(*)::integer + 1
              from public.notes p
             where p.owner_id = n.owner_id and p.series_slug = n.series_slug
               and (coalesce(p.series_order, 2147483647), p.created_at, p.slug) < (coalesce(n.series_order, 2147483647), n.created_at, n.slug))
         end,
         case when n.series_slug is null then null else
           (select count(*)::integer from public.notes p where p.owner_id = n.owner_id and p.series_slug = n.series_slug)
         end
    from public.notes n
   where n.share_token = p_token and n.status = 'unlisted';
$$;
revoke all on function public.get_shared_note(text) from public;
grant execute on function public.get_shared_note(text) to anon, authenticated;
