-- reorder_series no longer returns anything.
--
-- It used to hand back the slugs of the series' public and unlisted posts so that their cached pages could be refreshed (those pages
-- showed a series box). The shared page shows nothing about series any more and the app ignores the answer. Same checks, same single
-- UPDATE, same lock as before; only the return type changes, so the function is dropped and made again (a return type cannot be
-- replaced). The app only looks at the error, so this can be applied before or after the deploy.

drop function public.reorder_series(text, uuid[]);
CREATE OR REPLACE FUNCTION public.reorder_series(p_series_slug text, p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  me uuid := (select auth.uid());
  total integer;
  matched integer;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_series_slug is null or p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then
    raise exception 'invalid series or list' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'a post is listed twice' using errcode = '22023';
  end if;

  -- Serialise concurrent saves of the same series (of this person).
  perform 1 from public.notes n where n.owner_id = me and n.series_slug = p_series_slug order by n.id for update;
  select count(*) into total from public.notes n where n.owner_id = me and n.series_slug = p_series_slug;
  select count(*) into matched from public.notes n where n.owner_id = me and n.series_slug = p_series_slug and n.id = any (p_ids);
  if total <> cardinality(p_ids) or matched <> cardinality(p_ids) then
    raise exception 'the series has changed' using errcode = '22023';
  end if;

  update public.notes n
     set series_order = o.pos::integer
    from unnest(p_ids) with ordinality as o(id, pos)
   where n.id = o.id and n.owner_id = me and n.series_slug = p_series_slug and n.series_order is distinct from o.pos::integer;

end;
$function$;

revoke all on function public.reorder_series(text, uuid[]) from public, anon;
grant execute on function public.reorder_series(text, uuid[]) to authenticated;
