begin;
create extension if not exists pgtap;

-- Nur synthetische Test-UUIDs und ungültige Test-Adressen.
insert into auth.users (id, instance_id, aud, role, email)
values
('00000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','4pfamily-admin@example.invalid'),
('00000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','4pfamily-admin-2@example.invalid'),
('00000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','4pfamily-reader@example.invalid'),
('00000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','4pfamily-reader-2@example.invalid'),
('00000000-0000-4000-8000-000000000099','00000000-0000-0000-0000-000000000000','authenticated','authenticated','4pfamily-foreign@example.invalid')
on conflict do nothing;

insert into public.family_members(auth_user_id,name,role,active) values
('00000000-0000-4000-8000-000000000001','Test Gero','admin',true),
('00000000-0000-4000-8000-000000000002','Test Ivonne','admin',true),
('00000000-0000-4000-8000-000000000003','Test Nick','reader',true),
('00000000-0000-4000-8000-000000000004','Test Bob','reader',true)
on conflict do nothing;

insert into public.evening_walks(walk_date,participation)
values ('2099-01-01','both');

set local role anon;
select is_empty(
  'select * from public.evening_walks',
  'Gast darf evening_walks nicht lesen'
);

prepare guest_write as
  insert into public.evening_walks(walk_date,participation) values ('2099-01-02','nick');
select throws_ok('guest_write', null, null, 'Gast darf evening_walks nicht schreiben');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000099',false);
select is_empty(
  'select * from public.evening_walks',
  'Fremder Auth-User darf evening_walks nicht lesen'
);

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
select isnt_empty(
  'select * from public.evening_walks',
  'Reader darf evening_walks lesen'
);
prepare reader_write as
  insert into public.evening_walks(walk_date,participation) values ('2099-01-02','nick');
select throws_ok('reader_write', null, null, 'Reader darf evening_walks nicht schreiben');
prepare reader_settings_write as
  update public.app_settings set fairness_start_date='2026-01-01';
select throws_ok('reader_settings_write', null, null, 'Reader darf app_settings nicht ändern');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
prepare admin_insert as
  insert into public.evening_walks(walk_date,participation) values ('2099-01-02','nick');
select lives_ok('admin_insert', 'Admin darf evening_walks erstellen');
prepare admin_update as
  update public.evening_walks set participation='bob' where walk_date='2099-01-02';
select lives_ok('admin_update', 'Admin darf evening_walks ändern');
prepare admin_delete as
  delete from public.evening_walks where walk_date='2099-01-02';
select lives_ok('admin_delete', 'Admin darf evening_walks löschen');
prepare admin_settings_update as
  update public.app_settings set fairness_start_date='2026-01-01';
select lives_ok('admin_settings_update', 'Admin darf app_settings ändern');

rollback;
