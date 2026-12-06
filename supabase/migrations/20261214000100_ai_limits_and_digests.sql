-- People (step 4): a daily AI allowance for each person, and the daily review e-mail for each person who asks for it.
--
-- AI runs on the owner's key and money, so every use that really calls the model is counted against the person who clicked, in the database,
-- where the count cannot be skipped by a request that bypasses the page:
--
--   user_settings   per person: ai_per_day (0 = AI is off for them, which is what a new person gets; the owner of the site is not limited) and
--                   review_email (whether they want the daily e-mail of notes to read again)
--   ai_usage        per person and day (Vietnam time, like the review schedule): how many uses and how many tokens
--   ai_spend()      takes one use if the person has one left, atomically (two clicks at once cannot both take the last one)
--   ai_refund(), ai_add_tokens()    give a use back when the model call failed; add what a call cost
--   my_account()    what the person sees on their Account page: their e-mail preference and their allowance
--   set_my_review_email(on)         the person's own switch
--   admin_set_ai_limit, admin_ai_overview      the owner sets a person's allowance and sees uses and tokens (never any note)
--   review_digest_people(token, today)         the notes due, grouped by person, for the people who want the e-mail (and the owner, as before)
--
-- Both tables are readable and writable only through these functions (no policy, no grant). Additive: safe to apply BEFORE deploying the code.

create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ai_per_day integer not null default 0 check (ai_per_day between 0 and 500),
  review_email boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  calls integer not null default 0 check (calls >= 0),
  tokens bigint not null default 0 check (tokens >= 0),
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- The owner already gets the daily e-mail today: that does not change.
insert into public.user_settings (user_id, review_email) select a.user_id, true from public.admins a
on conflict (user_id) do update set review_email = true;

-- ───────────── The allowance ─────────────
create function public.ai_spend()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_limit integer;
  v_calls integer;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if public.is_admin() then v_limit := null; -- the owner of the site is not limited (it is their key)
  else v_limit := coalesce((select s.ai_per_day from public.user_settings s where s.user_id = uid), 0);
  end if;

  insert into public.ai_usage (user_id, day) values (uid, v_day) on conflict do nothing;
  -- One statement checks and takes: a second request at the same moment waits for the row and sees the new count.
  update public.ai_usage u set calls = u.calls + 1
   where u.user_id = uid and u.day = v_day and (v_limit is null or u.calls < v_limit)
  returning u.calls into v_calls;
  if not found then
    return jsonb_build_object('allowed', false, 'limit', v_limit, 'used', (select u.calls from public.ai_usage u where u.user_id = uid and u.day = v_day));
  end if;
  delete from public.ai_usage where user_id = uid and day < v_day - 60;
  return jsonb_build_object('allowed', true, 'limit', v_limit, 'used', v_calls);
end $$;

create function public.ai_refund()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  update public.ai_usage set calls = greatest(calls - 1, 0)
   where user_id = auth.uid() and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date;
end $$;

