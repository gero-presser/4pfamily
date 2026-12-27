create table public.food_suggestion_generation_attempts (
  suggestion_date date primary key,
  attempted_at timestamptz not null default now()
);

alter table public.food_suggestion_generation_attempts enable row level security;
revoke all on table public.food_suggestion_generation_attempts from public, anon, authenticated, service_role;

create function public.reserve_food_suggestion_generation()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date := (pg_catalog.now() at time zone 'Europe/Berlin')::date;
  v_inserted date;
begin
  if exists (select 1 from public.food_suggestions where suggestion_date = v_date) then
    return false;
  end if;

  insert into public.food_suggestion_generation_attempts (suggestion_date)
  values (v_date)
  on conflict (suggestion_date) do nothing
  returning suggestion_date into v_inserted;

  return v_inserted is not null;
end;
$$;

revoke all on function public.reserve_food_suggestion_generation() from public, anon, authenticated;
grant execute on function public.reserve_food_suggestion_generation() to service_role;

create function public.food_suggestion_rating_context()
returns table (name text, average_rating numeric, rating_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select d.name, pg_catalog.round(pg_catalog.avg(r.rating), 1), pg_catalog.count(r.rating)
  from public.dishes d
  left join public.dish_ratings r on r.dish_id = d.id
  group by d.id, d.name
  order by d.name, d.id
  limit 120;
$$;

create function public.food_suggestion_name_exists(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.dishes
    where pg_catalog.lower(pg_catalog.btrim(name)) = pg_catalog.lower(pg_catalog.btrim(p_name))
  );
$$;

revoke all on function public.food_suggestion_rating_context() from public, anon, authenticated;
revoke all on function public.food_suggestion_name_exists(text) from public, anon, authenticated;
grant execute on function public.food_suggestion_rating_context() to service_role;
grant execute on function public.food_suggestion_name_exists(text) to service_role;

alter table public.food_suggestions
  drop constraint food_suggestions_accepted_dish_id_fkey,
  add constraint food_suggestions_accepted_dish_id_fkey
    foreign key (accepted_dish_id) references public.dishes(id) on delete set null;
