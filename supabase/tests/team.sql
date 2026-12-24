-- Tests of working together: last editor, versions, notes and the company key.
-- Same conventions as business.sql: one transaction, rolled back; a failure stops with "FAIL".

\set ON_ERROR_STOP 1
\set QUIET 1
\set O '''00000000-0000-4000-8000-0000000000b1'''
\set A '''00000000-0000-4000-8000-0000000000b2'''
\set M '''00000000-0000-4000-8000-0000000000b3'''
\set V '''00000000-0000-4000-8000-0000000000b4'''
\set X '''00000000-0000-4000-8000-0000000000b5'''

begin;
insert into auth.users (id, email, email_confirmed_at) values
  (:O, 'owner@team.invalid', now()), (:A, 'admin@team.invalid', now()), (:M, 'member@team.invalid', now()),
  (:V, 'viewer@team.invalid', now()), (:X, 'other@team.invalid', now());
create function pg_temp.claims(u uuid, aal text) returns text language sql as $$
  select json_build_object('sub', u, 'role', 'authenticated', 'aal', aal,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text;
$$;
create temp table t (k text primary key, v text);
grant select, insert, update on t to authenticated;

-- Company one with four people; company two belongs to X.
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
insert into t values ('org', public.create_organization('Team Optics'));
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:X, 'aal1'), true);
set local role authenticated;
insert into t values ('org2', public.create_organization('Other Optics'));
reset role;
insert into public.organization_members (org_id, user_id, role, email)
  select (select v from t where k = 'org')::uuid, u, r, e from (values (:A::uuid, 'admin', 'admin@team.invalid'), (:M::uuid, 'member', 'member@team.invalid'), (:V::uuid, 'viewer', 'viewer@team.invalid')) x(u, r, e);
insert into public.account_settings (user_id, save_to_account) values (:O, true), (:A, true), (:M, true), (:V, true), (:X, true);

-- ---------------------------------------------------------------- the company key
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  begin insert into public.organization_keys (org_id, generation, wrapped) values ((select v from t where k = 'org')::uuid, 1, '{}'); raise exception 'FAIL: a member set the key';
  exception when insufficient_privilege then raise notice 'ok: only owners and admins set the company key'; end;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid := (select v from t where k = 'org'); n int; begin
  insert into public.organization_keys (org_id, generation, wrapped, created_by, created_at) values (org, 1, '{"g":1}', '00000000-0000-4000-8000-0000000000b1', '2000-01-01');
  if (select created_by from public.organization_keys where org_id = org) <> '00000000-0000-4000-8000-0000000000b2' or (select created_at from public.organization_keys where org_id = org) < now() - interval '1 day' then
    raise exception 'FAIL: the client chose who set the key'; end if;
  begin insert into public.organization_keys (org_id, generation, wrapped) values (org, 3, '{}'); raise exception 'FAIL: skipped a key';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: company keys follow one another'; end;
  begin update public.organization_keys set wrapped = '{}'; raise exception 'FAIL: a key was changed';
  exception when insufficient_privilege then null; end;
  begin delete from public.organization_keys; raise exception 'FAIL: a key was deleted';
  exception when insufficient_privilege then raise notice 'ok: a company key is never changed or deleted'; end;
  begin insert into public.organization_keys (org_id, generation, wrapped) values ((select v from t where k = 'org2')::uuid, 1, '{}'); raise exception 'FAIL: set the key of another company';
  exception when insufficient_privilege then raise notice 'ok: nobody sets the key of another company'; end;
end $$;
reset role;

-- ---------------------------------------------------------------- last editor and versions
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid := (select v from t where k = 'org'); item uuid; begin
  insert into public.saved_work (tool, name, data, org_id, updated_by) values ('coating', 'AR', '{"v":1}', org, '00000000-0000-4000-8000-0000000000b1') returning id into item;
  insert into t values ('item', item);
  if (select updated_by from public.saved_work where id = item) <> '00000000-0000-4000-8000-0000000000b3' then raise exception 'FAIL: the client chose the editor'; end if;
  insert into public.saved_work (tool, name, data) values ('coating', 'mine', '{"p":1}') returning id into item; insert into t values ('private', item);
  if exists (select 1 from public.saved_work_versions where work_id = item) then raise exception 'FAIL: personal work kept versions'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
