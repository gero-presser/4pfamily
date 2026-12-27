-- Einmalige Umrechnung der ursprünglichen 1-6-Skala in 0-5 Sterne.
-- 1 = am besten -> 5 Sterne
-- 6 = am schlechtesten -> 0 Sterne
-- Formel: 6 - alter Wert
--
-- Dieses Skript überschreibt nur die in der Quelltabelle aufgeführten
-- Bewertungen für die vier Mitglieder. Es löscht keine Gerichte oder Bewertungen
-- anderer Benutzer/Gerichte.

begin;

do $$
begin
  if (select count(*) from public.family_members
      where active and name in ('Nick','Bob','Ivonne','Gero')) <> 4 then
    raise exception 'Die aktiven family_members müssen genau Nick, Bob, Ivonne und Gero enthalten.';
  end if;
end;
$$;

create temporary table source_ratings (
  dish_name text,
  member_name text,
  old_rating smallint
) on commit drop;

insert into source_ratings(dish_name,member_name,old_rating) values
  ('Spaghetti Bolo','Nick',4),('Spaghetti Bolo','Bob',1),('Spaghetti Bolo','Ivonne',2),('Spaghetti Bolo','Gero',1),
  ('Suczuk Nudeln','Nick',1),('Suczuk Nudeln','Bob',1),('Suczuk Nudeln','Ivonne',2),('Suczuk Nudeln','Gero',2),
  ('Steak (Hüfte, …), ggf. gegrillt','Nick',1),('Steak (Hüfte, …), ggf. gegrillt','Bob',1),('Steak (Hüfte, …), ggf. gegrillt','Ivonne',1),('Steak (Hüfte, …), ggf. gegrillt','Gero',1),
  ('Pfannkuchen','Nick',4),('Pfannkuchen','Bob',1),('Pfannkuchen','Ivonne',2),('Pfannkuchen','Gero',3),
  ('Burger mit Pommes','Nick',2),('Burger mit Pommes','Bob',2),('Burger mit Pommes','Ivonne',2),('Burger mit Pommes','Gero',3),
  ('Lasagne','Nick',3),('Lasagne','Bob',1),('Lasagne','Ivonne',2),('Lasagne','Gero',1),
  ('Wraps','Nick',1),('Wraps','Bob',2),('Wraps','Ivonne',2),('Wraps','Gero',1),
  ('Pizza (selbstgemacht)','Nick',2),('Pizza (selbstgemacht)','Bob',2),('Pizza (selbstgemacht)','Ivonne',1),('Pizza (selbstgemacht)','Gero',2),
  ('Chili con Carne','Nick',2),('Chili con Carne','Ivonne',2),('Chili con Carne','Gero',1),
  ('Tortellini','Nick',2),('Tortellini','Bob',3),('Tortellini','Ivonne',2),('Tortellini','Gero',3),
  ('Schnitzel paniert','Nick',3),('Schnitzel paniert','Bob',2),('Schnitzel paniert','Ivonne',3),('Schnitzel paniert','Gero',2),
  ('Linsensuppe','Nick',2),('Linsensuppe','Bob',1),('Linsensuppe','Ivonne',3),('Linsensuppe','Gero',2),
  ('Salat mit Hähnchenbrust','Nick',3),('Salat mit Hähnchenbrust','Ivonne',2),('Salat mit Hähnchenbrust','Gero',1),
  ('Sushi (Bestellung)','Nick',1),('Sushi (Bestellung)','Bob',2),('Sushi (Bestellung)','Ivonne',1),('Sushi (Bestellung)','Gero',2),
  ('Döner (Bestellung)','Nick',2),('Döner (Bestellung)','Bob',1),('Döner (Bestellung)','Ivonne',1),('Döner (Bestellung)','Gero',2),
  ('Süßkartoffeln (Ecken o.ä.)','Nick',6),('Süßkartoffeln (Ecken o.ä.)','Bob',6),('Süßkartoffeln (Ecken o.ä.)','Ivonne',2),('Süßkartoffeln (Ecken o.ä.)','Gero',2),
  ('Hähnchenboilie','Nick',3),('Hähnchenboilie','Bob',2),('Hähnchenboilie','Ivonne',2),('Hähnchenboilie','Gero',2),
  ('Gnochi','Nick',1),('Gnochi','Bob',2),('Gnochi','Ivonne',2),('Gnochi','Gero',3),
  ('Maultaschen','Nick',2),('Maultaschen','Bob',3),('Maultaschen','Ivonne',1),('Maultaschen','Gero',3),
  ('Lachs','Nick',2),('Lachs','Bob',5),('Lachs','Ivonne',1),('Lachs','Gero',3),
  ('Kartoffelspalten','Nick',2),('Kartoffelspalten','Bob',2),('Kartoffelspalten','Ivonne',2),('Kartoffelspalten','Gero',2),
  ('Quetschkartoffeln','Nick',1),('Quetschkartoffeln','Bob',1),('Quetschkartoffeln','Ivonne',2),('Quetschkartoffeln','Gero',2),
  ('Lammkotelett','Nick',2),('Lammkotelett','Bob',1),('Lammkotelett','Ivonne',1),('Lammkotelett','Gero',1),
  ('Tomatensuppe','Nick',1),('Tomatensuppe','Ivonne',2),('Tomatensuppe','Gero',2),
  ('Bruschetta','Nick',1),('Bruschetta','Ivonne',1),('Bruschetta','Gero',2),
  ('Nudeln mit Garnelen, Tomatensauce','Nick',2),('Nudeln mit Garnelen, Tomatensauce','Ivonne',2),('Nudeln mit Garnelen, Tomatensauce','Gero',1),
  ('Forelle','Nick',5),('Forelle','Bob',5),('Forelle','Ivonne',2),('Forelle','Gero',3),
  ('Gurkensalat','Nick',2),('Gurkensalat','Bob',3),('Gurkensalat','Ivonne',2),('Gurkensalat','Gero',1),
  ('Baguette mit Kräuterbutter','Nick',2),('Baguette mit Kräuterbutter','Bob',1),('Baguette mit Kräuterbutter','Ivonne',2),('Baguette mit Kräuterbutter','Gero',2),
  ('Hackbällchen, Tomatensauce, Mozarella und Reis','Nick',1),('Hackbällchen, Tomatensauce, Mozarella und Reis','Bob',1),('Hackbällchen, Tomatensauce, Mozarella und Reis','Ivonne',1),('Hackbällchen, Tomatensauce, Mozarella und Reis','Gero',1);

insert into public.dish_ratings(dish_id,user_id,rating,rated_at)
select d.id,m.auth_user_id,(6-s.old_rating) as new_rating,pg_catalog.now()
from source_ratings s
join public.dishes d on d.name=s.dish_name
join public.family_members m on m.name=s.member_name and m.active
on conflict (dish_id,user_id) do update
set rating=excluded.rating,
    rated_at=pg_catalog.now();

-- Entfernt nur Quellbewertungen, die in source_ratings fehlen.
-- Nicht erforderlich, wenn alle blanken Felder bereits keine Zeilen sind.

commit;
