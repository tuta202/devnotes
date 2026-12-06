-- Notes belong to a person (step 1 of "more than one person can use DevNotes").
--
-- Until now there was one administrator and every table answered to `is_admin()`: a second admin would have read and edited ALL notes. Now each note
-- has an owner (`notes.owner_id`) and everything that hangs on a note (history, review schedule, quiz questions and results, images) follows the
-- owner. A person sees and changes only their own notes; published notes stay readable by everyone, as before.
--
--   notes             owner_id (every existing note is given to the one existing administrator); slugs are unique per owner, and unique across the
--                     site only for notes others can open (published, unlisted) because those are found by slug alone
--   note_revisions    the owner of the note reads them
--   note_reviews      the owner of the note reads and writes them
--   quiz tables       the owner of the note reads them; the two quiz functions check ownership of the note, not "is an admin"
--   snapshot_note, reorder_series, admin_series_summary     scoped to the caller's own notes
--   review_digest     lists only the due notes of the administrator (the e-mail goes to the administrator's address)
--   images            new uploads go under a folder named after the uploader; the old date folders stay writable by the administrator
--
-- `admins` and `is_admin()` stay: they now mean "the owner of the site" (only this person may publish; managing people comes next).
--
-- Safe to apply BEFORE deploying the code: every note is the administrator's, `owner_id` defaults to the caller, and the old image folders
-- keep working for the administrator, so the code that is running now sees no difference.

-- ---------------------------------------------------------------------------------------------
-- 1. The owner of every note
-- ---------------------------------------------------------------------------------------------
alter table public.notes add column owner_id uuid references auth.users (id) on delete cascade;

do $$
declare
  v_owner uuid;
  v_admins integer;
begin
  if exists (select 1 from public.notes where owner_id is null) then
    select count(*) into v_admins from public.admins;
    if v_admins <> 1 then
      raise exception 'cannot give the existing notes an owner: expected exactly one administrator, found %', v_admins;
    end if;
    select user_id into v_owner from public.admins;
    -- The write trigger would stamp every note as edited just now (readers see that date): switch it off for this one statement.
    alter table public.notes disable trigger notes_before_write;
    update public.notes set owner_id = v_owner where owner_id is null;
    alter table public.notes enable trigger notes_before_write;
  end if;
end $$;

alter table public.notes alter column owner_id set not null;
alter table public.notes alter column owner_id set default auth.uid();
create index notes_owner_updated_idx on public.notes (owner_id, updated_at desc);

-- Slugs: unique per owner; and across the site only where a slug is all a reader has (published and unlisted notes are opened by slug).
alter table public.notes drop constraint notes_slug_key;
create unique index notes_owner_slug_key on public.notes (owner_id, slug);
create unique index notes_shared_slug_key on public.notes (slug) where status in ('published', 'unlisted');

-- ---------------------------------------------------------------------------------------------
-- 2. Notes: a person reads and writes their own; published notes are public (that policy is unchanged).
--    Only the owner of the site may publish: anybody else's note can be private or unlisted.
-- ---------------------------------------------------------------------------------------------
drop policy "admin reads all notes" on public.notes;
drop policy "admin inserts notes" on public.notes;
drop policy "admin updates notes" on public.notes;
drop policy "admin deletes notes" on public.notes;

create policy "owner reads own notes" on public.notes for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "owner inserts own notes" on public.notes for insert to authenticated
  with check (owner_id = (select auth.uid()) and (status <> 'published' or (select public.is_admin())));
create policy "owner updates own notes" on public.notes for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (status <> 'published' or (select public.is_admin())));
create policy "owner deletes own notes" on public.notes for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- 3. What hangs on a note follows the note's owner
-- ---------------------------------------------------------------------------------------------
drop policy "admin reads revisions" on public.note_revisions;
create policy "owner reads revisions" on public.note_revisions for select to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));

drop policy "admin reads reviews" on public.note_reviews;
drop policy "admin adds reviews" on public.note_reviews;
drop policy "admin updates reviews" on public.note_reviews;
drop policy "admin deletes reviews" on public.note_reviews;
create policy "owner reads reviews" on public.note_reviews for select to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));
create policy "owner adds reviews" on public.note_reviews for insert to authenticated
  with check (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));
create policy "owner updates reviews" on public.note_reviews for update to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));
create policy "owner deletes reviews" on public.note_reviews for delete to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));

