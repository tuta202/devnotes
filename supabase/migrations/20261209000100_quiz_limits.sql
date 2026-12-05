-- "Quiz me": room for a bigger bank and a longer quiz.
--
--   * a note's bank may hold up to 40 questions (was 30): long notes are written in groups, and a group gets at least two
--   * one quiz may ask up to 20 questions (was 8): the person now chooses how many, or ticks the questions themselves
--
-- Only limits change: the two functions are replaced with the same body and new numbers, and one check on note_quiz_attempts
-- is widened. Nothing is dropped or rewritten, so rows already saved stay valid. Apply it BEFORE deploying the code that asks
-- for more than 30 questions or runs a quiz of more than 8 (the old limits would refuse them).

alter table public.note_quiz_attempts drop constraint if exists note_quiz_attempts_total_check;
alter table public.note_quiz_attempts add constraint note_quiz_attempts_total_check check (total between 1 and 20);

-- ───────────── Replace a note's bank with new questions (admin only): 1 to 40 of them, all or nothing ─────────────
create or replace function public.replace_quiz_bank(p_note_id uuid, p_hash text, p_questions jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_batch uuid := gen_random_uuid();
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if not exists (select 1 from public.notes where id = p_note_id) then raise exception 'note not found' using errcode = 'P0002'; end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid hash' using errcode = '22023'; end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 40 then
    raise exception 'invalid questions' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_questions) q
              where jsonb_typeof(q) <> 'object' or btrim(coalesce(q ->> 'question', '')) = '' or char_length(q ->> 'question') > 500
                 or char_length(coalesce(q ->> 'topic', '')) > 60 or char_length(coalesce(q ->> 'reference', '')) > 600) then
    raise exception 'invalid question' using errcode = '22023';
  end if;

  delete from public.note_quiz_questions where note_id = p_note_id;
  insert into public.note_quiz_questions (note_id, batch, position, question, topic, reference, content_hash)
  select p_note_id, v_batch, t.ord::int, btrim(t.q ->> 'question'), btrim(coalesce(t.q ->> 'topic', '')), btrim(coalesce(t.q ->> 'reference', '')), p_hash
    from jsonb_array_elements(p_questions) with ordinality as t(q, ord);
end $$;

-- ───────────── Record one quiz (admin only): 1 to 20 questions ─────────────
create or replace function public.record_quiz_attempt(p_note_id uuid, p_source text, p_items jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_total int;
  v_points numeric;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if not exists (select 1 from public.notes where id = p_note_id) then raise exception 'note not found' using errcode = 'P0002'; end if;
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

revoke all on function public.replace_quiz_bank(uuid, text, jsonb), public.record_quiz_attempt(uuid, text, jsonb) from public, anon;
grant execute on function public.replace_quiz_bank(uuid, text, jsonb), public.record_quiz_attempt(uuid, text, jsonb) to authenticated;
