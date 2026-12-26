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
