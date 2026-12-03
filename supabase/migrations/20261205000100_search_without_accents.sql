-- Search that finds Vietnamese text typed without accents: "lap trinh" now finds "lập trình".
--
-- The search vector of a note used to hold each word only as it was written, so a query without accents matched nothing. Now it holds
-- every word twice when it has accents: as written and with the accents removed (unaccent: ă â ê ô ơ ư and the tone marks go, đ becomes d).
-- Words without accents are the same in both forms, so ordinary English text does not grow.
--
--   query "lap trinh"    matches the unaccented form of "lập trình"      (found)
--   query "lập trình"    matches the form as written                      (found, and only text with those exact accents)
--   query "lập trinh"    each word matches one of the two forms           (found)
--
-- That is why search_notes() does not change: the work is done when a note is saved. The gin index stays as it is.
--
-- Additive for the app (no new column, no change to any function the app calls), so it is safe to apply BEFORE or AFTER deploying code.
-- Existing notes are re-indexed at the end of this file WITHOUT touching updated_at or the history (the notes_before_write trigger is
-- switched off for that one statement and nothing else changes in the row).

create extension if not exists unaccent with schema extensions;

-- Text without accents. The two-argument form names the dictionary, because the one-argument form looks it up through the search_path
-- and these functions run with an empty one. Not exposed to the API.
create function public.fold_accents(p_text text) returns text
language sql stable set search_path = '' as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_text, ''));
$$;

-- The search vector of a note: title (weight A), tags (B), text (C), each as written plus with the accents removed.
create function public.notes_search_vector(p_title text, p_tags text[], p_content text) returns tsvector
language sql stable set search_path = '' as $$
  select
    setweight(to_tsvector('simple', coalesce(p_title, '')) || to_tsvector('simple', public.fold_accents(p_title)), 'A') ||
    setweight(to_tsvector('simple', coalesce(array_to_string(p_tags, ' '), '')) || to_tsvector('simple', public.fold_accents(array_to_string(p_tags, ' '))), 'B') ||
    setweight(to_tsvector('simple', coalesce(p_content, '')) || to_tsvector('simple', public.fold_accents(p_content)), 'C');
$$;
revoke all on function public.fold_accents(text), public.notes_search_vector(text, text[], text) from public, anon, authenticated;

-- Same trigger function as before (updated_at, published_at, search vector), with the new vector. It is security definer so that it can
-- call the two functions above, which the API roles may not run themselves; it only computes values for the row being written.
create or replace function public.notes_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  new.search := public.notes_search_vector(new.title, new.tags, new.content_md);
  return new;
end;
$$;
revoke all on function public.notes_before_write() from public, anon, authenticated;

-- Re-index the notes that already exist (only the search column changes).
alter table public.notes disable trigger notes_before_write;
update public.notes set search = public.notes_search_vector(title, tags, content_md);
alter table public.notes enable trigger notes_before_write;