create function public.ai_add_tokens(p_tokens integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  update public.ai_usage set tokens = tokens + least(greatest(coalesce(p_tokens, 0), 0), 2000000)
   where user_id = auth.uid() and day = (now() at time zone 'Asia/Ho_Chi_Minh')::date;
end $$;

-- What the person sees about themselves.
create function public.my_account()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_owner boolean;
  v_limit integer;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  v_owner := public.is_admin();
  v_limit := coalesce((select s.ai_per_day from public.user_settings s where s.user_id = uid), 0);
  return jsonb_build_object(
    'review_email', coalesce((select s.review_email from public.user_settings s where s.user_id = uid), false),
    'owner', v_owner,
    'ai_limit', case when v_owner then null else v_limit end,
    'ai_used', coalesce((select u.calls from public.ai_usage u where u.user_id = uid and u.day = v_day), 0)
  );
end $$;

create function public.set_my_review_email(p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  insert into public.user_settings (user_id, review_email) values (auth.uid(), coalesce(p_on, false))
  on conflict (user_id) do update set review_email = excluded.review_email, updated_at = now();
end $$;

-- ───────────── The owner's view and setting ─────────────
create function public.admin_set_ai_limit(p_user_id uuid, p_limit integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then raise exception 'user not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.admins where user_id = p_user_id) then raise exception 'cannot manage an administrator here' using errcode = '22023'; end if;
  if p_limit is null or p_limit < 0 or p_limit > 500 then raise exception 'invalid limit' using errcode = '22023'; end if;
  insert into public.user_settings (user_id, ai_per_day) values (p_user_id, p_limit)
  on conflict (user_id) do update set ai_per_day = excluded.ai_per_day, updated_at = now();
end $$;

-- Per person: the allowance, today's uses, and the last seven days (uses and tokens). Counts only: nothing about what anybody wrote.
create function public.admin_ai_overview()
returns table (user_id uuid, ai_per_day integer, used_today integer, calls_7d integer, tokens_7d bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select u.id,
           coalesce((select s.ai_per_day from public.user_settings s where s.user_id = u.id), 0),
           coalesce((select x.calls from public.ai_usage x where x.user_id = u.id and x.day = v_day), 0),
           coalesce((select sum(x.calls)::integer from public.ai_usage x where x.user_id = u.id and x.day > v_day - 7), 0),
           coalesce((select sum(x.tokens) from public.ai_usage x where x.user_id = u.id and x.day > v_day - 7), 0)::bigint
      from auth.users u
     order by u.created_at desc;
end $$;

-- ───────────── The daily e-mail, one per person ─────────────
-- Same door as review_digest (only a caller who knows the cron token gets an answer), but grouped by person and only for people who asked for it.
-- Each person's rows hold their own notes only. At most 50 notes a person and 200 people.
create function public.review_digest_people(p_token text, p_today date)
returns table (user_id uuid, email text, is_owner boolean, note_id uuid, title text, due_on date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_token is null or char_length(p_token) < 16 or not exists (
    select 1 from public.private_config c
    where c.key = 'digest_token_sha256' and c.value = encode(sha256(convert_to(p_token, 'utf8')), 'hex')
  ) then
    return;
  end if;

  return query
    select d.user_id, d.email, d.is_owner, d.note_id, d.title, d.due_on
    from (
      select n.owner_id as user_id, u.email::text as email,
             exists (select 1 from public.admins a where a.user_id = n.owner_id) as is_owner,
             r.note_id, n.title, r.due_on,
             row_number() over (partition by n.owner_id order by r.due_on, n.title) as rn,
             dense_rank() over (order by n.owner_id) as person
        from public.note_reviews r
        join public.notes n on n.id = r.note_id
        join auth.users u on u.id = n.owner_id
        join public.user_settings s on s.user_id = n.owner_id and s.review_email
       where r.due_on <= p_today
    ) d
    where d.rn <= 50 and d.person <= 200
    order by d.user_id, d.due_on, d.title;
end $$;

-- ───────────── The activity log learns one more action ─────────────
alter table public.admin_audit drop constraint admin_audit_action_check;
alter table public.admin_audit add constraint admin_audit_action_check
  check (action in ('user_created', 'password_reset', 'email_changed', 'user_deleted', 'ai_limit_changed'));

revoke all on function public.ai_spend(), public.ai_refund(), public.ai_add_tokens(integer), public.my_account(), public.set_my_review_email(boolean),
  public.admin_set_ai_limit(uuid, integer), public.admin_ai_overview() from public, anon;
grant execute on function public.ai_spend(), public.ai_refund(), public.ai_add_tokens(integer), public.my_account(), public.set_my_review_email(boolean),
  public.admin_set_ai_limit(uuid, integer), public.admin_ai_overview() to authenticated;
revoke all on function public.review_digest_people(text, date) from public;
grant execute on function public.review_digest_people(text, date) to anon, authenticated;
