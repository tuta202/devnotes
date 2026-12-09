-- Highlights remember which copy of a repeated passage they sit on, and a missing field is refused.
--
-- A highlight is a quote plus a little text before and after it. When the same sentence stands in several places with the same words
-- around it (rows of a table, a command repeated), those highlights looked identical and the second one was dropped as "already there".
-- Each highlight can now carry `n`: how many copies of its quote came before it in the article when it was made (0 = the first).
--
--   * add_note_highlights keeps `n` (a whole number from 0 to 9999) and treats two highlights with the same quote and the same words
--     before as the same one only when their `n` is the same too. A highlight made before this migration has no `n` and keeps the old
--     rule: the same quote and prefix is the same highlight.
--   * A missing or null field used to slip through: `jsonb_typeof(null) <> 'string'` is null, not true, and `if null` does not raise.
--     The checks now use `is distinct from`, so a highlight without a quote (or id, prefix, suffix, t) is refused with 22023.
--
-- Backwards compatible: the function keeps its name and arguments, an old client that sends no `n` works as before, and a new client
-- talking to the old function only loses `n`. Apply it BEFORE deploying so nothing is lost. Grants stay as they were (create or replace
-- keeps them): authenticated may execute, public and anon may not.

create or replace function public.add_note_highlights(p_note_id uuid, p_items jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  merged jsonb;
  it jsonb;
  clean jsonb;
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
           end) then
      raise exception 'invalid highlight' using errcode = '22023';
    end if;
    clean := jsonb_build_object('id', it ->> 'id', 'quote', it ->> 'quote', 'prefix', it ->> 'prefix', 'suffix', it ->> 'suffix', 't', it -> 't');
    if it ? 'n' then
      clean := clean || jsonb_build_object('n', ((it ->> 'n')::numeric)::int);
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
    -- the newest 200 stay, in their order
    merged := (select jsonb_agg(x.e order by x.ord)
                 from (select e, ord from jsonb_array_elements(merged) with ordinality as t(e, ord) order by ord desc limit 200) x);
  end if;

  update public.note_highlights set items = merged, updated_at = now() where note_id = p_note_id;
end;
$$;
