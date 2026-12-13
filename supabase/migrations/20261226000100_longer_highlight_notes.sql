-- A note on a highlight may now be 1,000 characters (it was 500): notes are shown with a little Markdown, and links and code take room.
--
-- Only the limit changes: both functions are redefined as in 20261224000100_highlight_notes with 1000 in place of 500. They keep
-- their names and arguments (create or replace keeps who may call them), so the code that is live now works as before.
-- Apply it BEFORE deploying: the new code allows notes that the old functions refuse.

create or replace function public.add_note_highlights(p_note_id uuid, p_items jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  merged jsonb;
  it jsonb;
  clean jsonb;
  words text;
begin
  if (select auth.uid()) is null
     or not exists (select 1 from public.notes n where n.id = p_note_id and n.owner_id = (select auth.uid())) then
    raise exception 'note not found' using errcode = 'P0002';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'invalid highlights' using errcode = '22023';
  end if;

  insert into public.note_highlights (note_id) values (p_note_id) on conflict (note_id) do nothing;
  select h.items into merged from public.note_highlights h where h.note_id = p_note_id for update;

  for it in select e from jsonb_array_elements(p_items) as e loop
    if jsonb_typeof(it) is distinct from 'object'
       or jsonb_typeof(it -> 'id') is distinct from 'string' or char_length(it ->> 'id') not between 1 and 40
       or jsonb_typeof(it -> 'quote') is distinct from 'string' or char_length(btrim(it ->> 'quote')) = 0 or char_length(it ->> 'quote') > 2000
       or jsonb_typeof(it -> 'prefix') is distinct from 'string' or char_length(it ->> 'prefix') > 64
       or jsonb_typeof(it -> 'suffix') is distinct from 'string' or char_length(it ->> 'suffix') > 64
       or jsonb_typeof(it -> 't') is distinct from 'number'
       or (it ? 'n' and case
             when jsonb_typeof(it -> 'n') = 'number' then (it ->> 'n')::numeric not between 0 and 9999 or (it ->> 'n')::numeric <> trunc((it ->> 'n')::numeric)
             else true
           end)
       or (it ? 'note' and (jsonb_typeof(it -> 'note') is distinct from 'string' or char_length(it ->> 'note') > 1000)) then
      raise exception 'invalid highlight' using errcode = '22023';
    end if;
    clean := jsonb_build_object('id', it ->> 'id', 'quote', it ->> 'quote', 'prefix', it ->> 'prefix', 'suffix', it ->> 'suffix', 't', it -> 't');
    if it ? 'n' then
      clean := clean || jsonb_build_object('n', ((it ->> 'n')::numeric)::int);
    end if;
    words := nullif(btrim(it ->> 'note', E' \n\r\t'), '');
    if words is not null then
      clean := clean || jsonb_build_object('note', words);
    end if;
    if not exists (
      select 1 from jsonb_array_elements(merged) e
       where e ->> 'id' = clean ->> 'id'
          or (e ->> 'quote' = clean ->> 'quote' and e ->> 'prefix' = clean ->> 'prefix'
              and (e ->> 'n' is null or clean ->> 'n' is null or e ->> 'n' = clean ->> 'n'))
    ) then
      merged := merged || jsonb_build_array(clean);
    end if;
  end loop;

  if jsonb_array_length(merged) > 200 then
    -- 200 stay, in their order: the ones with a note first, then the newest
    merged := (select jsonb_agg(x.e order by x.ord)
                 from (select e, ord from jsonb_array_elements(merged) with ordinality as t(e, ord)
                        order by (e ? 'note') desc, ord desc limit 200) x);
  end if;

  update public.note_highlights set items = merged, updated_at = now() where note_id = p_note_id;
end;
$$;

create or replace function public.set_note_highlight_note(p_note_id uuid, p_id text, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  cur jsonb;
  words text := nullif(btrim(coalesce(p_note, ''), E' \n\r\t'), '');
begin
  if (select auth.uid()) is null
     or not exists (select 1 from public.notes n where n.id = p_note_id and n.owner_id = (select auth.uid())) then
    raise exception 'note not found' using errcode = 'P0002';
  end if;
  if p_id is null or char_length(p_id) not between 1 and 40 or char_length(coalesce(words, '')) > 1000 then
    raise exception 'invalid note' using errcode = '22023';
  end if;

  select h.items into cur from public.note_highlights h where h.note_id = p_note_id for update;
  if cur is null or not exists (select 1 from jsonb_array_elements(cur) e where e ->> 'id' = p_id) then
    raise exception 'highlight not found' using errcode = 'P0002';
  end if;

  update public.note_highlights h
     set items = (select jsonb_agg(
                    case when t.e ->> 'id' <> p_id then t.e
                         when words is null then t.e - 'note'
                         else t.e || jsonb_build_object('note', words) end
                    order by t.ord)
                    from jsonb_array_elements(cur) with ordinality as t(e, ord)),
         updated_at = now()
   where h.note_id = p_note_id;
end;
$$;

