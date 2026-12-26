create or replace function public.edit_todo(
  p_todo_id uuid,
  p_title text,
  p_description text,
  p_assignee text,
  p_due_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Administratorrechte erforderlich';
  end if;

  update public.todos
  set title = p_title,
      description = p_description,
      assignee = p_assignee,
      due_date = p_due_date,
      updated_at = pg_catalog.now()
  where id = p_todo_id;
end;
$$;

create or replace function public.edit_wish(
  p_wish_id uuid,
  p_category text,
  p_wish text,
  p_note text,
  p_for_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Administratorrechte erforderlich';
  end if;

  update public.wishes
  set category = p_category,
      wish = p_wish,
      note = p_note,
      for_user_id = p_for_user_id
  where id = p_wish_id;
end;
$$;

revoke execute on function public.edit_todo(uuid,text,text,text,date) from public, anon;
revoke execute on function public.edit_wish(uuid,text,text,text,uuid) from public, anon;
grant execute on function public.edit_todo(uuid,text,text,text,date) to authenticated;
grant execute on function public.edit_wish(uuid,text,text,text,uuid) to authenticated;
