-- "Quiz me": more kinds of question than the open (essay) one.
--
--   essay    (what there was) a question answered in your own words; checked by the AI or by yourself
--   blank    a sentence of the note with its key term(s) hidden; checked by the app (no AI, no tokens)
--   choice   four options, one or two of them right; checked by the app (no AI, no tokens)
--
-- Each kind is written by its own call and replaced on its own: writing the blanks never touches the essays.
--
--   * note_quiz_questions.kind  'essay' | 'blank' | 'choice' (existing rows are essays)
--   * note_quiz_questions.data  what a kind needs besides question / reference:
--       blank:  {"answers": ["DNS", "IP"]}   the hidden terms in the order of the blanks (the question holds the sentence with "_____")
--       choice: {"options": [{"text": "...", "correct": true, "why": "..."}, ...]}   exactly four, one or two correct
--     The browser never gets `data` before the answer is checked (it is only given the blanks' count and the option texts).
--   * note_quiz_attempts.source gains 'auto': a quiz the app checked by itself (no AI, and the person marked nothing)
--   * replace_quiz_kind(note, kind, hash, questions): replaces the questions of ONE kind. The shape of each question is checked here too.
--   * replace_quiz_bank (what the code running now calls) now replaces the essays only, so it can never delete the new kinds.
--   * record_quiz_attempt accepts the new source.
--
-- Additive for the code that is running: the new columns have defaults and the two functions keep their signatures. Apply it BEFORE deploying.

alter table public.note_quiz_questions
  add column kind text not null default 'essay' check (kind in ('essay', 'blank', 'choice')),
  add column data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 4000);

alter table public.note_quiz_attempts drop constraint if exists note_quiz_attempts_source_check;
alter table public.note_quiz_attempts add constraint note_quiz_attempts_source_check check (source in ('ai', 'self', 'auto'));

-- Is this question of the given kind well formed? (CASE, so a malformed value never raises: it is just "not valid".)
create function public.quiz_item_valid(p_kind text, q jsonb)
returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(q) <> 'object' then false
    when btrim(coalesce(q ->> 'question', '')) = '' or char_length(q ->> 'question') > 500 then false
    when char_length(coalesce(q ->> 'topic', '')) > 60 or char_length(coalesce(q ->> 'reference', '')) > 600 or char_length(coalesce(q ->> 'source', '')) > 2000 then false
    when p_kind = 'essay' then true
    when p_kind = 'blank' then
      case
        when jsonb_typeof(q #> '{data,answers}') is distinct from 'array' then false
        when jsonb_array_length(q #> '{data,answers}') not between 1 and 3 then false
        -- as many blanks ("_____") in the sentence as hidden terms
        when (char_length(q ->> 'question') - char_length(replace(q ->> 'question', '_____', ''))) / 5 <> jsonb_array_length(q #> '{data,answers}') then false
        else not exists (select 1 from jsonb_array_elements(q #> '{data,answers}') a where jsonb_typeof(a) <> 'string' or char_length(btrim(a #>> '{}')) not between 1 and 80)
      end
    when p_kind = 'choice' then
      case
        when jsonb_typeof(q #> '{data,options}') is distinct from 'array' then false
        when jsonb_array_length(q #> '{data,options}') <> 4 then false
        when exists (select 1 from jsonb_array_elements(q #> '{data,options}') o
                      where jsonb_typeof(o) <> 'object' or jsonb_typeof(o -> 'text') is distinct from 'string' or char_length(btrim(o ->> 'text')) not between 1 and 200
                         or jsonb_typeof(o -> 'correct') is distinct from 'boolean' or char_length(coalesce(o ->> 'why', '')) > 300) then false
        else (select count(*) from jsonb_array_elements(q #> '{data,options}') o where (o ->> 'correct') = 'true') between 1 and 2
      end
    else false
  end
$$;
revoke all on function public.quiz_item_valid(text, jsonb) from public, anon, authenticated;

-- Replace the questions of ONE kind of a note (the caller's own note), all or nothing: 1 to 40 questions.
create function public.replace_quiz_kind(p_note_id uuid, p_kind text, p_hash text, p_questions jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_batch uuid := gen_random_uuid();
  v_base integer;
begin
  if not exists (select 1 from public.notes where id = p_note_id and owner_id = (select auth.uid())) then
    raise exception 'note not found' using errcode = 'P0002';
  end if;
  if p_kind is null or p_kind not in ('essay', 'blank', 'choice') then raise exception 'invalid kind' using errcode = '22023'; end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid hash' using errcode = '22023'; end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 40 then
    raise exception 'invalid questions' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_questions) q where not public.quiz_item_valid(p_kind, q)) then
    raise exception 'invalid question' using errcode = '22023';
  end if;

  delete from public.note_quiz_questions where note_id = p_note_id and kind = p_kind;
  select coalesce(max(position), 0) into v_base from public.note_quiz_questions where note_id = p_note_id;
  insert into public.note_quiz_questions (note_id, batch, position, kind, question, topic, reference, source, data, content_hash)
  select p_note_id, v_batch, v_base + t.ord::int, p_kind, btrim(t.q ->> 'question'), btrim(coalesce(t.q ->> 'topic', '')), btrim(coalesce(t.q ->> 'reference', '')),
         btrim(coalesce(t.q ->> 'source', '')), case when p_kind = 'essay' then '{}'::jsonb else coalesce(t.q -> 'data', '{}'::jsonb) end, p_hash
    from jsonb_array_elements(p_questions) with ordinality as t(q, ord);
end $$;
revoke all on function public.replace_quiz_kind(uuid, text, text, jsonb) from public, anon;
grant execute on function public.replace_quiz_kind(uuid, text, text, jsonb) to authenticated;

-- The function the running code calls to write essays: it replaces the essays and nothing else.
create or replace function public.replace_quiz_bank(p_note_id uuid, p_hash text, p_questions jsonb)
returns void
language sql security definer set search_path = '' as $$
  select public.replace_quiz_kind(p_note_id, 'essay', p_hash, p_questions)
$$;
revoke all on function public.replace_quiz_bank(uuid, text, jsonb) from public, anon;
grant execute on function public.replace_quiz_bank(uuid, text, jsonb) to authenticated;

-- A quiz the app checked by itself is recorded as 'auto'.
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
  if p_source not in ('ai', 'self', 'auto') then raise exception 'invalid source' using errcode = '22023'; end if;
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
revoke all on function public.record_quiz_attempt(uuid, text, jsonb) from public, anon;
grant execute on function public.record_quiz_attempt(uuid, text, jsonb) to authenticated;
