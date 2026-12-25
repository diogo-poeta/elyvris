-- Tests of shared projects: what guests can and cannot reach, roles, keys, two-factor and account deletion.
-- Same conventions as business.sql: one transaction, rolled back; a failure stops with "FAIL".

\set ON_ERROR_STOP 1
\set QUIET 1
\set O '''00000000-0000-4000-8000-0000000000c1'''
\set M '''00000000-0000-4000-8000-0000000000c2'''
\set V '''00000000-0000-4000-8000-0000000000c3'''
\set G '''00000000-0000-4000-8000-0000000000c4'''
\set C '''00000000-0000-4000-8000-0000000000c5'''
\set X '''00000000-0000-4000-8000-0000000000c6'''

begin;
insert into auth.users (id, email, email_confirmed_at) values
  (:O, 'owner@host.invalid', now()), (:M, 'member@host.invalid', now()), (:V, 'viewer@host.invalid', now()),
  (:G, 'editor@guest.invalid', now()), (:C, 'comment@guest.invalid', now()), (:X, 'boss@guest.invalid', now());
create function pg_temp.claims(u uuid, aal text) returns text language sql as $$
  select json_build_object('sub', u, 'role', 'authenticated', 'aal', aal,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text;
$$;
create temp table t (k text primary key, v text);
grant select, insert, update on t to authenticated;
create function pg_temp.k(name text) returns uuid language sql as $$ select v::uuid from t where k = name $$;
grant execute on function pg_temp.k(text) to authenticated;
insert into public.account_settings (user_id, save_to_account) select id, true from auth.users where email like '%@host.invalid' or email like '%@guest.invalid';

select set_config('request.jwt.claims', pg_temp.claims(:X, 'aal1'), true);
set local role authenticated;
insert into t values ('other', public.create_organization('Guest Coatings'));
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
insert into t values ('host', public.create_organization('Host Optics'));
reset role;
insert into public.organization_members (org_id, user_id, role, email) values (pg_temp.k('host'), :M, 'member', 'member@host.invalid'), (pg_temp.k('host'), :V, 'viewer', 'viewer@host.invalid');

-- ---------------------------------------------------------------- making a project and inviting
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  begin perform public.create_project(pg_temp.k('host'), 'Leak'); raise exception 'FAIL: a member opened a project to outsiders';
  exception when insufficient_privilege then raise notice 'ok: only owners and admins create a project'; end;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
do $$ declare p uuid; r text; begin
  begin perform public.create_project(pg_temp.k('other'), 'Not mine'); raise exception 'FAIL: project in another company';
  exception when insufficient_privilege then null; end;
  p := public.create_project(pg_temp.k('host'), ' Lens project '); insert into t values ('p', p);
  insert into t values ('p2', public.create_project(pg_temp.k('host'), 'Second project'));
  begin perform public.create_project(p, 'Nested'); raise exception 'FAIL: a project inside a project';
  exception when insufficient_privilege then raise notice 'ok: a project belongs to a company, never to a project'; end;
  foreach r in array array['owner', 'admin', 'viewer'] loop
    begin perform public.create_invite(p, 'x@guest.invalid', r, 'Guest'); raise exception 'FAIL: guest invited as %', r;
    exception when invalid_parameter_value then null; end;
  end loop;
  begin perform public.create_invite(pg_temp.k('host'), 'x@guest.invalid', 'commenter'); raise exception 'FAIL: commenter in a company';
  exception when invalid_parameter_value then raise notice 'ok: a guest can only comment or edit; a colleague cannot be a commenter'; end;
  begin perform public.create_invite(p, 'x@guest.invalid', 'member'); raise exception 'FAIL: guest without a company';
  exception when invalid_parameter_value then raise notice 'ok: a guest is always labelled with a company'; end;
  insert into t values ('ig', public.create_invite(p, 'editor@guest.invalid', 'member', 'Guest Coatings')), ('ic', public.create_invite(p, 'comment@guest.invalid', 'commenter', 'Guest Coatings')),
    ('im', public.create_invite(p, 'member@host.invalid', 'commenter', 'Elsewhere'));
  insert into public.organization_keys (org_id, generation, wrapped, host_box) values (p, 1, '{"g":1}', '{"h":1}');
  insert into public.organization_keys (org_id, generation, wrapped) values (pg_temp.k('host'), 1, '{"secret":1}');
  insert into public.saved_work (tool, name, data, org_id) values ('coating', 'internal', '{"x":1}', pg_temp.k('host'));
  insert into public.saved_work (tool, name, data, org_id) values ('coating', 'other project', '{"x":1}', pg_temp.k('p2'));
  insert into public.saved_work (tool, name, data, org_id) values ('coating', 'shared', '{"v":1}', p) returning id into p; insert into t values ('item', p);
  begin insert into public.saved_work (tool, name, data, org_id) values ('studio', 'no', '{}', pg_temp.k('p')); raise exception 'FAIL: other work in a project';
  exception when invalid_parameter_value then raise notice 'ok: a project holds coatings only'; end;
  begin update public.organizations set host_id = null where id = pg_temp.k('p'); raise exception 'FAIL: project detached';
  exception when insufficient_privilege then null; end;
  begin update public.organizations set host_id = pg_temp.k('other') where id = pg_temp.k('host'); raise exception 'FAIL: company put under another';
  exception when insufficient_privilege then raise notice 'ok: the host of a project never changes'; end;
end $$;
reset role;

-- ---------------------------------------------------------------- the guests join
select set_config('request.jwt.claims', pg_temp.claims(:G, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.my_projects()) or exists (select 1 from public.project_people(pg_temp.k('p'))) then raise exception 'FAIL: seen before joining'; end if;
  begin perform public.accept_invite((select v from t where k = 'ic')); raise exception 'FAIL: used the invitation of someone else';
  exception when insufficient_privilege then raise notice 'ok: a project invitation works only for its email address'; end;
  perform public.accept_invite((select v from t where k = 'ig'));
end $$;
do $$ declare n int; begin
  if (select string_agg(name || '|' || host_name || '|' || role || '|' || guest, ',') from public.my_projects()) <> 'Lens project|Host Optics|member|true' then raise exception 'FAIL: my_projects'; end if;
  if (select string_agg(name, ',') from public.organizations) <> 'Lens project' then raise exception 'FAIL: a guest reads the host company'; end if;
  if (select string_agg(name, ',') from public.saved_work) <> 'shared' or exists (select 1 from public.saved_work_versions where org_id <> pg_temp.k('p')) then raise exception 'FAIL: a guest reads other work'; end if;
  if (select string_agg(wrapped::text, ',') from public.organization_keys) <> '{"g": 1}' then raise exception 'FAIL: a guest reads the key of the company'; end if;
  if (select string_agg(email, ',') from public.organization_members) <> 'editor@guest.invalid' then raise exception 'FAIL: a guest reads the members of the host'; end if;
  if exists (select 1 from public.organization_invites) then raise exception 'FAIL: a guest reads invitations'; end if;
  raise notice 'ok: a guest sees one project, and nothing else of the company: no other work, project, member, invitation or key';
  if (select string_agg(email || '|' || company || '|' || guest, ',' order by email) from public.project_people(pg_temp.k('p'))) <> 'editor@guest.invalid|Guest Coatings|true,owner@host.invalid|Host Optics|false' then raise exception 'FAIL: people'; end if;
  raise notice 'ok: of the host, a guest sees only the people who worked in the project';
  if exists (select 1 from public.project_people(pg_temp.k('p2'))) or exists (select 1 from public.project_people(pg_temp.k('host'))) then raise exception 'FAIL: people elsewhere'; end if;
  begin perform public.create_invite(pg_temp.k('p'), 'friend@guest.invalid', 'member', 'Guest'); raise exception 'FAIL: a guest invited someone';
  exception when insufficient_privilege then null; end;
  begin perform public.create_project(pg_temp.k('host'), 'Mine'); raise exception 'FAIL: a guest made a project';
  exception when insufficient_privilege then null; end;
  begin insert into public.organization_keys (org_id, generation, wrapped) values (pg_temp.k('p'), 2, '{}'); raise exception 'FAIL: a guest set the key';
  exception when insufficient_privilege then null; end;
  begin insert into public.saved_work (tool, name, data, org_id) values ('coating', 'x', '{}', pg_temp.k('host')); raise exception 'FAIL: a guest saved into the company';
  exception when insufficient_privilege then null; end;
  update public.organizations set name = 'Hijack'; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a guest renamed the project'; end if;
  delete from public.organizations; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a guest deleted the project'; end if;
  update public.organization_members set role = 'commenter'; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a guest changed a role'; end if;
  raise notice 'ok: a guest cannot invite, rename, delete, set the key, change roles or save into the company';
  update public.saved_work set data = '{"v":2}' where id = pg_temp.k('item'); get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: an editor could not edit'; end if;
  insert into public.saved_work (tool, name, data, org_id) values ('coating', 'from the guest', '{"g":1}', pg_temp.k('p'));
  delete from public.saved_work where id = pg_temp.k('item'); get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a guest deleted the host''s design'; end if;
  raise notice 'ok: a guest who can edit changes and adds designs, and cannot delete those of others';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:C, 'aal1'), true);
