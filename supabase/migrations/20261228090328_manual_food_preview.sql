alter table public.ai_manual_requests
  add column is_preview boolean not null default false;

create or replace function public.claim_manual_ai_run(p_id uuid, p_target text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_run_id uuid;
begin
  if pg_catalog.now() >= timestamptz '2027-01-01 00:00:00 Europe/Berlin' then return null; end if;
  update public.ai_manual_requests set claimed_at = pg_catalog.now()
  where id = p_id and target = p_target and not is_preview and claimed_at is null
    and created_at > pg_catalog.now() - interval '5 minutes'
  returning id into v_id;
  if v_id is null then return null; end if;
  if p_target = 'news' then
    insert into public.good_news_runs (berlin_date, berlin_hour, run_origin)
    values ((pg_catalog.now() at time zone 'Europe/Berlin')::date, null, 'manual')
    returning id into v_run_id;
    update public.ai_manual_requests set news_run_id = v_run_id where id = v_id;
  end if;
  return pg_catalog.jsonb_build_object('run_id', v_run_id);
end;
$$;

create function public.claim_manual_food_preview(p_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if pg_catalog.now() >= timestamptz '2027-01-01 00:00:00 Europe/Berlin' then return false; end if;
  update public.ai_manual_requests set claimed_at = pg_catalog.now()
  where id = p_id and target = 'food' and is_preview and claimed_at is null
    and created_at > pg_catalog.now() - interval '5 minutes'
  returning id into v_id;
  return v_id is not null;
end;
$$;

create function public.request_manual_food_preview()
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_date date := (pg_catalog.now() at time zone 'Europe/Berlin')::date;
  v_id uuid;
  v_attempt smallint;
  v_url text;
  v_secret text;
  v_http_id bigint;
begin
  if pg_catalog.now() >= timestamptz '2027-01-01 00:00:00 Europe/Berlin' then
    raise exception 'Manuelle Diagnose abgelaufen';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('4pfamily-manual-food'));
  if (select pg_catalog.count(*) from public.ai_manual_requests where target = 'food') >= 100 then
    raise exception 'Gesamtlimit für manuelle Diagnose erreicht';
  end if;
  if exists (
    select 1 from public.ai_manual_requests
    where target = 'food' and claimed_at is null
      and created_at > pg_catalog.now() - interval '5 minutes'
  ) then
    raise exception 'Manuelle Anfrage bereits ausstehend';
  end if;
  if (select pg_catalog.count(*) from vault.decrypted_secrets where name = '4pfamily_supabase_url' and decrypted_secret <> '') <> 1
    or (select pg_catalog.count(*) from vault.decrypted_secrets where name = '4pfamily_cron_secret' and decrypted_secret <> '') <> 1 then
    raise exception 'Erforderliche Vault-Einträge fehlen oder sind nicht eindeutig';
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets
  where name = '4pfamily_supabase_url' and decrypted_secret <> '';
  select decrypted_secret into v_secret from vault.decrypted_secrets
  where name = '4pfamily_cron_secret' and decrypted_secret <> '';
  select (pg_catalog.count(*) + 1)::smallint into v_attempt
  from public.ai_manual_requests where target = 'food' and berlin_date = v_date;
  insert into public.ai_manual_requests (target, berlin_date, attempt, is_preview)
  values ('food', v_date, v_attempt, true) returning id into v_id;
  select net.http_post(
    url := v_url || '/functions/v1/generate-food-suggestion',
    headers := pg_catalog.jsonb_build_object(
      'Authorization', 'Bearer ' || v_secret,
      'Content-Type', 'application/json',
      'X-4Pfamily-Manual-Run', v_id::text,
      'X-4Pfamily-Food-Preview', 'true'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_http_id;
  update public.ai_manual_requests set http_request_id = v_http_id where id = v_id;
  return v_id;
end;
$$;

revoke all on function public.request_manual_food_preview() from public, anon, authenticated, service_role;
revoke all on function public.claim_manual_ai_run(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_manual_ai_run(uuid, text) to service_role;
revoke all on function public.claim_manual_food_preview(uuid) from public, anon, authenticated;
grant execute on function public.claim_manual_food_preview(uuid) to service_role;
