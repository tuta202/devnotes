-- Review reminders: the owner marks a note "to revisit" and is reminded to read it again after growing gaps
-- (1, 3, 7, 14, 30, 60, 120 days). A row exists only for notes that are in the schedule. The table is separate from `notes`
-- so the schedule is never readable through the public API and saving a review never changes a note's "updated" date.
-- Additive: code that does not know this table keeps working.

create table public.note_reviews (
  note_id uuid primary key references public.notes (id) on delete cascade,
  step integer not null default 0 check (step between 0 and 20),
  due_on date not null,
  last_reviewed_on date,
  review_count integer not null default 0 check (review_count >= 0),
  created_at timestamptz not null default now()
);

create index note_reviews_due_idx on public.note_reviews (due_on);

alter table public.note_reviews enable row level security;
revoke all on public.note_reviews from anon, authenticated;
grant select, insert, update, delete on public.note_reviews to authenticated;

-- Only the admin can read or change the schedule; the public (anon) role has no access at all.
create policy "admin reads reviews" on public.note_reviews for select to authenticated using ((select public.is_admin()));
create policy "admin adds reviews" on public.note_reviews for insert to authenticated with check ((select public.is_admin()));
create policy "admin updates reviews" on public.note_reviews for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin deletes reviews" on public.note_reviews for delete to authenticated using ((select public.is_admin()));
