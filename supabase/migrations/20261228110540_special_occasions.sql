create table public.special_annual_events (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (char_length(btrim(label)) between 1 and 120),
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  category text not null check (category in ('family', 'occasion')),
  lead_days smallint not null check (lead_days between 0 and 10)
);
insert into public.special_annual_events (label, month, day, category, lead_days) values
  ('Halloween', 10, 31, 'occasion', 3),
  ('Weihnachten', 12, 24, 'occasion', 3),
  ('Silvester', 12, 31, 'occasion', 3);

create table public.special_event_dismissals (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null check (char_length(event_key) between 1 and 160),
  event_date date not null,
  dismissed_at timestamptz not null default now(),
  primary key (user_id, event_key, event_date)
);

create table public.calendar_nrw_cache (
  id boolean primary key default true check (id),
  events jsonb not null default '[]'::jsonb check (jsonb_typeof(events) = 'array'),
  valid_from date,
  valid_to date,
  refreshed_at timestamptz,
  attempted_at timestamptz
);
insert into public.calendar_nrw_cache (id) values (true);

alter table public.special_annual_events enable row level security;
alter table public.special_event_dismissals enable row level security;
alter table public.calendar_nrw_cache enable row level security;
revoke all on public.special_annual_events, public.special_event_dismissals, public.calendar_nrw_cache
  from public, anon, authenticated, service_role;
grant select on public.special_annual_events to authenticated;
grant select, insert on public.special_event_dismissals to authenticated;
grant select, update on public.calendar_nrw_cache to service_role;

create policy "annual events for members" on public.special_annual_events
for select to authenticated using (public.is_active_member());
create policy "own occasion dismissals read" on public.special_event_dismissals
for select to authenticated using (user_id = auth.uid() and public.is_active_member());
create policy "own occasion dismissals insert" on public.special_event_dismissals
for insert to authenticated with check (user_id = auth.uid() and public.is_active_member());

create function public.reserve_calendar_nrw_refresh()
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_id boolean;
begin
  update public.calendar_nrw_cache set attempted_at = pg_catalog.now()
  where id = true and (attempted_at is null or attempted_at < pg_catalog.now() - interval '10 minutes')
  returning id into v_id;
  return v_id is true;
end;
$$;
revoke all on function public.reserve_calendar_nrw_refresh() from public, anon, authenticated;
grant execute on function public.reserve_calendar_nrw_refresh() to service_role;
