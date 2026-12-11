-- "Read" marks: a person can see which of their posts they have already read, on every device.
--
-- A row means "the owner has read this post"; no row means not read yet. One row per post (the owner is the owner of the post, so the
-- table carries no user column of its own). The time is when it was first marked, kept for the day it is needed (nothing reads it yet).
--
--   * note_reads: readable, insertable and deletable by the owner of the note only, through row level security; nobody can change a row
--     (no update right at all) and the only column a client may set is note_id, so the time cannot be chosen. `anon` has no right.
--     Rows go with the note (cascade).
--   * Marking is not an edit: the table is separate from `notes`, so the "updated" date and the search column of the post are never
--     touched, and neither notes_before_write nor search_my_notes had to change.
--
-- Additive: apply BEFORE deploying (the code reads and writes the new table; applied after, reading a post fails to save the mark).

create table public.note_reads (
  note_id uuid primary key references public.notes (id) on delete cascade,
  read_at timestamptz not null default now()
);

alter table public.note_reads enable row level security;
revoke all on public.note_reads from anon, authenticated;
grant select, delete on public.note_reads to authenticated;
grant insert (note_id) on public.note_reads to authenticated;

create policy "owner reads marks" on public.note_reads for select to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));
create policy "owner marks as read" on public.note_reads for insert to authenticated
  with check (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));
create policy "owner marks as unread" on public.note_reads for delete to authenticated
  using (exists (select 1 from public.notes n where n.id = note_id and n.owner_id = (select auth.uid())));
