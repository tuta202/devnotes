-- A note shared by link is opened by a random token, not by its slug.
--
-- Until now `/p/<slug>` opened an unlisted note, and a slug comes from the title ("kubernetes-networking"): anybody who could guess a
-- title could open the note, so "anyone with the link" was really "anyone who can guess". And because slugs of shared notes had to be
-- unique across ALL people, saving a note could answer "this slug is already used", which told one person that somebody else shares a
-- note with that slug.
--
--   * notes.share_token: 32 random hex characters (a uuid without dashes: 122 random bits), present exactly while the note is unlisted.
--     The database alone decides it (a trigger): a client cannot choose it, keep it after unsharing, or copy it onto another note.
--   * get_shared_note(token): what a visitor may read, and only that: title, text, summary, date. No id, slug, tags or series.
--   * renew_share_link(note id): a new token for a shared note, so the old link stops working (the owner only).
--   * Sharing or stopping to share is not an edit: it no longer changes the note's "updated" date.
--
-- Safe to apply BEFORE deploying: the code that is running keeps working (it still opens notes by slug through get_public_note, and
-- its saves get a token from the trigger). The next migration (20261215000200) removes get_public_note and the global slug rule: apply it
-- AFTER the deploy.

alter table public.notes add column share_token text;
alter table public.notes add constraint notes_share_token_format check (share_token ~ '^[0-9a-f]{32}$');

create or replace function public.notes_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- The token follows the status and nothing else: made here when the note becomes unlisted, kept while it stays unlisted, gone when it
  -- is private again. Whatever a client sends for it is ignored.
  if new.status = 'unlisted' then
    if tg_op = 'INSERT' or old.share_token is null then
      new.share_token := replace(gen_random_uuid()::text, '-', '');
    else
      new.share_token := old.share_token;
    end if;
  else
    new.share_token := null;
  end if;

  -- Moving a post inside its series, or sharing / unsharing it, does not touch its text: it is not an edit.
  if tg_op = 'UPDATE'
     and (new.series_order is distinct from old.series_order or new.status is distinct from old.status or new.share_token is distinct from old.share_token)
     and (new.slug, new.title, new.content_md, new.excerpt, new.tags, new.series_title, new.series_slug)
         is not distinct from
         (old.slug, old.title, old.content_md, old.excerpt, old.tags, old.series_title, old.series_slug) then
    new.updated_at := old.updated_at;
    new.search := old.search;
    return new;
  end if;

  new.updated_at := now();
  new.search := public.notes_search_vector(new.title, new.tags, new.content_md);
  return new;
end;
$$;
revoke all on function public.notes_before_write() from public, anon, authenticated;

-- Every note that is shared now gets its token, without stamping it as edited just now.
alter table public.notes disable trigger notes_before_write;
update public.notes set share_token = replace(gen_random_uuid()::text, '-', '') where status = 'unlisted' and share_token is null;
alter table public.notes enable trigger notes_before_write;

create unique index notes_share_token_key on public.notes (share_token) where share_token is not null;
alter table public.notes add constraint notes_share_token_matches_status check ((status = 'unlisted') = (share_token is not null));

-- What a visitor with a link can read.
create function public.get_shared_note(p_token text)
returns table (title text, content_md text, excerpt text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.title, n.content_md, n.excerpt, n.updated_at
    from public.notes n
   where n.share_token = p_token and n.status = 'unlisted';
$$;
revoke all on function public.get_shared_note(text) from public;
grant execute on function public.get_shared_note(text) to anon, authenticated;

-- A new link for a note that is shared: the old one stops working. Row level security decides whose note it is (security invoker), so
-- somebody else's note, a private note and a missing note all give null.
create function public.renew_share_link(p_note_id uuid)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_token text;
begin
  update public.notes set status = 'private'
   where id = p_note_id and status = 'unlisted' and owner_id = (select auth.uid());
  if not found then
    return null;
  end if;
  update public.notes set status = 'unlisted'
   where id = p_note_id and owner_id = (select auth.uid())
   returning share_token into v_token;
  return v_token;
end;
$$;
revoke all on function public.renew_share_link(uuid) from public, anon;
grant execute on function public.renew_share_link(uuid) to authenticated;
