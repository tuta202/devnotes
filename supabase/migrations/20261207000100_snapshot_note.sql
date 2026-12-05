-- "Restructure with AI" replaces a note's text with a reorganised version. The history normally keeps one earlier version
-- per 5 minutes (see notes_snapshot), so right after a save the text being replaced could be missing from it.
-- snapshot_note puts the note's CURRENT text into its history now, whatever the 5-minute rule says (and not twice in a row).
-- Admin only. Additive (one new function), so it is safe to apply BEFORE deploying the code that uses it.

create function public.snapshot_note(p_note_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare n public.notes;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into n from public.notes where id = p_note_id;
  if not found then return; end if;

  -- Nothing to add when the newest version in the history is already this text.
  if exists (
    select 1 from public.note_revisions r
     where r.note_id = n.id and (r.title, r.content_md, r.excerpt, r.tags) is not distinct from (n.title, n.content_md, n.excerpt, n.tags)
       and r.created_at = (select max(created_at) from public.note_revisions where note_id = n.id)
  ) then return; end if;

  insert into public.note_revisions (note_id, title, content_md, excerpt, tags, content_length)
  values (n.id, n.title, n.content_md, n.excerpt, n.tags, char_length(n.content_md));

  delete from public.note_revisions
   where note_id = n.id
     and id not in (select id from public.note_revisions where note_id = n.id order by created_at desc limit 50);
end $$;

revoke all on function public.snapshot_note(uuid) from public, anon;
grant execute on function public.snapshot_note(uuid) to authenticated;
