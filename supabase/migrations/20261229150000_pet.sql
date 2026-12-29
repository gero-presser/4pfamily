-- Modul "4P Pet": gemeinsames, kooperatives Familienwesen.
-- Es gibt genau ein Wesen pro Installation/Familie (Singleton-Index). Alle Schreibzugriffe laufen
-- ausschließlich über SECURITY-DEFINER-Funktionen; Clients erhalten nur Leserechte (RLS).
-- Rein additiv: keine bestehenden Tabellen oder Funktionen werden verändert.

create table public.family_pets (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true check (singleton),
  name text not null check (char_length(btrim(name)) between 1 and 24),
  created_at timestamptz not null default now(),
  created_on date not null,
  stage smallint not null default 1 check (stage between 1 and 5),
  food smallint not null default 75 check (food between 0 and 100),
  affection smallint not null default 75 check (affection between 0 and 100),
  energy smallint not null default 75 check (energy between 0 and 100),
  curiosity smallint not null default 75 check (curiosity between 0 and 100),
  adventure_score integer not null default 0 check (adventure_score >= 0),
  trust_score integer not null default 0 check (trust_score >= 0),
  comfort_score integer not null default 0 check (comfort_score >= 0),
  calmness_score integer not null default 0 check (calmness_score >= 0),
  active_days integer not null default 0 check (active_days >= 0),
  last_daily_update date not null,
  version integer not null default 1
);
create unique index family_pets_singleton_idx on public.family_pets (singleton);

create table public.pet_actions (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.family_pets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  action_date date not null,
  action_type text not null check (action_type in ('feed', 'cuddle', 'rest', 'play')),
  created_at timestamptz not null default now(),
  unique (pet_id, user_id, action_date)
);
create index pet_actions_pet_date_idx on public.pet_actions (pet_id, action_date desc);

