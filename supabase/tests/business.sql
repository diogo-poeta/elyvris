-- Tests of business accounts: companies, roles, invitations, company work, two-factor, deletion.
-- Same conventions as accounts.sql: one transaction, rolled back; a failure stops with "FAIL".

\set ON_ERROR_STOP 1
\set QUIET 1
\set O '''00000000-0000-4000-8000-0000000000a1'''
\set A '''00000000-0000-4000-8000-0000000000a2'''
\set M '''00000000-0000-4000-8000-0000000000a3'''
\set V '''00000000-0000-4000-8000-0000000000a4'''
\set X '''00000000-0000-4000-8000-0000000000a5'''

begin;

insert into auth.users (id, email, email_confirmed_at) values
  (:O, 'owner@test.invalid', now()), (:A, 'admin@test.invalid', now()), (:M, 'member@test.invalid', now()),
  (:V, 'viewer@test.invalid', now()), (:X, 'outsider@test.invalid', now());

create function pg_temp.claims(u uuid, aal text) returns text language sql as $$
  select json_build_object('sub', u, 'role', 'authenticated', 'aal', aal,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text;
$$;
-- Values handed from one step to the next (company id, invitation secrets, item ids).
create temp table t (k text primary key, v text);
grant select, insert, update on t to authenticated;

-- ---------------------------------------------------------------- exact privileges of the API roles
do $$ declare got text; want text := 'account_settings:INSERT,SELECT,UPDATE|organization_invites:DELETE|organization_keys:INSERT,SELECT|organization_members:DELETE,SELECT,UPDATE|organizations:DELETE,SELECT,UPDATE|saved_work:DELETE,INSERT,SELECT,UPDATE|saved_work_versions:SELECT|work_notes:DELETE,INSERT,SELECT'; begin
  if exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public' and g.grantee = 'anon') then
    raise exception 'FAIL: anon holds privileges on a public table';
  end if;
  select string_agg(tbl || ':' || privs, '|' order by tbl) into got from (
    select g.table_name as tbl, string_agg(g.privilege_type, ',' order by g.privilege_type) as privs
    from information_schema.role_table_grants g where g.table_schema = 'public' and g.grantee = 'authenticated' group by g.table_name) x;
  if got is distinct from want then raise exception 'FAIL: authenticated holds % instead of %', got, want; end if;
  if has_column_privilege('authenticated', 'public.organization_invites', 'token_hash', 'SELECT') then
    raise exception 'FAIL: authenticated may read invitation hashes';
  end if;
  raise notice 'ok: anon holds nothing; authenticated holds exactly the privileges the design needs (no TRUNCATE, no hash)';
end $$;

-- ---------------------------------------------------------------- creating a company
set local role anon;
do $$ begin
  begin perform public.create_organization('Nope Ltd'); raise exception 'FAIL: anon created a company';
  exception when insufficient_privilege then raise notice 'ok: anon cannot create a company'; end;
end $$;
reset role;

select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid; begin
  org := public.create_organization('  Thin Films GmbH ', 'de', 'DE 123456789');
  insert into t values ('org', org);
  if (select name || '|' || country || '|' || vat_number from public.organizations where id = org) <> 'Thin Films GmbH|DE|DE123456789' then
    raise exception 'FAIL: profile not cleaned';
  end if;
  if (select role from public.organization_members where org_id = org) <> 'owner' then raise exception 'FAIL: creator is not owner'; end if;
  raise notice 'ok: the creator becomes owner; name, country and VAT number are tidied';
  begin perform public.create_organization('Bad VAT', 'DE', '123-45'); raise exception 'FAIL: bad VAT accepted';
  exception when check_violation then raise notice 'ok: a malformed VAT number is refused'; end;
  begin insert into public.organizations (name) values ('Direct insert'); raise exception 'FAIL: direct insert of a company';
  exception when insufficient_privilege then raise notice 'ok: companies are created only through create_organization'; end;
  begin insert into public.organization_members (org_id, user_id, role, email) values (org, '00000000-0000-4000-8000-0000000000a5', 'owner', 'x');
    raise exception 'FAIL: direct insert of a member';
  exception when insufficient_privilege then raise notice 'ok: members join only through an invitation'; end;
  -- Invitations for admin, member and viewer; one for an address nobody here owns.
  insert into t values ('inv_a', public.create_invite(org, 'Admin@Test.invalid', 'admin'));
  insert into t values ('inv_m', public.create_invite(org, 'member@test.invalid', 'member'));
  insert into t values ('inv_v', public.create_invite(org, 'viewer@test.invalid', 'viewer'));
  insert into t values ('inv_old', public.create_invite(org, 'member@test.invalid', 'admin'));
  begin perform public.create_invite(org, 'x@test.invalid', 'owner'); raise exception 'FAIL: invited as owner';
  exception when invalid_parameter_value then raise notice 'ok: nobody is invited straight in as owner'; end;
  if length((select v from t where k = 'inv_a')) < 60 then raise exception 'FAIL: invitation secret too short'; end if;
end $$;
reset role;
update public.organization_invites set expires_at = now() - interval '1 minute' where token_hash = encode(sha256(convert_to((select v from t where k = 'inv_old'), 'UTF8')), 'hex');

-- ---------------------------------------------------------------- an outsider
select set_config('request.jwt.claims', pg_temp.claims(:X, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid := (select v from t where k = 'org'); begin
  if exists (select 1 from public.organizations) or exists (select 1 from public.organization_members) or exists (select 1 from public.organization_invites) then
    raise exception 'FAIL: an outsider sees company data';
  end if;
  raise notice 'ok: an outsider sees no company, member or invitation';
  begin perform public.accept_invite((select v from t where k = 'inv_a')); raise exception 'FAIL: wrong person accepted';
  exception when insufficient_privilege then raise notice 'ok: an invitation works only for its email address'; end;
  begin perform public.accept_invite('guess'); raise exception 'FAIL: guessed secret accepted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: a wrong secret is refused'; end;
  begin perform public.create_invite(org, 'friend@test.invalid', 'member'); raise exception 'FAIL: outsider invited';
  exception when insufficient_privilege then raise notice 'ok: only owners and admins invite'; end;
end $$;
reset role;

-- ---------------------------------------------------------------- accepting
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
set local role authenticated;
do $$ begin
  perform public.accept_invite((select v from t where k = 'inv_a'));
  if (select role from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000a2') <> 'admin' then raise exception 'FAIL: admin not joined'; end if;
  raise notice 'ok: an invitation joins its company with its role (email case does not matter)';
  begin perform public.accept_invite((select v from t where k = 'inv_a')); raise exception 'FAIL: invitation used twice';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: an invitation works once'; end;
  begin perform token_hash from public.organization_invites; raise exception 'FAIL: token hash readable';
  exception when insufficient_privilege then raise notice 'ok: the stored hash of an invitation is not readable'; end;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  begin perform public.accept_invite((select v from t where k = 'inv_old')); raise exception 'FAIL: expired invitation accepted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: an expired invitation is refused'; end;
  perform public.accept_invite((select v from t where k = 'inv_m'));
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:V, 'aal1'), true);
set local role authenticated;
select public.accept_invite((select v from t where k = 'inv_v'));
reset role;

-- ---------------------------------------------------------------- roles
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid := (select v from t where k = 'org'); n int; begin
  if (select count(*) from public.organization_members where org_id = org) <> 4 then raise exception 'FAIL: member list'; end if;
  if exists (select 1 from public.organization_invites) then raise exception 'FAIL: a member sees invitations'; end if;
  update public.organization_members set role = 'admin' where org_id = org;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a member changed roles'; end if;
  delete from public.organization_members where org_id = org and user_id <> '00000000-0000-4000-8000-0000000000a3';
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a member removed someone'; end if;
  update public.organizations set name = 'Hijacked' where id = org;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a member edited the profile'; end if;
  raise notice 'ok: members see who is in, but cannot change roles, remove others or edit the profile';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid := (select v from t where k = 'org'); n int; begin
  update public.organization_members set role = 'admin' where org_id = org and role = 'owner';
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: an admin demoted the owner'; end if;
  begin update public.organization_members set role = 'owner' where org_id = org and user_id = '00000000-0000-4000-8000-0000000000a4';
    raise exception 'FAIL: an admin made an owner';
  exception when insufficient_privilege then raise notice 'ok: admins cannot make or touch owners'; end;
  update public.organizations set name = 'Thin Films AG' where id = org;
  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: an admin could not edit the profile'; end if;
  if (select count(*) from public.organization_invites where org_id = org) <> 4 then raise exception 'FAIL: admin cannot see invitations'; end if;
  raise notice 'ok: admins edit the profile and see invitations';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid := (select v from t where k = 'org'); begin
  begin delete from public.organization_members where org_id = org and user_id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'FAIL: the last owner left';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: the last owner cannot leave'; end;
  begin update public.organization_members set role = 'admin' where org_id = org and user_id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'FAIL: the last owner stepped down';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: the last owner cannot step down'; end;
end $$;
reset role;

-- ---------------------------------------------------------------- company work
-- Saving still needs each person's own opt-in.
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ declare org uuid := (select v from t where k = 'org'); begin
  begin insert into public.saved_work (tool, name, data, org_id) values ('coating', 'x', '{}', org); raise exception 'FAIL: saved without opt-in';
  exception when insufficient_privilege then raise notice 'ok: company saves need the saver''s opt-in too'; end;
  insert into public.account_settings (save_to_account) values (true);
  with r as (insert into public.saved_work (tool, name, data, org_id) values ('coating', 'Shared AR', '{"l":[]}', org) returning id) insert into t select 'm_item', id from r;
  insert into public.saved_work (tool, name, data) values ('studio', 'M private', '{}');
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
set local role authenticated;
insert into public.account_settings (save_to_account) values (true);
do $$ declare org uuid := (select v from t where k = 'org'); n int; begin
  with r as (insert into public.saved_work (tool, name, data, org_id) values ('atlas', 'Shared view', '{}', org) returning id) insert into t select 'a_item', id from r;
  if (select count(*) from public.saved_work) <> 2 then raise exception 'FAIL: admin sees % rows, expected the 2 company items', (select count(*) from public.saved_work); end if;
  raise notice 'ok: company work is shared; personal work of colleagues stays private';
  update public.saved_work set name = 'Shared AR v2' where id = (select v from t where k = 'm_item')::uuid;
  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL: a writer could not change company work'; end if;
  begin update public.saved_work set org_id = null where id = (select v from t where k = 'm_item')::uuid; raise exception 'FAIL: work left its company';
  exception when insufficient_privilege then raise notice 'ok: company work cannot be moved out of the company'; end;
  begin insert into public.saved_work (tool, name, data, org_id) values ('atlas', 'Forged', '{}', org) returning 1 into n;
    update public.saved_work set user_id = '00000000-0000-4000-8000-0000000000a1' where name = 'Forged';
    raise exception 'FAIL: saver changed';
  exception when insufficient_privilege then raise notice 'ok: who saved an item cannot be rewritten'; end;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:V, 'aal1'), true);
