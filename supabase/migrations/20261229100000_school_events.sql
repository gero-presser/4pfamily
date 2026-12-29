-- Modul "Schule": Arbeiten und Tests der Kinder.
-- Eltern = aktive Mitglieder mit Rolle 'admin', Kinder = aktive Mitglieder mit Rolle 'reader'.
-- Kinder sehen nur eigene, nicht vergangene Termine (Archiv ist Eltern vorbehalten).

create table public.school_events (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('Arbeit', 'Test')),
  subject text not null check (char_length(btrim(subject)) between 1 and 80),
  event_date date not null,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index school_events_child_date_idx on public.school_events (child_id, event_date);
create index school_events_date_idx on public.school_events (event_date);

create function public.school_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (pg_catalog.now() at time zone 'Europe/Berlin')::date;
$$;

create function public.is_school_child(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members
    where auth_user_id = p_user_id and active = true and role = 'reader'
  );
$$;

revoke execute on function public.school_today() from public, anon;
revoke execute on function public.is_school_child(uuid) from public, anon;
grant execute on function public.school_today() to authenticated;
grant execute on function public.is_school_child(uuid) to authenticated;

create function public.set_school_event_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger school_events_updated_at
before update on public.school_events
for each row execute function public.set_school_event_updated_at();

alter table public.school_events enable row level security;
revoke all on table public.school_events from public, anon, authenticated;
grant select, insert, update, delete on table public.school_events to authenticated;

create policy "school_events parents read" on public.school_events
for select to authenticated using (public.is_admin());
create policy "school_events parents insert" on public.school_events
for insert to authenticated with check (public.is_admin() and public.is_school_child(child_id));
create policy "school_events parents update" on public.school_events
for update to authenticated
using (public.is_admin())
with check (public.is_admin() and public.is_school_child(child_id));
create policy "school_events parents delete" on public.school_events
for delete to authenticated using (public.is_admin());

create policy "school_events child read own upcoming" on public.school_events
for select to authenticated
using (child_id = auth.uid() and public.is_school_child(child_id) and event_date >= public.school_today());
create policy "school_events child insert own upcoming" on public.school_events
for insert to authenticated
with check (child_id = auth.uid() and public.is_school_child(child_id) and event_date >= public.school_today());
create policy "school_events child update own upcoming" on public.school_events
for update to authenticated
using (child_id = auth.uid() and public.is_school_child(child_id) and event_date >= public.school_today())
with check (child_id = auth.uid() and public.is_school_child(child_id) and event_date >= public.school_today());
create policy "school_events child delete own upcoming" on public.school_events
for delete to authenticated
using (child_id = auth.uid() and public.is_school_child(child_id) and event_date >= public.school_today());
