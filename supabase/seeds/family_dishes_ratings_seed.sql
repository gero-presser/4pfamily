-- Seed für die bestehende 4Pfamily-Speisenliste.
-- Nicht destruktiv: vorhandene Gerichte werden nicht gelöscht.
-- 6er-Werte aus der Vorlage werden auf den in der App gültigen Maximalwert 5 normalisiert.
-- Leere Bewertungen werden nicht eingefügt.

begin;

do $$
begin
  if (select count(*) from public.family_members
      where active and name in ('Nick','Bob','Ivonne','Gero')) <> 4 then
    raise exception 'Die aktiven family_members müssen genau Nick, Bob, Ivonne und Gero enthalten.';
  end if;
end;
$$;

create temporary table seed_dishes (
  name text primary key,
  description text not null default '',
  nick_rating smallint,
  bob_rating smallint,
  ivonne_rating smallint,
  gero_rating smallint
) on commit drop;

insert into seed_dishes(name,description,nick_rating,bob_rating,ivonne_rating,gero_rating) values
  ('Spaghetti Bolo','',4,1,2,1),
  ('Suczuk Nudeln','',1,1,2,2),
  ('Steak (Hüfte, …), ggf. gegrillt','',1,1,1,1),
  ('Pfannkuchen','',4,1,2,3),
  ('Burger mit Pommes','',2,2,2,3),
  ('Lasagne','',3,1,2,1),
  ('Wraps','',1,2,2,1),
  ('Pizza (selbstgemacht)','',2,2,1,2),
  ('Chili con Carne','',2,null,2,1),
  ('Tortellini','',2,3,2,3),
  ('Schnitzel paniert','',3,2,3,2),
  ('Linsensuppe','',2,1,3,2),
  ('Salat mit Hähnchenbrust','',3,null,2,1),
  ('Sushi (Bestellung)','',1,2,1,2),
  ('Döner (Bestellung)','',2,1,1,2),
  ('Süßkartoffeln (Ecken o.ä.)','',5,5,2,2),
  ('Hähnchenboilie','',3,2,2,2),
  ('Gnochi','',1,2,2,3),
  ('Maultaschen','',2,3,1,3),
  ('Lachs','',2,5,1,3),
  ('Kartoffelspalten','',2,2,2,2),
  ('Quetschkartoffeln','',1,1,2,2),
  ('Lammkotelett','',2,1,1,1),
  ('Tomatensuppe','',1,null,2,2),
  ('Bruschetta','',1,null,1,2),
  ('Nudeln mit Garnelen, Tomatensauce','Nick würde Garnelen weglassen',2,null,2,1),
  ('Forelle','Problem ist Gräten',5,5,2,3),
  ('Gurkensalat','',2,3,2,1),
  ('Baguette mit Kräuterbutter','',2,1,2,2),
  ('Hackbällchen, Tomatensauce, Mozarella und Reis','',1,1,1,1);

insert into public.dishes(name,description,created_by)
select s.name,
       s.description,
       (select auth_user_id from public.family_members where name='Gero' and active limit 1)
from seed_dishes s
where not exists (
  select 1 from public.dishes d where d.name=s.name
);

create temporary table seed_ratings (
  dish_name text,
  member_name text,
  rating smallint
) on commit drop;

insert into seed_ratings(dish_name,member_name,rating)
select name,'Nick',least(nick_rating,5) from seed_dishes where nick_rating is not null
union all select name,'Bob',least(bob_rating,5) from seed_dishes where bob_rating is not null
union all select name,'Ivonne',least(ivonne_rating,5) from seed_dishes where ivonne_rating is not null
union all select name,'Gero',least(gero_rating,5) from seed_dishes where gero_rating is not null;

insert into public.dish_ratings(dish_id,user_id,rating,rated_at)
select d.id,m.auth_user_id,r.rating,pg_catalog.now()
from seed_ratings r
join public.dishes d on d.name=r.dish_name
join public.family_members m on m.name=r.member_name and m.active
on conflict (dish_id,user_id) do update
set rating=excluded.rating,
    rated_at=pg_catalog.now();

commit;