set local role authenticated;
insert into public.account_settings (save_to_account) values (true);
do $$ declare org uuid := (select v from t where k = 'org'); n int; begin
  if (select count(*) from public.saved_work where org_id = org) <> 2 then raise exception 'FAIL: viewer cannot read'; end if;
  begin insert into public.saved_work (tool, name, data, org_id) values ('atlas', 'v', '{}', org); raise exception 'FAIL: viewer saved';
  exception when insufficient_privilege then raise notice 'ok: viewers read but cannot save'; end;
  update public.saved_work set name = 'by viewer' where org_id = org;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: viewer changed work'; end if;
  delete from public.saved_work where org_id = org;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: viewer deleted work'; end if;
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ declare n int; begin
  delete from public.saved_work where id = (select v from t where k = 'a_item')::uuid;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: a member deleted a colleague''s item'; end if;
  raise notice 'ok: members delete only what they saved';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:X, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.saved_work) then raise exception 'FAIL: outsider sees company work'; end if;
  raise notice 'ok: outsiders see no company work';
end $$;
reset role;

-- ---------------------------------------------------------------- a company that requires two-factor
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
update public.organizations set require_mfa = true where id = (select v from t where k = 'org')::uuid;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.saved_work where org_id is not null) or exists (select 1 from public.organizations) then
    raise exception 'FAIL: aal1 session reads a company that requires two-factor';
  end if;
  if not exists (select 1 from public.saved_work where org_id is null) then raise exception 'FAIL: personal work hidden too'; end if;
  raise notice 'ok: a company that requires two-factor is hidden from sessions without it; personal work is not';
