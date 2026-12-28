alter table public.ai_manual_requests
  add column preview_result jsonb;

create function public.complete_manual_food_preview(p_id uuid, p_name text, p_reason text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if pg_catalog.now() >= timestamptz '2027-01-01 00:00:00 Europe/Berlin'
    or p_name is null or pg_catalog.char_length(pg_catalog.btrim(p_name)) not between 1 and 120
    or p_reason is null or pg_catalog.char_length(pg_catalog.btrim(p_reason)) not between 1 and 300
  then return false; end if;
  update public.ai_manual_requests
  set preview_result = pg_catalog.jsonb_build_object(
    'name', pg_catalog.btrim(p_name), 'reason', pg_catalog.btrim(p_reason)
  )
  where id = p_id and target = 'food' and is_preview and claimed_at is not null
    and preview_result is null and created_at > pg_catalog.now() - interval '5 minutes'
  returning id into v_id;
  return v_id is not null;
end;
$$;

revoke all on function public.complete_manual_food_preview(uuid, text, text) from public, anon, authenticated;
grant execute on function public.complete_manual_food_preview(uuid, text, text) to service_role;
