begin;
create extension if not exists pgtap;

-- Synthetische UUIDs, keine echten Familienmitglieder oder Daten.
insert into auth.users (id, instance_id, aud, role, email)
values
('00000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','test-admin-1@example.invalid'),
('00000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','test-admin-2@example.invalid'),
('00000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','test-reader-1@example.invalid'),
('00000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','test-reader-2@example.invalid'),
('00000000-0000-4000-8000-000000000099','00000000-0000-0000-0000-000000000000','authenticated','authenticated','test-foreign@example.invalid')
on conflict do nothing;

insert into public.family_members(auth_user_id,name,role,active) values
('00000000-0000-4000-8000-000000000001','Test Admin 1','admin',true),
('00000000-0000-4000-8000-000000000002','Test Admin 2','admin',true),
('00000000-0000-4000-8000-000000000003','Test Leser 1','reader',true),
('00000000-0000-4000-8000-000000000004','Test Leser 2','reader',true)
on conflict do nothing;

insert into public.evening_walks(walk_date,participation) values ('2099-01-01','both');

set role anon;
select is_empty('select * from public.evening_walks', 'Gast darf keine Hunderunden lesen');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000099';
select is_empty('select * from public.evening_walks', 'Fremder Auth-User darf keine Hunderunden lesen');

set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
select isnt_empty('select * from public.evening_walks', 'Nick-/Reader-Rolle darf lesen');
prepare reader_write as insert into public.evening_walks(walk_date,participation) values ('2099-01-02','nick');
select throws_ok('reader_write', null, null, 'Leser darf nicht schreiben');

set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
prepare admin_write as insert into public.evening_walks(walk_date,participation) values ('2099-01-02','nick');
select lives_ok('admin_write', 'Admin darf schreiben');
prepare admin_update as update public.evening_walks set participation='bob' where walk_date='2099-01-02';
select lives_ok('admin_update', 'Admin darf ändern');
prepare admin_delete as delete from public.evening_walks where walk_date='2099-01-02';
select lives_ok('admin_delete', 'Admin darf löschen');

rollback;