end $$;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal2'), true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.saved_work where org_id is not null) <> 2 then raise exception 'FAIL: aal2 session cannot read'; end if;
end $$;
reset role;
update public.organizations set require_mfa = false;

-- ---------------------------------------------------------------- removing a member
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
set local role authenticated;
delete from public.organization_members where user_id = :V;
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:V, 'aal1'), true);
set local role authenticated;
do $$ begin
  if exists (select 1 from public.saved_work) or exists (select 1 from public.organizations) then raise exception 'FAIL: removed member still has access'; end if;
  raise notice 'ok: a removed member loses access at once';
end $$;
reset role;

-- ---------------------------------------------------------------- deleting accounts and companies
select set_config('request.jwt.claims', pg_temp.claims(:O, 'aal1'), true);
set local role authenticated;
insert into public.account_settings (save_to_account) values (true);
insert into public.saved_work (tool, name, data, org_id) values ('studio', 'Owner design', '{}', (select v from t where k = 'org')::uuid);
do $$ begin
  begin perform public.delete_my_account(); raise exception 'FAIL: last owner deleted their account';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: the last owner of a company with members cannot delete their account'; end;
end $$;
update public.organization_members set role = 'owner' where user_id = :A;
select public.delete_my_account();
reset role;
do $$ begin
  if (select user_id from public.saved_work where name = 'Owner design') <> '00000000-0000-4000-8000-0000000000a2'
     or (select saved_by from public.saved_work where name = 'Owner design') is not null
     or not exists (select 1 from public.organizations) then
    raise exception 'FAIL: the company or its work did not survive the owner leaving';
  end if;
  raise notice 'ok: after handing over, an owner can delete their account; the company keeps their work';