set local role authenticated;
do $$ declare item uuid := (select v from t where k = 'item'); begin
  update public.saved_work set data = '{"v":2}', updated_by = '00000000-0000-4000-8000-0000000000b3' where id = item;
  if (select updated_by from public.saved_work where id = item) <> '00000000-0000-4000-8000-0000000000b2' then raise exception 'FAIL: wrong last editor'; end if;
  raise notice 'ok: the database records who changed an item last';
  update public.saved_work set name = 'AR visible' where id = item;
  if (select string_agg(number || (data ->> 'v') || right(saved_by::text, 1), ',' order by number) from public.saved_work_versions where work_id = item) <> '113,222' then raise exception 'FAIL: versions'; end if;
  raise notice 'ok: each saved state is a version with its author; a new label is not a version';
  begin insert into public.saved_work_versions (work_id, number, org_id, data, format_version) select id, 99, org_id, '{}', 1 from public.saved_work where id = item; raise exception 'FAIL: history written by a client';
  exception when insufficient_privilege then null; end;
  begin update public.saved_work_versions set data = '{}'; raise exception 'FAIL: history changed';
  exception when insufficient_privilege then null; end;
  begin delete from public.saved_work_versions; raise exception 'FAIL: history deleted';
  exception when insufficient_privilege then raise notice 'ok: nobody can add, change or delete history'; end;
  for i in 3..35 loop update public.saved_work set data = jsonb_build_object('v', i) where id = item; end loop;
  if (select count(*) || ':' || min(number) || ':' || max(number) from public.saved_work_versions where work_id = item) <> '30:6:35' then raise exception 'FAIL: not the newest 30'; end if;
  raise notice 'ok: the newest 30 versions stay, and keep their numbers';
  update public.saved_work set data = (select jsonb_build_object('big', string_agg(md5(i::text), '')) from generate_series(1, 6000) i) where id = item;
  if (select max(number) from public.saved_work_versions where work_id = item) <> 35 then raise exception 'FAIL: history kept a very large file'; end if;
  raise notice 'ok: history does not store very large files';
end $$;
reset role;

-- ---------------------------------------------------------------- notes
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ declare item uuid := (select v from t where k = 'item'); id1 uuid; begin
  insert into public.work_notes (work_id, org_id, body, written_by) values (item, (select v from t where k = 'org2')::uuid, '{"c":1}', '00000000-0000-4000-8000-0000000000b1') returning id into id1;
  insert into t values ('note', id1);
  if (select org_id::text || written_by from public.work_notes where id = id1) <> (select v from t where k = 'org') || '00000000-0000-4000-8000-0000000000b3' then raise exception 'FAIL: the client chose the author or company of a note'; end if;
  raise notice 'ok: a note gets its author and company from the database';
  begin insert into public.work_notes (work_id, body) values ((select v from t where k = 'private')::uuid, '{}'); raise exception 'FAIL: note on personal work';
  exception when insufficient_privilege then raise notice 'ok: notes belong to company work'; end;
  begin update public.work_notes set body = '{}'; raise exception 'FAIL: note rewritten';
  exception when insufficient_privilege then raise notice 'ok: a note cannot be rewritten'; end;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:V, 'aal1'), true);
set local role authenticated;
do $$ declare item uuid := (select v from t where k = 'item'); n int; begin
  if (select count(*) from public.work_notes) <> 1 or (select count(*) from public.saved_work_versions) <> 30 or (select count(*) from public.organization_keys) <> 1 then raise exception 'FAIL: a viewer cannot follow the work'; end if;
  begin insert into public.work_notes (work_id, body) values (item, '{}'); raise exception 'FAIL: viewer wrote a note';
  exception when insufficient_privilege then null; end;
  delete from public.work_notes; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: viewer deleted a note'; end if;
  raise notice 'ok: a viewer reads history and notes, and writes nothing';
