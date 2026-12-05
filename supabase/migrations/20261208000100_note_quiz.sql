-- "Quiz me" keeps its questions. The AI writes a bank of questions for a note ONCE (with the right answer taken from the
-- note); later quizzes pick from the bank, so they cost no tokens to start. The bank is replaced only when the owner asks
-- for new questions. Every quiz is also recorded, so the next one can ask the questions that went badly first.
--
--   note_quiz_questions   the bank of one note: question, topic, the reference answer, which version of the note it was
--                         written from (content_hash) and how it went when it was asked (count, last time, last result)
--   note_quiz_attempts    one row per quiz: when, score, and each question with the answer given and its grade
--
-- Both tables are readable only by the admin and are written only through the two functions below (no insert / update /
-- delete grant), which check is_admin() and the shape of what they are given. Additive: code that does not know them keeps
-- working, so it is safe to apply BEFORE deploying the code that uses them.

create table public.note_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes (id) on delete cascade,
  batch uuid not null,
  position integer not null,
  question text not null check (char_length(question) between 1 and 500),
  topic text not null default '' check (char_length(topic) <= 60),
  reference text not null default '' check (char_length(reference) <= 600),
  -- sha256 of the note's text when the question was written: a different hash now means the note was edited since
  content_hash text not null,
  asked_count integer not null default 0 check (asked_count >= 0),
  last_asked_at timestamptz,
  last_verdict text check (last_verdict in ('correct', 'partial', 'wrong', 'skipped')),
  created_at timestamptz not null default now()
);
create index note_quiz_questions_note_idx on public.note_quiz_questions (note_id, position);

create table public.note_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- 'ai': graded by the model; 'self': the owner marked their own answers after seeing the reference answers
  source text not null check (source in ('ai', 'self')),
  points numeric(4, 1) not null check (points >= 0),
  total integer not null check (total between 1 and 8),
  items jsonb not null
);
create index note_quiz_attempts_note_idx on public.note_quiz_attempts (note_id, created_at desc);

alter table public.note_quiz_questions enable row level security;
alter table public.note_quiz_attempts enable row level security;
revoke all on public.note_quiz_questions, public.note_quiz_attempts from anon, authenticated;
grant select on public.note_quiz_questions, public.note_quiz_attempts to authenticated;
create policy "admin reads quiz questions" on public.note_quiz_questions for select to authenticated using ((select public.is_admin()));
create policy "admin reads quiz attempts" on public.note_quiz_attempts for select to authenticated using ((select public.is_admin()));

-- ───────────── Replace a note's bank with new questions (admin only) ─────────────
-- p_questions: [{ "question": "...", "topic": "...", "reference": "..." }, ...], 1 to 30 of them. All or nothing.
create function public.replace_quiz_bank(p_note_id uuid, p_hash text, p_questions jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_batch uuid := gen_random_uuid();
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if not exists (select 1 from public.notes where id = p_note_id) then raise exception 'note not found' using errcode = 'P0002'; end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid hash' using errcode = '22023'; end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 30 then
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

-- ───────────── Record one quiz (admin only) ─────────────
-- p_items: [{ "question_id": uuid|null, "question": "...", "answer": "...", "verdict": "correct|partial|wrong|skipped",
--             "feedback": "...", "reference": "..." }, ...], 1 to 8. The score is worked out here from the verdicts
-- (correct 1, partial 0.5), never taken from the caller. Each question that is in the bank also learns how it went.
-- Only the latest 100 quizzes of a note are kept.
create function public.record_quiz_attempt(p_note_id uuid, p_source text, p_items jsonb)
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
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 8 then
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
