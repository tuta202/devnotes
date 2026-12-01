-- Phase 3: series (a numbered group of notes) and revision history.

-- ---------------------------------------------------------------------------------------------
-- Series. A note belongs to at most one series. The title is what readers see, the slug is derived from it by the app
-- (and is what links use); series_order is the position inside the series.
-- ---------------------------------------------------------------------------------------------
alter table public.notes
  add column series_title text,
  add column series_slug text,
  add column series_order integer;

alter table public.notes
  add constraint notes_series_both check ((series_title is null) = (series_slug is null)),
  add constraint notes_series_slug_format check (series_slug is null or (series_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(series_slug) <= 100)),
  add constraint notes_series_title_length check (series_title is null or char_length(btrim(series_title)) between 1 and 100),
  add constraint notes_series_order_range check (series_order is null or series_order between 0 and 9999);

create index notes_series_idx on public.notes (series_slug, series_order) where series_slug is not null;

-- get_public_note gains the series columns (a function's result type cannot change in place).
drop function public.get_public_note(text);
create function public.get_public_note(p_slug text)
returns table (
  id uuid, slug text, title text, content_md text, excerpt text,
  status public.note_status, tags text[], published_at timestamptz, updated_at timestamptz,
  series_title text, series_slug text, series_order integer
)
language sql stable security definer set search_path = '' as $$
  select n.id, n.slug, n.title, n.content_md, n.excerpt, n.status, n.tags, n.published_at, n.updated_at,
         n.series_title, n.series_slug, n.series_order
  from public.notes n
  where n.slug = p_slug and n.status in ('published', 'unlisted');
$$;
revoke all on function public.get_public_note(text) from public;
grant execute on function public.get_public_note(text) to anon, authenticated;

-- The published notes of one series, in reading order.
create function public.get_series(p_slug text)
returns table (slug text, title text, excerpt text, tags text[], series_title text, series_order integer, published_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select n.slug, n.title, n.excerpt, n.tags, n.series_title, n.series_order, n.published_at
  from public.notes n
  where n.status = 'published' and n.series_slug = p_slug
  order by n.series_order nulls last, n.published_at, n.slug;
$$;
revoke all on function public.get_series(text) from public;
grant execute on function public.get_series(text) to anon, authenticated;

-- Every series that has at least one published note.
create function public.list_series()
returns table (series_slug text, series_title text, note_count bigint, last_published timestamptz)
language sql stable security invoker set search_path = '' as $$
  select n.series_slug, min(n.series_title) as series_title, count(*) as note_count, max(n.published_at) as last_published
  from public.notes n
  where n.status = 'published' and n.series_slug is not null
  group by n.series_slug
  order by last_published desc;
$$;
revoke all on function public.list_series() from public;
grant execute on function public.list_series() to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Revision history: the state a note had before a save changed its text. At most one snapshot every 5 minutes (a burst of
-- Ctrl+S keeps the state from before the burst) and the newest 50 per note are kept. Only an admin can read them.
-- ---------------------------------------------------------------------------------------------
create table public.note_revisions (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes (id) on delete cascade,
  title text not null,
  content_md text not null,
  excerpt text not null,
  tags text[] not null,
  content_length integer not null,
  created_at timestamptz not null default now()
);
create index note_revisions_note_idx on public.note_revisions (note_id, created_at desc);

alter table public.note_revisions enable row level security;
revoke all on public.note_revisions from anon, authenticated;
grant select on public.note_revisions to authenticated;
create policy "admin reads revisions" on public.note_revisions for select to authenticated
  using ((select public.is_admin()));

create function public.notes_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.title, old.content_md, old.excerpt, old.tags) is distinct from (new.title, new.content_md, new.excerpt, new.tags)
     and not exists (select 1 from public.note_revisions r where r.note_id = old.id and r.created_at > now() - interval '5 minutes') then
    insert into public.note_revisions (note_id, title, content_md, excerpt, tags, content_length)
    values (old.id, old.title, old.content_md, old.excerpt, old.tags, char_length(old.content_md));

    delete from public.note_revisions
    where note_id = old.id
      and id not in (select id from public.note_revisions where note_id = old.id order by created_at desc limit 50);
  end if;
  return new;
end;
$$;
revoke all on function public.notes_snapshot() from public, anon, authenticated;

create trigger notes_snapshot before update on public.notes
  for each row execute function public.notes_snapshot();
