-- People (step 3 of "more than one person can use DevNotes"): the owner of the site creates the accounts of the people they invite.
--
-- Accounts are made and changed by the server with the service-role key (Auth Admin API), after it has checked that the caller is the
-- owner of the site (a row in `admins`). What the database adds here is the part that must not trust the server alone:
--
--   admin_list_users, admin_get_user   who has an account (e-mail, dates, whether they are the owner). NOT how many notes they have, and never
--                                      what is in them: a person's notes are theirs, the owner of the site included.
--   admin_revoke_sessions              ends every session of a person (after a password reset or an e-mail change). The owner cannot be targeted.
--   admin_audit, admin_log, admin_list_audit
--                                      a record of who created, changed or deleted which account. Written and read only by the owner; nobody can
--                                      edit or delete a line through the API; it has no foreign keys so it outlives the accounts it mentions.
--
-- Additive (new table and functions): safe to apply BEFORE deploying the code that uses them.

create table public.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,                 -- no foreign key on purpose: the record must outlive the accounts it mentions
  actor_email text,
  action text not null check (action in ('user_created', 'password_reset', 'email_changed', 'user_deleted')),
  target_id uuid,
  target_email text,
  details jsonb not null default '{}'
);
create index admin_audit_at_idx on public.admin_audit (at desc);

alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;  -- no policy and no grant: only the functions below touch it

-- Append one entry. Only the owner of the site may call it; the actor is always the caller, never a parameter.
create function public.admin_log(p_action text, p_target_id uuid, p_target_email text, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  insert into public.admin_audit (actor_id, actor_email, action, target_id, target_email, details)
  values (auth.uid(), (select u.email::text from auth.users u where u.id = auth.uid()), p_action, p_target_id,
          left(p_target_email, 254), coalesce(p_details, '{}'));
end $$;

create function public.admin_list_audit(p_limit int default 50)
returns table (at timestamptz, actor_email text, action text, target_email text, details jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select a.at, a.actor_email, a.action, a.target_email, a.details
      from public.admin_audit a
     order by a.at desc, a.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- Everybody who has an account. Their notes are not part of this.
create function public.admin_list_users()
returns table (id uuid, email text, created_at timestamptz, last_active timestamptz, is_admin boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, u.created_at,
           greatest(u.last_sign_in_at, (select max(s.refreshed_at at time zone 'UTC') from auth.sessions s where s.user_id = u.id)),
           exists (select 1 from public.admins a where a.user_id = u.id)
      from auth.users u
     order by u.created_at desc;
end $$;

create function public.admin_get_user(p_user_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u record;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select id, email::text as email, created_at, last_sign_in_at into u from auth.users where id = p_user_id;
  if not found then raise exception 'user not found' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'is_admin', exists (select 1 from public.admins a where a.user_id = u.id)
  );
end $$;

-- End every session of a person. Deleting the sessions also deletes their refresh tokens, so no device can renew its access: the sign-in
-- screen comes back within the access token's remaining life (at most an hour). The owner of the site cannot be targeted.
create function public.admin_revoke_sessions(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if exists (select 1 from public.admins where user_id = p_user_id) then
    raise exception 'cannot manage an administrator here' using errcode = '22023';
  end if;
  delete from auth.sessions where user_id = p_user_id;
end $$;

revoke all on function public.admin_log(text, uuid, text, jsonb), public.admin_list_audit(int), public.admin_list_users(),
  public.admin_get_user(uuid), public.admin_revoke_sessions(uuid) from public, anon;
grant execute on function public.admin_log(text, uuid, text, jsonb), public.admin_list_audit(int), public.admin_list_users(),
  public.admin_get_user(uuid), public.admin_revoke_sessions(uuid) to authenticated;