create table public.pet_relationships (
  pet_id uuid not null references public.family_pets(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  active_days integer not null default 0,
  feed_count integer not null default 0,
  cuddle_count integer not null default 0,
  rest_count integer not null default 0,
  play_count integer not null default 0,
  relationship_level smallint not null default 0 check (relationship_level between 0 and 5),
  last_interaction timestamptz,
  primary key (pet_id, user_id)
);

create table public.pet_events (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.family_pets(id) on delete cascade,
  event_date date not null,
  event_type text not null check (event_type in ('hatched', 'renamed', 'daily', 'auto_care', 'stage_up', 'discovery', 'story')),
  event_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index pet_events_pet_created_idx on public.pet_events (pet_id, created_at desc);
create unique index pet_events_daily_once_idx on public.pet_events (pet_id, event_date) where event_type = 'daily';
create unique index pet_events_auto_care_once_idx on public.pet_events (pet_id, event_date) where event_type = 'auto_care';

create table public.pet_inventory (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.family_pets(id) on delete cascade,
  item_type text not null check (char_length(item_type) between 1 and 60),
  discovered_by uuid references auth.users(id) on delete set null,
  discovered_at timestamptz not null default now()
);
create index pet_inventory_pet_idx on public.pet_inventory (pet_id, discovered_at desc);

create table public.pet_stories (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.family_pets(id) on delete cascade,
  story_type text not null check (char_length(story_type) between 1 and 60),
  current_step smallint not null default 1 check (current_step between 1 and 4),
  started_at timestamptz not null default now(),
  last_progress_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (pet_id, story_type)
);

-- Zeitquellen als eigene Funktionen (Tests können sie gezielt ersetzen).
create function public.pet_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (pg_catalog.now() at time zone 'Europe/Berlin')::date;
$$;

create function public.pet_discovery_roll()
returns double precision
language sql
volatile
set search_path = ''
as $$
  select pg_catalog.random();
$$;

create function public.pet_relationship_level(p_active_days integer)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select (case when p_active_days >= 75 then 5 when p_active_days >= 35 then 4 when p_active_days >= 15 then 3
               when p_active_days >= 5 then 2 when p_active_days >= 1 then 1 else 0 end)::smallint;
$$;

create function public.pet_stage_for(p_created_on date, p_active_days integer, p_on date)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select (case
    when p_on - p_created_on + 1 >= 90 and p_active_days >= 50 then 5
    when p_on - p_created_on + 1 >= 45 and p_active_days >= 25 then 4
    when p_on - p_created_on + 1 >= 21 and p_active_days >= 12 then 3
    when p_on - p_created_on + 1 >= 7 and p_active_days >= 4 then 2
    else 1 end)::smallint;
$$;

-- Verarbeitet alle abgeschlossenen Spieltage idempotent (Aufrufer hält die Zeilensperre).
create function public.pet_process_days(p_pet_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pet public.family_pets;
  today date := public.pet_today();
  d date;
  f int; a int; e int; c int;
  acted int; members int; missing int; applied int; i int;
  lowest text;
begin
  select * into pet from public.family_pets where id = p_pet_id;
  if not found or pet.last_daily_update >= today then
    return;
  end if;
  f := pet.food; a := pet.affection; e := pet.energy; c := pet.curiosity;
  select count(*) into members from public.family_members where active = true;

  for d in select g::date from generate_series(greatest(pet.last_daily_update, today - 400), today - 1, interval '1 day') g loop
    select count(distinct user_id) into acted from public.pet_actions where pet_id = pet.id and action_date = d;
    f := greatest(20, f - 8); a := greatest(20, a - 8); e := greatest(20, e - 8); c := greatest(20, c - 8);
    missing := greatest(members - acted, 0);
    applied := 0;
    for i in 1..missing loop
      if f <= e and f <= a and f <= c then lowest := 'food';
      elsif e <= a and e <= c then lowest := 'energy';
      elsif a <= c then lowest := 'affection';
      else lowest := 'curiosity';
      end if;
      exit when (case lowest when 'food' then f when 'energy' then e when 'affection' then a else c end) >= 60;
      if lowest = 'food' then f := least(60, f + 10);
      elsif lowest = 'energy' then e := least(60, e + 10);
      elsif lowest = 'affection' then a := least(60, a + 10);
      else c := least(60, c + 10);
      end if;
      applied := applied + 1;
    end loop;
    if missing > 0 then
      insert into public.pet_events (pet_id, event_date, event_type, event_data)
      values (pet.id, d, 'auto_care', pg_catalog.jsonb_build_object('missing', missing, 'applied', applied))
      on conflict do nothing;
    end if;
  end loop;

  update public.family_pets
  set food = f, affection = a, energy = e, curiosity = c, last_daily_update = today,
      stage = greatest(stage, public.pet_stage_for(created_on, active_days, today)),
      version = version + 1
  where id = pet.id;
  if (select stage from public.family_pets where id = pet.id) > pet.stage then
    insert into public.pet_events (pet_id, event_date, event_type, event_data)
    select id, today, 'stage_up', pg_catalog.jsonb_build_object('stage', stage) from public.family_pets where id = pet.id;
  end if;
end;
$$;

create function public.pet_state_json(p_pet_id uuid, p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'pet', pg_catalog.jsonb_build_object(
      'id', p.id, 'name', p.name, 'created_on', p.created_on, 'stage', p.stage,
      'food', p.food, 'affection', p.affection, 'energy', p.energy, 'curiosity', p.curiosity,
      'adventure_score', p.adventure_score, 'trust_score', p.trust_score,
      'comfort_score', p.comfort_score, 'calmness_score', p.calmness_score,
      'active_days', p.active_days, 'version', p.version),
    'today', public.pet_today(),
    'age_days', public.pet_today() - p.created_on + 1,
    'my_acted_today', exists (select 1 from public.pet_actions x where x.pet_id = p.id and x.user_id = p_user_id and x.action_date = public.pet_today()),
    'member_count', (select count(*) from public.family_members where active = true),
    'acted_today', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('user_id', x.user_id, 'name', m.name, 'action_type', x.action_type) order by x.created_at)
      from public.pet_actions x left join public.family_members m on m.auth_user_id = x.user_id
      where x.pet_id = p.id and x.action_date = public.pet_today()), '[]'::jsonb),
    'recent_actions', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name', t.name, 'action_type', t.action_type, 'action_date', t.action_date) order by t.created_at desc)
      from (select x.created_at, x.action_type, x.action_date, m.name
            from public.pet_actions x left join public.family_members m on m.auth_user_id = x.user_id
            where x.pet_id = p.id order by x.created_at desc limit 30) t), '[]'::jsonb),
    'relationship', (select pg_catalog.to_jsonb(r) - 'pet_id' - 'user_id' from public.pet_relationships r where r.pet_id = p.id and r.user_id = p_user_id),
    'inventory', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('item_type', i.item_type, 'discovered_at', i.discovered_at, 'name', m.name) order by i.discovered_at desc)
      from public.pet_inventory i left join public.family_members m on m.auth_user_id = i.discovered_by where i.pet_id = p.id), '[]'::jsonb),
    'stories', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('story_type', s.story_type, 'current_step', s.current_step, 'completed', s.completed_at is not null) order by s.started_at)
      from public.pet_stories s where s.pet_id = p.id), '[]'::jsonb),
    'events', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('event_type', t.event_type, 'event_date', t.event_date, 'event_data', t.event_data) order by t.created_at desc)
      from (select * from public.pet_events e where e.pet_id = p.id order by e.created_at desc limit 40) t), '[]'::jsonb)
  )
  from public.family_pets p where p.id = p_pet_id;
