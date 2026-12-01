-- DevNotes: notes (Markdown source of truth), one admin, row level security.
--
-- Status of a note:
--   private    only an admin can read it
--   unlisted   anyone with the link can read it (through get_public_note), it is never listed
--   published  public: listed, searchable, indexable
--
-- Markdown is the single source of truth (`content_md`). HTML is never stored: the site renders it on the server and caches
-- the page (ISR); saving a note invalidates that cache.

-- ---------------------------------------------------------------------------------------------
-- Admins: rows are added by hand (see README), never from the app.
-- ---------------------------------------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------------------------
create type public.note_status as enum ('private', 'unlisted', 'published');

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  content_md text not null default '',
  excerpt text not null default '',
  status public.note_status not null default 'private',
  tags text[] not null default '{}',
  search tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint notes_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  constraint notes_title_length check (char_length(btrim(title)) between 1 and 200),
  constraint notes_excerpt_length check (char_length(excerpt) <= 500),
  -- keeps the search vector far below the 1 MB limit of tsvector
  constraint notes_content_length check (char_length(content_md) <= 200000),
  constraint notes_tags_count check (cardinality(tags) <= 10)
);

create index notes_published_idx on public.notes (published_at desc) where status = 'published';
create index notes_updated_idx on public.notes (updated_at desc);
create index notes_tags_idx on public.notes using gin (tags);
create index notes_search_idx on public.notes using gin (search);

-- Keeps updated_at, published_at (set the first time a note is published) and the search vector in step with the row.
-- 'simple' configuration: no stemming, so Vietnamese and code terms are matched as written.
create function public.notes_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  new.search :=
    setweight(to_tsvector('simple', coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(array_to_string(new.tags, ' '), '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(new.content_md, '')), 'C');
  return new;
end;
$$;

create trigger notes_before_write before insert or update on public.notes
  for each row execute function public.notes_before_write();

alter table public.notes enable row level security;
revoke all on public.notes from anon, authenticated;
grant select on public.notes to anon, authenticated;
grant insert, update, delete on public.notes to authenticated;

-- Anyone may read published notes; an admin may read and write everything. Unlisted notes are NOT readable here:
-- they are only reachable by exact slug through get_public_note, so the API cannot be used to list them.
create policy "published notes are public" on public.notes for select to anon, authenticated
  using (status = 'published');
create policy "admin reads all notes" on public.notes for select to authenticated
  using ((select public.is_admin()));
create policy "admin inserts notes" on public.notes for insert to authenticated
  with check ((select public.is_admin()));
create policy "admin updates notes" on public.notes for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin deletes notes" on public.notes for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------------------------
-- Public reads
-- ---------------------------------------------------------------------------------------------

-- One note by slug: published or unlisted. Security definer because unlisted notes have no select policy.
create function public.get_public_note(p_slug text)
returns table (
  id uuid, slug text, title text, content_md text, excerpt text,
  status public.note_status, tags text[], published_at timestamptz, updated_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select n.id, n.slug, n.title, n.content_md, n.excerpt, n.status, n.tags, n.published_at, n.updated_at
  from public.notes n
  where n.slug = p_slug and n.status in ('published', 'unlisted');
$$;
revoke all on function public.get_public_note(text) from public;
grant execute on function public.get_public_note(text) to anon, authenticated;

-- Full-text search over published notes only (even when an admin is signed in).
create function public.search_notes(p_query text, p_limit integer default 20)
returns table (slug text, title text, excerpt text, tags text[], published_at timestamptz, rank real)
language sql stable security invoker set search_path = '' as $$
  select n.slug, n.title, n.excerpt, n.tags, n.published_at, ts_rank(n.search, q.query) as rank
  from public.notes n, websearch_to_tsquery('simple', p_query) as q(query)
  where n.status = 'published' and n.search @@ q.query
  order by rank desc, n.published_at desc
  limit least(greatest(p_limit, 1), 50);
$$;
revoke all on function public.search_notes(text, integer) from public;
grant execute on function public.search_notes(text, integer) to anon, authenticated;

-- Tags of published notes with how many notes use each.
create function public.list_tags()
returns table (tag text, note_count bigint)
language sql stable security invoker set search_path = '' as $$
  select t.tag, count(*) as note_count
  from public.notes n, unnest(n.tags) as t(tag)
  where n.status = 'published'
  group by t.tag
  order by note_count desc, t.tag;
$$;
revoke all on function public.list_tags() from public;
grant execute on function public.list_tags() to anon, authenticated;
