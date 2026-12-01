-- Daily review e-mail: the server needs to know which notes are due, but the review schedule is admin-only (RLS) and the
-- Vercel project must NOT hold the service-role key. This function is the narrow door: it returns only the due list
-- (id, title, due date) and only to a caller who knows the digest token. The database stores just the SHA-256 of the token.
-- Additive: nothing existing changes.

create table public.private_config (
  key text primary key,
  value text not null
);
alter table public.private_config enable row level security; -- no policies: the API can never read it
revoke all on public.private_config from public, anon, authenticated;

create function public.review_digest(p_token text, p_today date)
returns table (note_id uuid, title text, due_on date)
language plpgsql stable security definer set search_path = '' as $$
begin
  -- A wrong or missing token gets an empty answer, not an error, so nothing can be learned from it.
  if p_token is null or char_length(p_token) < 16 or not exists (
    select 1 from public.private_config c
    where c.key = 'digest_token_sha256' and c.value = encode(sha256(convert_to(p_token, 'utf8')), 'hex')
  ) then
    return;
  end if;

  return query
    select r.note_id, n.title, r.due_on
    from public.note_reviews r
    join public.notes n on n.id = r.note_id
    where r.due_on <= p_today
    order by r.due_on, n.title
    limit 50;
end;
$$;
revoke all on function public.review_digest(text, date) from public;
grant execute on function public.review_digest(text, date) to anon, authenticated;
