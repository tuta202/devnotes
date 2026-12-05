-- "Quiz me": each question keeps the passage of the note it was written from.
--
-- When the AI writes a question it also says which passages of the note it comes from, and the server stores their text here.
-- Grading then sends a question's own passage (with the question, the expected answer and the person's answer) instead of the whole
-- note: cheaper, and judged against exactly what the question was made from. The passage is a snapshot taken with the question and
-- its expected answer, so the three always agree, even if the note is edited later.
--
-- Additive: the column has a default, so the rows already saved stay valid (their passage is empty and grading falls back to the
-- note, as before). replace_quiz_bank is replaced with the same body plus the new field; callers that do not send it keep working.
-- Apply it BEFORE deploying the code that reads the column.

alter table public.note_quiz_questions add column source text not null default '' check (char_length(source) <= 2000);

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
                 or char_length(coalesce(q ->> 'topic', '')) > 60 or char_length(coalesce(q ->> 'reference', '')) > 600
                 or char_length(coalesce(q ->> 'source', '')) > 2000) then
    raise exception 'invalid question' using errcode = '22023';
  end if;

  delete from public.note_quiz_questions where note_id = p_note_id;
  insert into public.note_quiz_questions (note_id, batch, position, question, topic, reference, source, content_hash)
  select p_note_id, v_batch, t.ord::int, btrim(t.q ->> 'question'), btrim(coalesce(t.q ->> 'topic', '')), btrim(coalesce(t.q ->> 'reference', '')), btrim(coalesce(t.q ->> 'source', '')), p_hash
    from jsonb_array_elements(p_questions) with ordinality as t(q, ord);
end $$;

revoke all on function public.replace_quiz_bank(uuid, text, jsonb) from public, anon;
grant execute on function public.replace_quiz_bank(uuid, text, jsonb) to authenticated;