drop policy "admin reads quiz questions" on public.note_quiz_questions;
drop policy "admin reads quiz attempts" on public.note_quiz_attempts;
create policy "owner reads quiz questions" on public.note_quiz_questions for select to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));
create policy "owner reads quiz attempts" on public.note_quiz_attempts for select to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));

-- ---------------------------------------------------------------------------------------------
-- 4. Functions. The two quiz functions and snapshot_note are security definer (they write what the API cannot): they must check that the NOTE
--    is the caller's. "Is an admin" is no longer the question.
-- ---------------------------------------------------------------------------------------------
create or replace function public.replace_quiz_bank(p_note_id uuid, p_hash text, p_questions jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_batch uuid := gen_random_uuid();
begin
  if not exists (select 1 from public.notes where id = p_note_id and owner_id = (select auth.uid())) then
    raise exception 'note not found' using errcode = 'P0002';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid hash' using errcode = '22023'; end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 40 then
    raise exception 'invalid questions' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_questions) q
              where jsonb_typeof(q) <> 'object' or btrim(coalesce(q ->> 'question', '')) = '' or char_length(q ->> 'question') > 500
                 or char_length(coalesce(q ->> 'topic', '')) > 60 or char_length(coalesce(q ->> 'reference', '')) > 600
                 or char_length(coalesce(q ->> 'source', '')) > 2000) then
    raise exception 'invalid question' using errcode = '22023';
  end if;

  delete from public.note_quiz_questions where note_id = p_note_id;
  insert into public.note_quiz_questions (note_id, batch, position, question, topic, reference, source, content_hash)
  select p_note_id, v_batch, t.ord::int, btrim(t.q ->> 'question'), btrim(coalesce(t.q ->> 'topic', '')), btrim(coalesce(t.q ->> 'reference', '')), btrim(coalesce(t.q ->> 'source', '')), p_hash
    from jsonb_array_elements(p_questions) with ordinality as t(q, ord);
end $$;

create or replace function public.record_quiz_attempt(p_note_id uuid, p_source text, p_items jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_total int;
  v_points numeric;
begin
  if not exists (select 1 from public.notes where id = p_note_id and owner_id = (select auth.uid())) then
    raise exception 'note not found' using errcode = 'P0002';
  end if;
  if p_source not in ('ai', 'self') then raise exception 'invalid source' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'invalid items' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) i
              where jsonb_typeof(i) <> 'object' or (i ->> 'verdict') not in ('correct', 'partial', 'wrong', 'skipped')
                 or char_length(coalesce(i ->> 'answer', '')) > 2000 or char_length(coalesce(i ->> 'question', '')) > 500) then
    raise exception 'invalid item' using errcode = '22023';
  end if;

  v_total := jsonb_array_length(p_items);
  select coalesce(sum(case i ->> 'verdict' when 'correct' then 1 when 'partial' then 0.5 else 0 end), 0)
    into v_points from jsonb_array_elements(p_items) i;

  insert into public.note_quiz_attempts (note_id, source, points, total, items)
  values (p_note_id, p_source, v_points, v_total, p_items)
  returning id into v_id;

  update public.note_quiz_questions q
     set asked_count = q.asked_count + 1, last_asked_at = now(), last_verdict = i ->> 'verdict'
    from jsonb_array_elements(p_items) i
   where q.note_id = p_note_id and nullif(i ->> 'question_id', '') is not null and q.id = (i ->> 'question_id')::uuid;

  delete from public.note_quiz_attempts
   where note_id = p_note_id
     and id not in (select id from public.note_quiz_attempts where note_id = p_note_id order by created_at desc limit 100);
  return v_id;
end $$;

