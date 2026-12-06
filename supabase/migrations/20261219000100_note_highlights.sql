-- Highlights that follow you from one device to the next.
--
-- Highlights were kept in the browser (localStorage): a highlight made on the laptop did not exist on the phone. Now the highlights of a
-- note you read on your own reading page are kept in the database, one row per note, as a list (a highlight is a quote with a little of
-- the text before and after it, which is how it finds its place again; see src/lib/highlights.ts).
--
--   * note_highlights: readable by the owner of the note only; nobody writes the table directly. Rows go with the note (cascade).
--   * add_note_highlights(note, items) and remove_note_highlights(note, ids): the only ways to change it. They check that the note is
--     the caller's, keep only the known fields of each highlight (so the column cannot be used to store anything else), refuse a
--     malformed one, skip one that is already there, and keep the newest 200. They change the list inside one statement, so two devices
--     adding at the same moment both keep their highlight (no "last save wins").
--
-- Additive: apply BEFORE deploying. A note shared by link keeps using the visitor's own browser: those highlights are the visitor's.

create table public.note_highlights (
  note_id uuid primary key references public.notes (id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint note_highlights_is_list check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 200),
  constraint note_highlights_size check (octet_length(items::text) <= 700000)
);

alter table public.note_highlights enable row level security;
revoke all on public.note_highlights from anon, authenticated;
grant select on public.note_highlights to authenticated;
create policy "owner reads highlights" on public.note_highlights for select to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));

create function public.add_note_highlights(p_note_id uuid, p_items jsonb)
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
    if jsonb_typeof(it) <> 'object'
       or jsonb_typeof(it -> 'id') <> 'string' or char_length(it ->> 'id') not between 1 and 40
       or jsonb_typeof(it -> 'quote') <> 'string' or char_length(btrim(it ->> 'quote')) = 0 or char_length(it ->> 'quote') > 2000
       or jsonb_typeof(it -> 'prefix') <> 'string' or char_length(it ->> 'prefix') > 64
       or jsonb_typeof(it -> 'suffix') <> 'string' or char_length(it ->> 'suffix') > 64
       or jsonb_typeof(it -> 't') <> 'number' then
      raise exception 'invalid highlight' using errcode = '22023';
    end if;
    clean := jsonb_build_object('id', it ->> 'id', 'quote', it ->> 'quote', 'prefix', it ->> 'prefix', 'suffix', it ->> 'suffix', 't', it -> 't');
    if not exists (
      select 1 from jsonb_array_elements(merged) e
       where e ->> 'id' = clean ->> 'id' or (e ->> 'quote' = clean ->> 'quote' and e ->> 'prefix' = clean ->> 'prefix')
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

create function public.remove_note_highlights(p_note_id uuid, p_ids text[])
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null
     or not exists (select 1 from public.notes n where n.id = p_note_id and n.owner_id = (select auth.uid())) then
    raise exception 'note not found' using errcode = 'P0002';
  end if;
  if p_ids is null or cardinality(p_ids) > 200 then
    raise exception 'invalid ids' using errcode = '22023';
  end if;
  update public.note_highlights h
     set items = coalesce((select jsonb_agg(t.e order by t.ord)
                             from jsonb_array_elements(h.items) with ordinality as t(e, ord)
                            where not (t.e ->> 'id' = any (p_ids))), '[]'::jsonb),
         updated_at = now()
   where h.note_id = p_note_id;
end;
$$;

revoke all on function public.add_note_highlights(uuid, jsonb), public.remove_note_highlights(uuid, text[]) from public, anon;
grant execute on function public.add_note_highlights(uuid, jsonb), public.remove_note_highlights(uuid, text[]) to authenticated;
