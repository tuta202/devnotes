-- "Mentioned in" (backlinks) used to download the full text of up to 200 notes for every page it rendered, only to look for
-- [[links]] in them. This function returns just the link targets of each published note that has any, which is a few bytes
-- per note. The app matches the targets against the page's note, and reads the full text only of the notes that match
-- (to ignore links inside code, which the database cannot tell).
--
-- Additive (one new function), so it is safe to apply BEFORE deploying the code that uses it. Same access as the other
-- reading functions: security invoker, so row level security still shows only published notes.

create function public.list_wikilink_sources()
returns table (slug text, title text, excerpt text, tags text[], published_at timestamptz, links text[])
language sql stable security invoker set search_path = '' as $$
  select n.slug, n.title, n.excerpt, n.tags, n.published_at,
         array(select distinct btrim(m[1])
                 from regexp_matches(n.content_md, '\[\[([^\[\]|' || chr(10) || ']+?)(?:\|[^\[\]' || chr(10) || ']+?)?\]\]', 'g') as m)
    from public.notes n
   where n.status = 'published' and n.content_md like '%[[%'
   limit 2000;
$$;
revoke all on function public.list_wikilink_sources() from public;
grant execute on function public.list_wikilink_sources() to anon, authenticated;
