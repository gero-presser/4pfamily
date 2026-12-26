drop policy if exists "family_members admins read all" on public.family_members;
create policy "family_members admins read all"
on public.family_members for select to authenticated
using (public.is_admin());
