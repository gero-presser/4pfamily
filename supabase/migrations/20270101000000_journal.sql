-- Schule- und Pet-Trigger werden nur angelegt, wenn die Tabellen existieren (diese Module sind evtl. noch nicht installiert).
-- Modul "Journal": Protokoll, was in der App passiert ist. Nur Eltern (Admins) dürfen lesen.
-- Einträge entstehen ausschließlich durch Trigger (SECURITY DEFINER); Clients haben keine Schreibrechte.

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  entry_date date not null default (now() at time zone 'Europe/Berlin')::date,
  actor_id uuid,
  actor_name text not null,
  module text not null check (module in ('To Do', 'Wünsche', 'Essen', 'Hunderunde', 'Schule', '4P Pet')),
  message text not null
);
create index journal_entries_date_idx on public.journal_entries (entry_date desc, created_at desc);

alter table public.journal_entries enable row level security;
revoke all on table public.journal_entries from anon, authenticated;
grant select on table public.journal_entries to authenticated;
create policy "journal admins read" on public.journal_entries for select to authenticated
  using (public.is_admin());

create function public.journal_write(p_module text, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select m.name into v_name from public.family_members m where m.auth_user_id = auth.uid();
  insert into public.journal_entries(actor_id, actor_name, module, message)
  values (auth.uid(), coalesce(v_name, 'System'), p_module, p_message);
end;
$$;
revoke all on function public.journal_write(text, text) from public, anon, authenticated;

create function public.journal_user_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select m.name from public.family_members m where m.auth_user_id = p_user_id), 'Unbekannt');
$$;
revoke all on function public.journal_user_name(uuid) from public, anon, authenticated;

create function public.journal_todos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.journal_write('To Do', 'hat die Aufgabe „' || new.title || '“ für ' || new.assignee || ' angelegt.');
  elsif new.status is distinct from old.status then
    perform public.journal_write('To Do', case
      when new.status = 'done' then 'hat die Aufgabe „' || new.title || '“ (' || new.assignee || ') abgeschlossen.'
      when new.status = 'archived' then 'hat die Aufgabe „' || new.title || '“ (' || new.assignee || ') archiviert.'
      else 'hat die Aufgabe „' || new.title || '“ (' || new.assignee || ') wieder geöffnet.'
    end);
  elsif new.title is distinct from old.title or new.description is distinct from old.description
     or new.assignee is distinct from old.assignee or new.due_date is distinct from old.due_date then
    perform public.journal_write('To Do', 'hat die Aufgabe „' || new.title || '“ (' || new.assignee || ') geändert.');
  end if;
  return null;
end;
$$;
create trigger journal_todos after insert or update on public.todos
  for each row execute function public.journal_todos();

create function public.journal_wishes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.journal_write('Wünsche', 'hat den Wunsch „' || new.wish || '“ (' || new.category || ') angelegt.');
  elsif new.archived_at is not null and old.archived_at is null then
    perform public.journal_write('Wünsche', 'hat den Wunsch „' || new.wish || '“ (' || new.category || ') archiviert.');
  end if;
  return null;
end;
$$;
create trigger journal_wishes after insert or update on public.wishes
  for each row execute function public.journal_wishes();

create function public.journal_dishes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.journal_write('Essen', 'hat das Gericht „' || new.name || '“ hinzugefügt.');
  return null;
end;
$$;
create trigger journal_dishes after insert on public.dishes
  for each row execute function public.journal_dishes();

create function public.journal_dish_ratings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dish text;
begin
  if tg_op = 'UPDATE' and new.rating is not distinct from old.rating then
    return null;
  end if;
  select d.name into v_dish from public.dishes d where d.id = new.dish_id;
  perform public.journal_write('Essen', 'hat „' || coalesce(v_dish, 'Gericht') || '“ mit ' || new.rating || ' von 5 Sternen bewertet.');
  return null;
end;
$$;
create trigger journal_dish_ratings after insert or update on public.dish_ratings
  for each row execute function public.journal_dish_ratings();

create function public.journal_walks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.participation is not distinct from old.participation then
    return null;
  end if;
  perform public.journal_write('Hunderunde', 'hat die Hunderunde vom ' || to_char(new.walk_date, 'DD.MM.YYYY') || ' eingetragen: ' ||
    case new.participation when 'nick' then 'Nick' when 'bob' then 'Bob' when 'both' then 'Beide' else 'Keiner' end || '.');
  return null;
end;
$$;
create trigger journal_walks after insert or update on public.evening_walks
  for each row execute function public.journal_walks();

create function public.journal_school()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.journal_write('Schule', 'hat für ' || public.journal_user_name(new.child_id) || ' den Termin „' || new.event_type || ' ' ||
    new.subject || '“ am ' || to_char(new.event_date, 'DD.MM.YYYY') || ' angelegt.');
  return null;
end;
$$;
do $trg$ begin
  if to_regclass('public.school_events') is not null then
    create trigger journal_school after insert on public.school_events
      for each row execute function public.journal_school();
  end if;
end $trg$;

create function public.journal_pet_actions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.journal_write('4P Pet', 'hat das 4P Pet ' ||
    case new.action_type when 'feed' then 'gefüttert' when 'cuddle' then 'gekuschelt' when 'rest' then 'schlafen gelegt' else 'gespielt' end || '.');
  return null;
end;
$$;
do $trg$ begin
  if to_regclass('public.pet_actions') is not null then
    create trigger journal_pet_actions after insert on public.pet_actions
      for each row execute function public.journal_pet_actions();
  end if;
end $trg$;
