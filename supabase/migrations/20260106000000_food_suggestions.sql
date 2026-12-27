create table if not exists public.food_suggestions (
  id uuid primary key default gen_random_uuid(),
  suggestion_date date not null,
  dish_name text not null check (char_length(trim(dish_name)) between 1 and 120),
  reason text not null check (char_length(trim(reason)) between 1 and 300),
  status text not null default 'open' check (status in ('open','accepted','dismissed')),
  accepted_dish_id uuid references public.dishes(id),
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (suggestion_date)
);

create table if not exists public.food_suggestion_dismissals (
  suggestion_id uuid not null references public.food_suggestions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (suggestion_id,user_id)
);

alter table public.food_suggestions enable row level security;
alter table public.food_suggestion_dismissals enable row level security;

revoke all on table public.food_suggestions from anon, authenticated;
revoke all on table public.food_suggestion_dismissals from anon, authenticated;

grant select on table public.food_suggestions to authenticated;
grant select, insert on table public.food_suggestion_dismissals to authenticated;

drop policy if exists "food suggestions members read" on public.food_suggestions;
create policy "food suggestions members read" on public.food_suggestions for select to authenticated
using (public.is_active_member());

drop policy if exists "food suggestion dismissals own" on public.food_suggestion_dismissals;
create policy "food suggestion dismissals own" on public.food_suggestion_dismissals for select to authenticated
using (public.is_active_member() and user_id = auth.uid());

drop policy if exists "food suggestion dismissals insert own" on public.food_suggestion_dismissals;
create policy "food suggestion dismissals insert own" on public.food_suggestion_dismissals for insert to authenticated
with check (public.is_active_member() and user_id = auth.uid());

create or replace function public.accept_food_suggestion(p_suggestion_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_suggestion public.food_suggestions%rowtype;
  v_dish_id uuid;
begin
  if not public.is_active_member() then
    raise exception 'Nicht berechtigt';
  end if;

  select * into v_suggestion
  from public.food_suggestions
  where id = p_suggestion_id
  for update;

  if not found then raise exception 'Vorschlag nicht gefunden'; end if;
  if v_suggestion.status = 'accepted' then
    return v_suggestion.accepted_dish_id;
  end if;
  if v_suggestion.status <> 'open' then
    raise exception 'Vorschlag nicht verfügbar';
  end if;

  select id into v_dish_id from public.dishes where lower(trim(name))=lower(trim(v_suggestion.dish_name)) limit 1;
  if v_dish_id is null then
    insert into public.dishes(name,description,created_by)
    values (v_suggestion.dish_name,'Aus dem täglichen Essenstipp.',auth.uid())
    returning id into v_dish_id;
  end if;

  update public.food_suggestions
  set status='accepted', accepted_dish_id=v_dish_id, accepted_by=auth.uid(), accepted_at=pg_catalog.now()
  where id=p_suggestion_id;

  return v_dish_id;
end;
$$;

revoke execute on function public.accept_food_suggestion(uuid) from public, anon;
grant execute on function public.accept_food_suggestion(uuid) to authenticated;
