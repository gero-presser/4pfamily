create table public.good_news_articles (
  id uuid primary key default gen_random_uuid(),
  original_url text not null unique check (char_length(original_url) <= 2000),
  original_title text not null check (char_length(original_title) between 1 and 250),
  source text not null check (source in ('Europäische Kommission', 'Horizon Magazine')),
  author text not null check (char_length(author) between 1 and 150),
  published_at timestamptz not null,
  processed_at timestamptz,
  is_current boolean not null default false,
  headline text check (char_length(headline) between 1 and 250),
  summary text check (char_length(summary) between 1 and 500),
  topic text check (topic in ('Dortmund', 'Deutschland', 'Welt', 'Wissenschaft', 'Umwelt', 'Gesellschaft', 'Technologie', 'Kultur', 'Sport')),
  selected_at timestamptz,
  check (
    (source = 'Europäische Kommission' and original_url ~ '^https://commission[.]europa[.]eu/')
    or (source = 'Horizon Magazine' and original_url ~ '^https://projects[.]research-and-innovation[.]ec[.]europa[.]eu/')
  ),
  check (not is_current or (headline is not null and summary is not null and topic is not null and selected_at is not null))
);

create unique index good_news_one_current on public.good_news_articles (is_current) where is_current;

create table public.good_news_dismissals (
  article_id uuid not null references public.good_news_articles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (article_id, user_id)
);

create table public.good_news_runs (
  id uuid primary key default gen_random_uuid(),
  berlin_date date not null,
  berlin_hour smallint not null check (berlin_hour in (6, 14, 22)),
  status text not null default 'running' check (status in ('running', 'completed', 'no_candidates', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (berlin_date, berlin_hour)
);

alter table public.good_news_articles enable row level security;
alter table public.good_news_dismissals enable row level security;
alter table public.good_news_runs enable row level security;

revoke all on public.good_news_articles, public.good_news_dismissals, public.good_news_runs from public, anon, authenticated, service_role;
grant select on public.good_news_articles to authenticated;
grant select, insert on public.good_news_dismissals to authenticated;
grant select, insert on public.good_news_articles to service_role;

create policy "good news current for members" on public.good_news_articles for select to authenticated
using (is_current and public.is_active_member());

create policy "good news own dismissals read" on public.good_news_dismissals for select to authenticated
using (user_id = auth.uid() and public.is_active_member());

create policy "good news own dismissals insert" on public.good_news_dismissals for insert to authenticated
with check (
  user_id = auth.uid() and public.is_active_member()
  and exists (select 1 from public.good_news_articles where id = article_id and is_current)
);

create function public._reserve_good_news_slot(p_now timestamptz)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Berlin';
  v_hour smallint := extract(hour from v_local)::smallint;
  v_id uuid;
begin
  if v_hour not in (6, 14, 22) then return null; end if;
  insert into public.good_news_runs (berlin_date, berlin_hour)
  values (v_local::date, v_hour)
  on conflict (berlin_date, berlin_hour) do nothing
  returning id into v_id;
  return v_id;
end;
$$;

create function public.reserve_good_news_run()
returns uuid language sql security definer set search_path = ''
as $$ select public._reserve_good_news_slot(pg_catalog.now()); $$;

create function public.finish_good_news_run(
  p_run_id uuid, p_status text, p_article_ids uuid[] default '{}',
  p_selected_id uuid default null, p_headline text default null,
  p_summary text default null, p_topic text default null
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  perform 1 from public.good_news_runs where id = p_run_id and status = 'running' for update;
  if not found then raise exception 'Lauf nicht verfügbar'; end if;
  if p_status not in ('completed', 'no_candidates', 'failed') then raise exception 'Ungültiger Status'; end if;
  if p_article_ids is null or pg_catalog.cardinality(p_article_ids) > 20 then raise exception 'Ungültige Kandidaten'; end if;
  if p_status <> 'completed' and (pg_catalog.cardinality(p_article_ids) <> 0 or p_selected_id is not null) then
    raise exception 'Ungültiger Abschluss';
  end if;
  if p_status = 'completed' then
    perform id from public.good_news_articles where id = any(p_article_ids) order by id for update;
    select pg_catalog.count(*) into v_count from public.good_news_articles
    where id = any(p_article_ids) and processed_at is null;
    if v_count <> pg_catalog.cardinality(p_article_ids) or v_count = 0 then raise exception 'Ungültige Kandidaten'; end if;
    if p_selected_id is not null then
      if not (p_selected_id = any(p_article_ids))
        or p_headline is null or pg_catalog.char_length(pg_catalog.btrim(p_headline)) not between 1 and 250
        or p_summary is null or pg_catalog.char_length(pg_catalog.btrim(p_summary)) not between 1 and 500
        or pg_catalog.array_length(pg_catalog.regexp_split_to_array(pg_catalog.btrim(p_summary), '\s+'), 1) > 35
        or p_topic is null or p_topic not in ('Dortmund', 'Deutschland', 'Welt', 'Wissenschaft', 'Umwelt', 'Gesellschaft', 'Technologie', 'Kultur', 'Sport')
      then raise exception 'Ungültige Auswahl'; end if;
      if not exists (
        select 1 from public.good_news_articles where id = p_selected_id
        and published_at >= pg_catalog.now() - interval '7 days'
        and published_at <= pg_catalog.now() + interval '5 minutes'
      ) then raise exception 'Nachricht nicht aktuell'; end if;
      update public.good_news_articles set is_current = false where is_current;
      update public.good_news_articles set is_current = true, headline = pg_catalog.btrim(p_headline),
        summary = pg_catalog.btrim(p_summary), topic = p_topic, selected_at = pg_catalog.now()
      where id = p_selected_id;
    end if;
    update public.good_news_articles set processed_at = pg_catalog.now() where id = any(p_article_ids);
  end if;
  update public.good_news_runs set status = p_status, finished_at = pg_catalog.now() where id = p_run_id;
end;
$$;

revoke all on function public._reserve_good_news_slot(timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.reserve_good_news_run() from public, anon, authenticated;
revoke all on function public.finish_good_news_run(uuid, text, uuid[], uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_good_news_run() to service_role;
grant execute on function public.finish_good_news_run(uuid, text, uuid[], uuid, text, text, text) to service_role;
