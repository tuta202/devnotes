-- Drops notes.published_at: it was the date a note was published to the world, and nothing is published any more.
--
-- No function, view or policy uses it (the write trigger stopped touching it in 20261215000100, the public functions were dropped in
-- 20261212000200 and 20261215000200), and the app never reads it, so this can be applied before or after the deploy. The index that
-- listed published notes by this date goes with it. The enum value 'published' stays (an enum value cannot be dropped), and the check
-- notes_never_public keeps it out of every row.

drop index public.notes_published_idx;
alter table public.notes drop column published_at;
