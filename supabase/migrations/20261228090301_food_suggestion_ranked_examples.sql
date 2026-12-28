create or replace function public.food_suggestion_rating_context()
returns table (name text, average_rating numeric, rating_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with ratings as (
    select d.id, d.name, pg_catalog.avg(r.rating) as raw_rating,
      pg_catalog.round(pg_catalog.avg(r.rating), 1) as average_rating,
      pg_catalog.count(r.rating) as rating_count
    from public.dishes d
    join public.dish_ratings r on r.dish_id = d.id
    group by d.id, d.name
  ),
  ranked as (
    select *,
      pg_catalog.row_number() over (order by raw_rating desc, name, id) as best_rank,
      pg_catalog.row_number() over (order by raw_rating, name desc, id desc) as worst_rank,
      pg_catalog.count(*) over () as total
    from ratings
  )
  select ranked.name, ranked.average_rating, ranked.rating_count
  from ranked
  where best_rank <= least(10, (total + 1) / 2)
    or worst_rank <= least(10, total / 2)
  order by case when best_rank <= least(10, (total + 1) / 2) then 0 else 1 end,
    case when best_rank <= least(10, (total + 1) / 2) then best_rank else worst_rank end;
$$;
