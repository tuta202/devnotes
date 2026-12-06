-- Apply this AFTER the code of step 2 is deployed (the code that was running before still calls these functions).
--
-- The public pages are gone, so are the functions that served them: search, tags, series pages, the "mentioned in" list. admin_series_summary
-- no longer says how many posts of a series are public (none is). Nothing is dropped that holds data.

drop function public.search_notes(text, integer);
drop function public.list_tags();
drop function public.get_series(text);
drop function public.list_series();
drop function public.list_wikilink_sources();

drop function public.admin_series_summary();
create function public.admin_series_summary()
returns table (series_slug text, series_title text, note_count bigint, last_updated timestamptz)
language sql stable security invoker set search_path = '' as $$
  select n.series_slug, min(n.series_title), count(*), max(n.updated_at)
    from public.notes n
   where n.owner_id = (select auth.uid()) and n.series_slug is not null
   group by n.series_slug
   order by max(n.updated_at) desc, n.series_slug;
$$;
revoke all on function public.admin_series_summary() from public, anon;
grant execute on function public.admin_series_summary() to authenticated;
