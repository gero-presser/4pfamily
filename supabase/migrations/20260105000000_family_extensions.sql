alter table public.wishes
  drop constraint if exists wishes_category_check;
alter table public.wishes
  add constraint wishes_category_check
  check (category in ('Geschenk','Film','Ausflug','Einkaufen'));

create table if not exists public.dishes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.dish_ratings (
  dish_id uuid not null references public.dishes(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 0 and 5),
  rated_at timestamptz not null default now(),
  primary key (dish_id,user_id)
);

alter table public.dishes enable row level security;
alter table public.dish_ratings enable row level security;

revoke all on table public.dishes from anon, authenticated;
revoke all on table public.dish_ratings from anon, authenticated;

grant select, insert on table public.dishes to authenticated;
grant update, delete on table public.dishes to authenticated;
grant select, insert, update on table public.dish_ratings to authenticated;

drop policy if exists "dishes members read" on public.dishes;
create policy "dishes members read" on public.dishes for select to authenticated
using (public.is_active_member());

drop policy if exists "dishes members insert" on public.dishes;
create policy "dishes members insert" on public.dishes for insert to authenticated
with check (public.is_active_member() and created_by = auth.uid());

drop policy if exists "dishes admins update" on public.dishes;
create policy "dishes admins update" on public.dishes for update to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "dishes admins delete" on public.dishes;
create policy "dishes admins delete" on public.dishes for delete to authenticated
using (public.is_admin());

drop policy if exists "ratings members read" on public.dish_ratings;
create policy "ratings members read" on public.dish_ratings for select to authenticated
using (public.is_active_member());

drop policy if exists "ratings own insert" on public.dish_ratings;
create policy "ratings own insert" on public.dish_ratings for insert to authenticated
with check (public.is_active_member() and user_id = auth.uid());

drop policy if exists "ratings own update" on public.dish_ratings;
create policy "ratings own update" on public.dish_ratings for update to authenticated
using (public.is_active_member() and user_id = auth.uid())
with check (public.is_active_member() and user_id = auth.uid());