end $$;
-- Alone in a company: deleting the account deletes the company.
select set_config('request.jwt.claims', pg_temp.claims(:X, 'aal1'), true);
set local role authenticated;
insert into t values ('solo', public.create_organization('Solo Optics'));
select public.delete_my_account();
reset role;
do $$ begin
  if exists (select 1 from public.organizations where id = (select v from t where k = 'solo')::uuid) then raise exception 'FAIL: solo company left behind'; end if;
  raise notice 'ok: a company with no one else in it goes with its last member''s account';
end $$;
-- An owner deletes the company: members, invitations and work go with it.
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1'), true);
set local role authenticated;
delete from public.organizations where id = (select v from t where k = 'org')::uuid;
reset role;
do $$ begin
  if exists (select 1 from public.organization_members) or exists (select 1 from public.organization_invites) or exists (select 1 from public.saved_work where org_id is not null) then
    raise exception 'FAIL: deleting the company left data behind';
  end if;
  if not exists (select 1 from public.saved_work where name = 'M private') then raise exception 'FAIL: personal work deleted with the company'; end if;
  raise notice 'ok: deleting a company removes its members, invitations and work, and no one''s personal work';
end $$;

-- ---------------------------------------------------------------- at most 10 companies per person
select set_config('request.jwt.claims', pg_temp.claims(:M, 'aal1'), true);
set local role authenticated;
do $$ begin
  for i in 1..10 loop perform public.create_organization('Company ' || i); end loop;
  begin perform public.create_organization('Company 11'); raise exception 'FAIL: 11th company';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: at most 10 companies per person'; end;
end $$;
reset role;

rollback;
\echo 'business SQL tests: passed'