end $$;
reset role;

-- ---------------------------------------------------------------- another company, anon, two-factor
select set_config('request.jwt.claims', pg_temp.claims(:X, 'aal1'), true);
set local role authenticated;
do $$ declare n int; begin
  if exists (select 1 from public.work_notes) or exists (select 1 from public.saved_work_versions) or exists (select 1 from public.organization_keys) then raise exception 'FAIL: another company sees the work'; end if;
  begin insert into public.work_notes (work_id, org_id, body) values ((select v from t where k = 'item')::uuid, (select v from t where k = 'org2')::uuid, '{}'); raise exception 'FAIL: note on the work of another company';
  exception when insufficient_privilege then null; end;
  delete from public.work_notes; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: deleted a note of another company'; end if;
  raise notice 'ok: another company sees no key, version or note, and cannot write one';
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform 1 from public.saved_work_versions; raise exception 'FAIL: anon reads versions'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.work_notes; raise exception 'FAIL: anon reads notes'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.organization_keys; raise exception 'FAIL: anon reads keys'; exception when insufficient_privilege then null; end;
  raise notice 'ok: anon reaches no key, version or note';
end $$;
reset role;
update public.organizations set require_mfa = true where id = (select v from t where k = 'org')::uuid;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.work_notes) or exists (select 1 from public.saved_work_versions) or exists (select 1 from public.organization_keys) then raise exception 'FAIL: two-factor not required'; end if;
  begin insert into public.work_notes (work_id, body) values ((select v from t where k = 'item')::uuid, '{}'); raise exception 'FAIL: note without two-factor';
  exception when insufficient_privilege then raise notice 'ok: a company that requires two-factor requires it for keys, versions and notes too'; end;
end $$;
reset role;
update public.organizations set require_mfa = false;

-- ---------------------------------------------------------------- opt-in, removal, deletion
update public.account_settings set save_to_account = false where user_id = :M;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  begin insert into public.work_notes (work_id, body) values ((select v from t where k = 'item')::uuid, '{}'); raise exception 'FAIL: note without opt-in';
  exception when insufficient_privilege then raise notice 'ok: notes need the opt-in, like saved work'; end;
end $$;
reset role;
-- The admin deletes their account: the design, its versions and the key stay, without their name.
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
insert into t values ('rev', (select revision from public.saved_work where id = (select v from t where k = 'item')::uuid));
set local role authenticated;
select public.delete_my_account();
reset role;
do $$ declare item uuid := (select v from t where k = 'item'); begin
  if (select updated_by from public.saved_work where id = item) is not null or (select count(*) from public.saved_work_versions where work_id = item and saved_by is null) <> 30
     or (select created_by from public.organization_keys) is not null then raise exception 'FAIL: a deleted person is still named'; end if;
  if (select revision from public.saved_work where id = item)::text <> (select v from t where k = 'rev') then raise exception 'FAIL: deleting an account counted as an edit'; end if;
  raise notice 'ok: when a person deletes their account, the company keeps its work and history without their name';
end $$;
-- A removed member loses history and notes at once.
delete from public.organization_members where user_id = :M;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.work_notes) or exists (select 1 from public.saved_work_versions) or exists (select 1 from public.organization_keys) then raise exception 'FAIL: removed member still reads'; end if;
  raise notice 'ok: a removed member loses keys, versions and notes at once';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
delete from public.saved_work where id = (select v from t where k = 'item')::uuid;
do $$ begin
  if exists (select 1 from public.work_notes) or exists (select 1 from public.saved_work_versions) then raise exception 'FAIL: history left behind'; end if;
  raise notice 'ok: deleting an item deletes its versions and notes';
end $$;
delete from public.organizations where id = (select v from t where k = 'org')::uuid;
reset role;
do $$ begin
  if exists (select 1 from public.organization_keys) then raise exception 'FAIL: key left behind'; end if;
  raise notice 'ok: deleting a company deletes its keys';
end $$;
rollback;
\echo 'team SQL tests: passed'
