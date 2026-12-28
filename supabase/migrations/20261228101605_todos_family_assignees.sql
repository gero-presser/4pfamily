alter table public.todos
  drop constraint todos_assignee_check,
  add constraint todos_assignee_check check (assignee in ('Gero', 'Ivonne', 'Nick', 'Bob'));

drop policy "todos members read" on public.todos;
create policy "todos members read" on public.todos for select to authenticated
using (
  public.is_active_member()
  and (
    public.is_admin()
    or exists (
      select 1 from public.family_members m
      where m.auth_user_id = auth.uid() and m.active and m.name = public.todos.assignee
    )
  )
);
