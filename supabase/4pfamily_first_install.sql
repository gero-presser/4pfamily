-- 4Pfamily Erstinstallation
-- Diese Datei ist für genau eine kontrollierte Ausführung in einem Test- oder
-- neu eingerichteten Projekt vorgesehen. Vor Produktion: Backup/Restore prüfen.
-- Bestehende Daten werden nicht gelöscht.

begin;

create table if not exists public.family_members (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  role text not null check (role in ('admin', 'reader')),
  active boolean not null default true,
  unique (name)
);

create table if not exists public.evening_walks (
  walk_date date primary key,
  participation text not null check (participation in ('nick', 'bob', 'both', 'none')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  fairness_start_date date
);

insert into public.app_settings(id, fairness_start_date)
values (true, null)
on conflict (id) do nothing;

create or replace function public.set_evening_walk_audit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists evening_walks_audit on public.evening_walks;
create trigger evening_walks_audit
before insert or update on public.evening_walks
for each row execute function public.set_evening_walk_audit();

create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members
    where auth_user_id = auth.uid() and active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members
    where auth_user_id = auth.uid() and active = true and role = 'admin'
  );
$$;

revoke execute on function public.is_active_member() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_active_member() to authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.family_members enable row level security;
alter table public.evening_walks enable row level security;
alter table public.app_settings enable row level security;

revoke all on table public.family_members from anon, authenticated;
revoke all on table public.evening_walks from anon, authenticated;
revoke all on table public.app_settings from anon, authenticated;

grant select on table public.family_members to authenticated;
grant select on table public.evening_walks to authenticated;
grant select on table public.app_settings to authenticated;
grant insert, update, delete on table public.evening_walks to authenticated;
grant update on table public.app_settings to authenticated;

drop policy if exists "family_members own row" on public.family_members;
create policy "family_members own row"
on public.family_members for select to authenticated
using (auth_user_id = auth.uid() and active);

drop policy if exists "evening_walks members read" on public.evening_walks;
create policy "evening_walks members read"
on public.evening_walks for select to authenticated
using (public.is_active_member());

drop policy if exists "evening_walks admins insert" on public.evening_walks;
create policy "evening_walks admins insert"
on public.evening_walks for insert to authenticated
with check (public.is_admin());

drop policy if exists "evening_walks admins update" on public.evening_walks;
create policy "evening_walks admins update"
on public.evening_walks for update to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "evening_walks admins delete" on public.evening_walks;
create policy "evening_walks admins delete"
on public.evening_walks for delete to authenticated
using (public.is_admin());

drop policy if exists "settings members read" on public.app_settings;
create policy "settings members read"
on public.app_settings for select to authenticated
using (public.is_active_member());

drop policy if exists "settings admins update" on public.app_settings;
create policy "settings admins update"
on public.app_settings for update to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Einmalige Freigabe: Vor Ausführung die Platzhalter durch echte bestehende
-- Auth-User-UUIDs ersetzen. Nicht eingetragene Platzhalter bleiben bewusst leer.
-- Dieses Bootstrap führt keine Auth-Account-Erstellung durch.
do $$
declare
  gero_id text := 'd323a872-b24c-421f-a946-825759557227';
  ivonne_id text := '<IVONNE_AUTH_USER_UUID>';
  nick_id text := '<NICK_AUTH_USER_UUID>';
  bob_id text := '<BOBIN_AUTH_USER_UUID>';
begin
  if gero_id !~ '^<[A-Z_]+>$' then
    insert into public.family_members(auth_user_id,name,role,active)
    values (gero_id::uuid,'Gero','admin',true)
    on conflict (auth_user_id) do update set name=excluded.name, role='admin', active=true;
  end if;
  if ivonne_id !~ '^<[A-Z_]+>$' then
    insert into public.family_members(auth_user_id,name,role,active)
    values (ivonne_id::uuid,'Ivonne','admin',true)
    on conflict (auth_user_id) do update set name=excluded.name, role='admin', active=true;
  end;
  if nick_id !~ '^<[A-Z_]+>$' then
    insert into public.family_members(auth_user_id,name,role,active)
    values (nick_id::uuid,'Nick','reader',true)
    on conflict (auth_user_id) do update set name=excluded.name, role='reader', active=true;
  end if;
  if bob_id !~ '^<[A-Z_]+>$' then
    insert into public.family_members(auth_user_id,name,role,active)
    values (bob_id::uuid,'Bob','reader',true)
    on conflict (auth_user_id) do update set name=excluded.name, role='reader', active=true;
  end;
end;
$$;

commit;