set local role authenticated;
do $$ declare n int; begin
  perform public.accept_invite((select v from t where k = 'ic'));
  update public.saved_work set data = '{"v":3}'; get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a commenter edited'; end if;
  begin insert into public.saved_work (tool, name, data, org_id) values ('coating', 'x', '{}', pg_temp.k('p')); raise exception 'FAIL: a commenter saved';
  exception when insufficient_privilege then null; end;
  insert into public.work_notes (work_id, body) values (pg_temp.k('item'), '{"c":1}'), (pg_temp.k('item'), '{"c":2}');
  delete from public.work_notes where body = '{"c":2}'; get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: a commenter could not delete an own note'; end if;
  raise notice 'ok: a commenter reads and writes notes, and cannot change a design';
end $$;
reset role;

-- ---------------------------------------------------------------- the host's side
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ declare n int; begin
  if (select string_agg(name || role || guest, ',') from public.my_projects()) <> 'Lens projectmemberfalse,Second projectmemberfalse' then raise exception 'FAIL: colleagues do not see the projects'; end if;
  perform public.accept_invite((select v from t where k = 'im'));
  if (select role || guest from public.my_projects() where id = pg_temp.k('p')) <> 'memberfalse' or (select count(*) from public.project_people(pg_temp.k('p')) where email = 'member@host.invalid') <> 1 then raise exception 'FAIL: a colleague became a guest'; end if;
  raise notice 'ok: colleagues have the project through their role in the company, never as guests';
  if (select count(*) from public.project_people(pg_temp.k('p'))) <> 5 then raise exception 'FAIL: the host does not see everyone'; end if;
  update public.organization_members set role = 'commenter' where org_id = pg_temp.k('p'); get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a member manages guests'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:V, 'aal1'), true);