create or replace function public.snapshot_note(p_note_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare n public.notes;
begin
  select * into n from public.notes where id = p_note_id and owner_id = (select auth.uid());
  if not found then return; end if;

  -- Nothing to add when the newest version in the history is already this text.
  if exists (
    select 1 from public.note_revisions r
     where r.note_id = n.id and (r.title, r.content_md, r.excerpt, r.tags) is not distinct from (n.title, n.content_md, n.excerpt, n.tags)
       and r.created_at = (select max(created_at) from public.note_revisions where note_id = n.id)
  ) then return; end if;

  insert into public.note_revisions (note_id, title, content_md, excerpt, tags, content_length)
  values (n.id, n.title, n.content_md, n.excerpt, n.tags, char_length(n.content_md));

  delete from public.note_revisions
   where note_id = n.id
     and id not in (select id from public.note_revisions where note_id = n.id order by created_at desc limit 50);
end $$;

-- A series is a group of ONE person's notes: two people may both have a series called "react".
create or replace function public.admin_series_summary()
returns table (series_slug text, series_title text, note_count bigint, published_count bigint, last_updated timestamptz)
language sql stable security invoker set search_path = '' as $$
  select n.series_slug, min(n.series_title), count(*), count(*) filter (where n.status = 'published'), max(n.updated_at)
    from public.notes n
   where n.owner_id = (select auth.uid()) and n.series_slug is not null
   group by n.series_slug
   order by max(n.updated_at) desc, n.series_slug;
$$;

create or replace function public.reorder_series(p_series_slug text, p_ids uuid[])
returns text[]
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  total integer;
  matched integer;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_series_slug is null or p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then
    raise exception 'invalid series or list' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'a post is listed twice' using errcode = '22023';
  end if;

  -- Serialise concurrent saves of the same series (of this person).
  perform 1 from public.notes n where n.owner_id = me and n.series_slug = p_series_slug order by n.id for update;
  select count(*) into total from public.notes n where n.owner_id = me and n.series_slug = p_series_slug;
  select count(*) into matched from public.notes n where n.owner_id = me and n.series_slug = p_series_slug and n.id = any (p_ids);
  if total <> cardinality(p_ids) or matched <> cardinality(p_ids) then
    raise exception 'the series has changed' using errcode = '22023';
  end if;

  update public.notes n
     set series_order = o.pos::integer
    from unnest(p_ids) with ordinality as o(id, pos)
   where n.id = o.id and n.owner_id = me and n.series_slug = p_series_slug and n.series_order is distinct from o.pos::integer;

  return coalesce((select array_agg(n.slug order by n.slug) from public.notes n
                    where n.owner_id = me and n.series_slug = p_series_slug and n.status in ('published', 'unlisted')), '{}');
end;
$$;

-- The daily e-mail goes to the administrator's address: it lists the administrator's due notes only, never somebody else's titles.
create or replace function public.review_digest(p_token text, p_today date)
returns table (note_id uuid, title text, due_on date)
language plpgsql stable security definer set search_path = '' as $$
begin
  -- A wrong or missing token gets an empty answer, not an error, so nothing can be learned from it.
  if p_token is null or char_length(p_token) < 16 or not exists (
    select 1 from public.private_config c
    where c.key = 'digest_token_sha256' and c.value = encode(sha256(convert_to(p_token, 'utf8')), 'hex')
  ) then
    return;
  end if;

  return query
    select r.note_id, n.title, r.due_on
    from public.note_reviews r
    join public.notes n on n.id = r.note_id
    where r.due_on <= p_today
      and exists (select 1 from public.admins a where a.user_id = n.owner_id)
    order by r.due_on, n.title
    limit 50;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Images. A person writes only under a folder named after themselves ("<user id>/..."). The old folders ("2026/12/...") stay open to the
--    administrator, who put those images there and whose current code still uploads to them until it is updated.
-- ---------------------------------------------------------------------------------------------
drop policy "admin uploads note images" on storage.objects;
drop policy "admin replaces note images" on storage.objects;
drop policy "admin deletes note images" on storage.objects;

-- Seeing a file is what lets a person replace or delete it through the Storage API (the bucket is public, so reading by URL needs no policy).
create policy "owner reads note images" on storage.objects for select to authenticated
  using (bucket_id = 'note-images' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((select public.is_admin()) and (storage.foldername(name))[1] ~ '^[0-9]{4}$')));
create policy "owner uploads note images" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-images' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((select public.is_admin()) and (storage.foldername(name))[1] ~ '^[0-9]{4}$')));
create policy "owner replaces note images" on storage.objects for update to authenticated
  using (bucket_id = 'note-images' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((select public.is_admin()) and (storage.foldername(name))[1] ~ '^[0-9]{4}$')))
  with check (bucket_id = 'note-images' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((select public.is_admin()) and (storage.foldername(name))[1] ~ '^[0-9]{4}$')));
create policy "owner deletes note images" on storage.objects for delete to authenticated
  using (bucket_id = 'note-images' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or ((select public.is_admin()) and (storage.foldername(name))[1] ~ '^[0-9]{4}$')));