$$;

create function public.pet_get_state()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  pid uuid;
begin
  if uid is null or not public.is_active_member() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  select id into pid from public.family_pets for update;
  if pid is null then
    return pg_catalog.jsonb_build_object('pet', null, 'today', public.pet_today());
  end if;
  perform public.pet_process_days(pid);
  return public.pet_state_json(pid, uid);
end;
$$;

create function public.pet_hatch(p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean text := pg_catalog.btrim(coalesce(p_name, ''));
  pid uuid;
  today date := public.pet_today();
begin
  if uid is null or not public.is_active_member() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if pg_catalog.char_length(clean) not between 1 and 24 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  insert into public.family_pets (name, created_on, last_daily_update)
  values (clean, today, today)
  on conflict (singleton) do nothing
  returning id into pid;
  if pid is not null then
    insert into public.pet_events (pet_id, event_date, event_type, event_data)
    values (pid, today, 'hatched', pg_catalog.jsonb_build_object('by', uid));
  else
    select id into pid from public.family_pets;
  end if;
  return public.pet_get_state();
end;
$$;

create function public.pet_rename(p_pet_id uuid, p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean text := pg_catalog.btrim(coalesce(p_name, ''));
begin
  if uid is null or not public.is_active_member() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if pg_catalog.char_length(clean) not between 1 and 24 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  update public.family_pets set name = clean, version = version + 1 where id = p_pet_id;
  if not found then
    raise exception 'pet_not_found' using errcode = 'P0002';
  end if;
  insert into public.pet_events (pet_id, event_date, event_type, event_data)
  values (p_pet_id, public.pet_today(), 'renamed', pg_catalog.jsonb_build_object('name', clean));
  return public.pet_get_state();
end;
$$;

create function public.perform_pet_action(p_pet_id uuid, p_action_type text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  pet public.family_pets;
  today date := public.pet_today();
  inserted int;
  first_today boolean;
  items text[] := array['leuchtender_stein', 'geheimnisvolle_feder', 'alte_muenze', 'schatzkarte', 'funkelnde_muschel',
    'seltsamer_schluessel', 'miniaturkompass', 'magischer_kristall', 'glitzernde_schuppe', 'knorriger_ast',
    'kleine_laterne', 'bernstein_tropfen', 'windglocke', 'sternenstaub', 'bunter_pilz'];
  item text;
  story text;
  s record;
  new_stage smallint;
  d_food int := 0; d_aff int := 0; d_en int := 0; d_cur int := 0;
  p_adv int := 0; p_trust int := 0; p_comf int := 0; p_calm int := 0;
begin
  if uid is null or not public.is_active_member() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_action_type is null or p_action_type not in ('feed', 'cuddle', 'rest', 'play') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  select * into pet from public.family_pets where id = p_pet_id for update;
  if not found then
    raise exception 'pet_not_found' using errcode = 'P0002';
  end if;
  perform public.pet_process_days(pet.id);
  select * into pet from public.family_pets where id = p_pet_id;

  insert into public.pet_actions (pet_id, user_id, action_date, action_type)
  values (pet.id, uid, today, p_action_type)
  on conflict (pet_id, user_id, action_date) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then
    raise exception 'already_acted_today' using errcode = 'P0001';
  end if;
  first_today := (select count(*) from public.pet_actions where pet_id = pet.id and action_date = today) = 1;

  if p_action_type = 'feed' then d_food := 30; d_aff := 5; p_comf := 1;
  elsif p_action_type = 'cuddle' then d_aff := 30; d_en := 5; p_trust := 1;
  elsif p_action_type = 'rest' then d_en := 30; d_food := 5; p_calm := 1;
  else d_cur := 30; d_aff := 5; p_adv := 1;
  end if;

  if first_today then
    for s in select * from public.pet_stories
             where pet_id = pet.id and completed_at is null and (last_progress_at at time zone 'Europe/Berlin')::date < today
             for update loop
      update public.pet_stories
      set current_step = s.current_step + 1, last_progress_at = pg_catalog.now(),
          completed_at = case when s.current_step + 1 >= 4 then pg_catalog.now() end
      where id = s.id;
      insert into public.pet_events (pet_id, event_date, event_type, event_data)
      values (pet.id, today, 'story', pg_catalog.jsonb_build_object('story', s.story_type, 'step', s.current_step + 1, 'by', uid));
      if s.current_step + 1 >= 4 then
        insert into public.pet_inventory (pet_id, item_type, discovered_by) values (pet.id, 'story_' || s.story_type, uid);
      end if;
    end loop;
    insert into public.pet_events (pet_id, event_date, event_type, event_data)
    values (pet.id, today, 'daily', pg_catalog.jsonb_build_object('index', (pg_catalog.hashtext(pet.id::text || today::text)::bigint & 2147483647) % 30))
    on conflict do nothing;
  end if;

  if p_action_type = 'play' and public.pet_discovery_roll() < 0.25 then
    select k into item from pg_catalog.unnest(items) k
    where k not in (select item_type from public.pet_inventory where pet_id = pet.id)
    order by pg_catalog.random() limit 1;
    if item is null then
      select k into item from pg_catalog.unnest(items) k order by pg_catalog.random() limit 1;
    end if;
    insert into public.pet_inventory (pet_id, item_type, discovered_by) values (pet.id, item, uid);
    insert into public.pet_events (pet_id, event_date, event_type, event_data)
    values (pet.id, today, 'discovery', pg_catalog.jsonb_build_object('item', item, 'by', uid));
    story := case item when 'leuchtender_stein' then 'stein' when 'schatzkarte' then 'schatzkarte'
      when 'seltsamer_schluessel' then 'schluessel' when 'magischer_kristall' then 'kristall'
      when 'geheimnisvolle_feder' then 'feder' end;
    if story is not null
       and not exists (select 1 from public.pet_stories where pet_id = pet.id and story_type = story)
       and not exists (select 1 from public.pet_stories where pet_id = pet.id and completed_at is null) then
      insert into public.pet_stories (pet_id, story_type) values (pet.id, story);
      insert into public.pet_events (pet_id, event_date, event_type, event_data)
      values (pet.id, today, 'story', pg_catalog.jsonb_build_object('story', story, 'step', 1, 'by', uid));
    end if;
  end if;

  update public.family_pets
  set food = least(100, food + d_food), affection = least(100, affection + d_aff),
      energy = least(100, energy + d_en), curiosity = least(100, curiosity + d_cur),
      adventure_score = adventure_score + p_adv, trust_score = trust_score + p_trust,
      comfort_score = comfort_score + p_comf, calmness_score = calmness_score + p_calm,
      active_days = active_days + (case when first_today then 1 else 0 end),
      version = version + 1
  where id = pet.id;
  select public.pet_stage_for(created_on, active_days, today) into new_stage from public.family_pets where id = pet.id;
  if new_stage > pet.stage then
    update public.family_pets set stage = new_stage where id = pet.id;
    insert into public.pet_events (pet_id, event_date, event_type, event_data)
    values (pet.id, today, 'stage_up', pg_catalog.jsonb_build_object('stage', new_stage));
  end if;

  insert into public.pet_relationships (pet_id, user_id, active_days, feed_count, cuddle_count, rest_count, play_count, relationship_level, last_interaction)
  values (pet.id, uid, 1, (p_action_type = 'feed')::int, (p_action_type = 'cuddle')::int, (p_action_type = 'rest')::int,
          (p_action_type = 'play')::int, public.pet_relationship_level(1), pg_catalog.now())
  on conflict (pet_id, user_id) do update
  set active_days = public.pet_relationships.active_days + 1,
      feed_count = public.pet_relationships.feed_count + excluded.feed_count,
      cuddle_count = public.pet_relationships.cuddle_count + excluded.cuddle_count,
      rest_count = public.pet_relationships.rest_count + excluded.rest_count,
      play_count = public.pet_relationships.play_count + excluded.play_count,
      relationship_level = greatest(public.pet_relationships.relationship_level, public.pet_relationship_level(public.pet_relationships.active_days + 1)),
      last_interaction = pg_catalog.now();

  return public.pet_state_json(pet.id, uid);
end;
$$;

alter table public.family_pets enable row level security;
alter table public.pet_actions enable row level security;
alter table public.pet_relationships enable row level security;
alter table public.pet_events enable row level security;
alter table public.pet_inventory enable row level security;
alter table public.pet_stories enable row level security;

revoke all on table public.family_pets, public.pet_actions, public.pet_relationships,
  public.pet_events, public.pet_inventory, public.pet_stories from public, anon, authenticated;
grant select on table public.family_pets, public.pet_actions, public.pet_relationships,
  public.pet_events, public.pet_inventory, public.pet_stories to authenticated;

create policy "family_pets members read" on public.family_pets for select to authenticated using (public.is_active_member());
create policy "pet_actions members read" on public.pet_actions for select to authenticated using (public.is_active_member());
create policy "pet_events members read" on public.pet_events for select to authenticated using (public.is_active_member());
create policy "pet_inventory members read" on public.pet_inventory for select to authenticated using (public.is_active_member());
create policy "pet_stories members read" on public.pet_stories for select to authenticated using (public.is_active_member());
create policy "pet_relationships own read" on public.pet_relationships for select to authenticated
  using (user_id = auth.uid() and public.is_active_member());

revoke execute on function public.pet_today(), public.pet_discovery_roll(), public.pet_relationship_level(integer),
  public.pet_stage_for(date, integer, date), public.pet_process_days(uuid), public.pet_state_json(uuid, uuid),
  public.pet_get_state(), public.pet_hatch(text), public.pet_rename(uuid, text), public.perform_pet_action(uuid, text)
  from public, anon, authenticated;
grant execute on function public.pet_get_state(), public.pet_hatch(text), public.pet_rename(uuid, text),
  public.perform_pet_action(uuid, text) to authenticated;