set local role authenticated;
do $$ begin
  if not exists (select 1 from public.saved_work where id = pg_temp.k('item')) then raise exception 'FAIL: a viewer cannot follow the project'; end if;
  begin insert into public.work_notes (work_id, body) values (pg_temp.k('item'), '{}'); raise exception 'FAIL: a viewer wrote in a project';
  exception when insufficient_privilege then raise notice 'ok: a viewer of the company stays a viewer in its projects'; end;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
do $$ declare r text; begin
  foreach r in array array['owner', 'admin', 'viewer'] loop
    begin update public.organization_members set role = r where org_id = pg_temp.k('p') and user_id = '00000000-0000-4000-8000-0000000000c4'; raise exception 'FAIL: guest became %', r;
    exception when insufficient_privilege then null; end;
  end loop;
  begin update public.organization_members set role = 'commenter' where org_id = pg_temp.k('host') and role = 'member'; raise exception 'FAIL: commenter in a company';
  exception when invalid_parameter_value then null; end;
  begin update public.organization_members set company = 'Other' where org_id = pg_temp.k('p'); raise exception 'FAIL: label changed';
  exception when insufficient_privilege then raise notice 'ok: a guest never becomes owner, admin or viewer, and keeps the company label'; end;
end $$;
reset role;

-- ---------------------------------------------------------------- others, anon, two-factor
select set_config('request.jwt.claims', pg_temp.claims(:X, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.my_projects()) or exists (select 1 from public.saved_work) or exists (select 1 from public.organizations where id <> pg_temp.k('other')) then raise exception 'FAIL: the guest''s own company sees the project'; end if;
  raise notice 'ok: the other people of the guest''s company see nothing';
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform public.my_projects(); raise exception 'FAIL: anon'; exception when insufficient_privilege then null; end;
  begin perform public.project_people(null); raise exception 'FAIL: anon'; exception when insufficient_privilege then null; end;
  begin perform public.create_project(null, 'x'); raise exception 'FAIL: anon'; exception when insufficient_privilege then null; end;
  begin perform public.create_invite(null, 'x', 'x', 'x'); raise exception 'FAIL: anon'; exception when insufficient_privilege then raise notice 'ok: anon reaches no project function'; end;
end $$;
reset role;
update public.organizations set require_mfa = true where id = pg_temp.k('host');
select set_config('request.jwt.claims', pg_temp.claims(:G, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.my_projects()) or exists (select 1 from public.saved_work) or exists (select 1 from public.project_people(pg_temp.k('p'))) then raise exception 'FAIL: guest without two-factor'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:G, 'aal2'), true);
set local role authenticated;
do $$ begin
  if not exists (select 1 from public.my_projects()) or not exists (select 1 from public.saved_work) then raise exception 'FAIL: guest with two-factor'; end if;
  raise notice 'ok: two-factor required by the company holds for the guests of its projects';
