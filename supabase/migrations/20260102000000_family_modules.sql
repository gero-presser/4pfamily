create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '',
  assignee text not null check (assignee in ('Nick','Bob')),
  due_date date not null,
  status text not null default 'open' check (status in ('open','done','archived')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('Geschenk','Film','Ausflug')),
  wish text not null check (char_length(trim(wish)) between 1 and 160),
  note text not null default '',
  created_by uuid not null references auth.users(id),
  for_user_id uuid references auth.users(id),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.wishes add column if not exists for_user_id uuid references auth.users(id);

alter table public.todos enable row level security;
alter table public.wishes enable row level security;

revoke all on table public.todos from anon, authenticated;
revoke all on table public.wishes from anon, authenticated;

grant select on table public.todos to authenticated;
grant select on table public.wishes to authenticated;
grant insert on table public.todos to authenticated;
grant update(status) on table public.todos to authenticated;
grant insert on table public.wishes to authenticated;
grant update(archived_at) on table public.wishes to authenticated;

drop policy if exists "todos members read" on public.todos;
create policy "todos members read" on public.todos for select to authenticated
using (public.is_active_member());

drop policy if exists "todos admins create" on public.todos;
create policy "todos admins create" on public.todos for insert to authenticated
with check (public.is_admin());

drop policy if exists "todos admins manage" on public.todos;
create policy "todos admins manage" on public.todos for update to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "todos assignee complete" on public.todos;
create policy "todos assignee complete" on public.todos for update to authenticated
using (
  status in ('open','done')
  and exists (
    select 1 from public.family_members m
    where m.auth_user_id = auth.uid()
      and m.active
      and m.name = public.todos.assignee
  )
)
with check (
  status in ('open','done')
  and exists (
    select 1 from public.family_members m
    where m.auth_user_id = auth.uid()
      and m.active
      and m.name = public.todos.assignee
  )
);

drop policy if exists "wishes members read" on public.wishes;
create policy "wishes members read" on public.wishes for select to authenticated
using (public.is_active_member());

drop policy if exists "wishes members create" on public.wishes;
create policy "wishes members create" on public.wishes for insert to authenticated
with check (
  public.is_active_member()
  and created_by = auth.uid()
  and (
    public.is_admin()
    or for_user_id = auth.uid()
  )
);

drop policy if exists "wishes owner archive" on public.wishes;
create policy "wishes owner archive" on public.wishes for update to authenticated
using (created_by = auth.uid())
with check (created_by = auth.uid());

drop policy if exists "wishes admins archive" on public.wishes;
create policy "wishes admins archive" on public.wishes for update to authenticated
using (public.is_admin())
with check (public.is_admin());
