-- Temporary diagnostic access expires automatically at 2027-01-05 00:00 Berlin.
alter table public.good_news_runs alter column berlin_hour drop not null;
alter table public.good_news_runs
  add column run_origin text not null default 'scheduled'
    check (run_origin in ('scheduled', 'manual')),
  add constraint good_news_run_origin_hour check (
    (run_origin = 'scheduled' and berlin_hour is not null)
    or (run_origin = 'manual' and berlin_hour is null)
  );

create table public.ai_manual_requests (
  id uuid primary key default gen_random_uuid(),
  target text not null check (target in ('food', 'news')),
  berlin_date date not null,
  attempt smallint not null check (attempt between 1 and 3),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  news_run_id uuid references public.good_news_runs(id),
  http_request_id bigint,
  unique (target, berlin_date, attempt)
);

alter table public.ai_manual_requests enable row level security;
revoke all on table public.ai_manual_requests from public, anon, authenticated, service_role;

-- Only the database owner can enqueue a request; secrets remain in Vault.
create function public.request_manual_ai_run(p_target text)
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
  if p_target is null or p_target not in ('food', 'news') then
    raise exception 'Unbekannte KI-Funktion';
  end if;
  if pg_catalog.now() >= timestamptz '2027-01-05 00:00:00 Europe/Berlin' then
    raise exception 'Manuelle Diagnose abgelaufen';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('4pfamily-manual-' || p_target));
  if exists (
    select 1 from public.ai_manual_requests
    where target = p_target and claimed_at is null
      and created_at > pg_catalog.now() - interval '5 minutes'
  ) then
    raise exception 'Manuelle Anfrage bereits ausstehend';
  end if;
  if p_target = 'food' and exists (
    select 1 from public.food_suggestions where suggestion_date = v_date
  ) then
    raise exception 'Für heute existiert bereits ein Essenstipp';
  end if;
  select (pg_catalog.count(*) + 1)::smallint into v_attempt
  from public.ai_manual_requests where target = p_target and berlin_date = v_date;
  if v_attempt > 3 then raise exception 'Tageslimit für manuelle Diagnose erreicht'; end if;
  if (select pg_catalog.count(*) from vault.decrypted_secrets where name = '4pfamily_supabase_url' and decrypted_secret <> '') <> 1
    or (select pg_catalog.count(*) from vault.decrypted_secrets where name = '4pfamily_cron_secret' and decrypted_secret <> '') <> 1 then
    raise exception 'Erforderliche Vault-Einträge fehlen oder sind nicht eindeutig';
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets
  where name = '4pfamily_supabase_url' and decrypted_secret <> '';
  select decrypted_secret into v_secret from vault.decrypted_secrets
  where name = '4pfamily_cron_secret' and decrypted_secret <> '';
  insert into public.ai_manual_requests (target, berlin_date, attempt)
  values (p_target, v_date, v_attempt) returning id into v_id;
  select net.http_post(
    url := v_url || case p_target
      when 'food' then '/functions/v1/generate-food-suggestion'
      else '/functions/v1/generate-good-news' end,
    headers := pg_catalog.jsonb_build_object(
      'Authorization', 'Bearer ' || v_secret,
      'Content-Type', 'application/json',
      'X-4Pfamily-Manual-Run', v_id::text
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_http_id;
  update public.ai_manual_requests set http_request_id = v_http_id where id = v_id;
  return v_id;
end;
$$;

-- A ticket is valid once, for one target and for at most five minutes.
create function public.claim_manual_ai_run(p_id uuid, p_target text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_run_id uuid;
begin
  if pg_catalog.now() >= timestamptz '2027-01-05 00:00:00 Europe/Berlin' then return null; end if;
  update public.ai_manual_requests set claimed_at = pg_catalog.now()
  where id = p_id and target = p_target and claimed_at is null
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

revoke all on function public.request_manual_ai_run(text) from public, anon, authenticated, service_role;
revoke all on function public.claim_manual_ai_run(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_manual_ai_run(uuid, text) to service_role;