end $$;
reset role;
update public.organizations set require_mfa = false where id = pg_temp.k('host');

-- ---------------------------------------------------------------- leaving and deleting
-- The only person listed in the project deletes the account: the project and their design must stay.
delete from public.organization_members where user_id = :C;
select set_config('request.jwt.claims', pg_temp.claims(:C, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.my_projects()) or exists (select 1 from public.saved_work) or exists (select 1 from public.work_notes) then raise exception 'FAIL: a removed guest still reads'; end if;
  raise notice 'ok: a removed guest loses the project at once';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:G, 'aal1'), true);
set local role authenticated;
select public.delete_my_account();
reset role;
do $$ begin
  if not exists (select 1 from public.organizations where id = pg_temp.k('p')) then raise exception 'FAIL: a guest''s account took the project along'; end if;
  if (select user_id::text || coalesce(saved_by::text, '-') from public.saved_work where name = 'from the guest') <> '00000000-0000-4000-8000-0000000000c1-' then raise exception 'FAIL: the guest''s design was not handed over'; end if;
  raise notice 'ok: a guest who deletes the account leaves the project and its designs in place';
end $$;
-- A colleague who leaves the company loses its projects.
delete from public.organization_members where user_id = :M;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.my_projects()) or exists (select 1 from public.saved_work) then raise exception 'FAIL: a former colleague still reads the project'; end if;
  raise notice 'ok: leaving the company ends access to its projects';
end $$;
reset role;
update public.organization_members set role = 'admin' where user_id = :V;
select set_config('request.jwt.claims', pg_temp.claims(:V, 'aal1'), true);
set local role authenticated;
do $$ declare n int; begin
  delete from public.organizations where id = pg_temp.k('host'); get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: an admin deleted the company'; end if;
  delete from public.organizations where id = pg_temp.k('p'); get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: an admin cannot delete a project'; end if;
  raise notice 'ok: an admin can delete a project, not the company';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
delete from public.organizations where id = pg_temp.k('host');
reset role;
do $$ begin
  if exists (select 1 from public.organizations where id = pg_temp.k('p2')) or exists (select 1 from public.saved_work) or exists (select 1 from public.organization_keys) then raise exception 'FAIL: a project left behind'; end if;
  raise notice 'ok: deleting a company deletes its projects';
end $$;
rollback;
\echo 'project SQL tests: passed'
