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
