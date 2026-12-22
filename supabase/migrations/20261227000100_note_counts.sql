-- The posts list asked for its numbers with six separate reads, and counted the tags by loading every post's tag list: the API hands out
-- 1000 rows at most (max_rows), so a person with more posts got tag counts that were silently too low. Both are now counted by the database.
--
-- Additive (two new functions): apply it BEFORE deploying the code that uses them.
-- Both are security INVOKER: row level security and the owner_id filter limit them to the caller's own posts.

-- All the numbers the posts list shows, in one read.
create function public.my_note_counts()
returns table (total bigint, private_count bigint, unlisted_count bigint, bookmarked bigint, read_count bigint)
language sql stable security invoker set search_path = '' as $$
  select count(*),
         count(*) filter (where n.status = 'private'),
         count(*) filter (where n.status = 'unlisted'),
         count(*) filter (where n.bookmarked_at is not null),
         count(*) filter (where exists (select 1 from public.note_reads r where r.note_id = n.id))
    from public.notes n
   where n.owner_id = (select auth.uid());
$$;

-- How many of the caller's posts carry each tag, the most used first.
create function public.my_tag_counts()
returns table (tag text, uses bigint)
language sql stable security invoker set search_path = '' as $$
  select t.tag, count(*)
    from public.notes n
    cross join lateral unnest(n.tags) as t(tag)
   where n.owner_id = (select auth.uid())
   group by t.tag
   order by count(*) desc, t.tag collate "C";
$$;

revoke all on function public.my_note_counts(), public.my_tag_counts() from public, anon;
grant execute on function public.my_note_counts(), public.my_tag_counts() to authenticated;
