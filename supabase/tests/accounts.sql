-- Tests of the accounts migration: Row Level Security, the opt-in, two-factor, limits and deletion.
-- Run as the database owner with psql. Everything happens in one transaction that is rolled back,
-- so nothing is left behind. A failed test stops with an error that starts with "FAIL".
--   On a Supabase branch or local Supabase:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/accounts.sql
--   On plain PostgreSQL (with auth-stub.sql): python website/scripts/check_accounts_sql.py

\set ON_ERROR_STOP 1
\set QUIET 1
\set A '''aaaaaaaa-0000-4000-8000-000000000001'''
\set B '''bbbbbbbb-0000-4000-8000-000000000002'''
\set C '''cccccccc-0000-4000-8000-000000000003'''

begin;

insert into auth.users (id, email) values (:A, 'a@test.invalid'), (:B, 'b@test.invalid'), (:C, 'c@test.invalid');
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), :C, 'totp', 'verified', now(), now());

-- claims(user, aal, minutes since sign-in): what PostgREST would set for a request.
create function pg_temp.claims(u uuid, aal text, age_min int) returns text language sql as $$
  select json_build_object('sub', u, 'role', 'authenticated', 'aal', aal,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint - age_min * 60)))::text;
$$;

-- ---------------------------------------------------------------- anon reaches nothing
set local role anon;
do $$ begin
  begin perform 1 from public.saved_work; raise exception 'FAIL: anon can read saved_work';
  exception when insufficient_privilege then raise notice 'ok: anon cannot read saved_work'; end;
  begin perform 1 from public.account_settings; raise exception 'FAIL: anon can read account_settings';
  exception when insufficient_privilege then raise notice 'ok: anon cannot read account_settings'; end;
  begin perform public.delete_my_account(); raise exception 'FAIL: anon can call delete_my_account';
  exception when insufficient_privilege then raise notice 'ok: anon cannot call delete_my_account'; end;
end $$;
reset role;

-- ---------------------------------------------------------------- A: opt-in, then save
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1', 0), true);
set local role authenticated;
do $$ begin
  begin insert into public.saved_work (tool, name, data) values ('studio', 'x', '{}');
    raise exception 'FAIL: saved work accepted before the opt-in';
  exception when insufficient_privilege then raise notice 'ok: saving refused before the opt-in'; end;

  insert into public.account_settings (save_to_account) values (true);
  if (select consented_at from public.account_settings) is null then raise exception 'FAIL: consent time not recorded'; end if;
  raise notice 'ok: opt-in recorded with its time';

  insert into public.saved_work (tool, name, data, client_id) values ('studio', 'A project', '{"shapes": []}', 'local-1');
  insert into public.saved_work (tool, name, data, client_id) values ('coating', 'A coating', '{"l": []}', 'local-2');
  if (select count(*) from public.saved_work) <> 2 then raise exception 'FAIL: A does not see its two rows'; end if;
  raise notice 'ok: A saves and reads its own work';

  -- A repeated import with the same client id updates instead of adding a row.
  insert into public.saved_work (tool, name, data, client_id) values ('studio', 'A project v2', '{"shapes": [1]}', 'local-1')
    on conflict (user_id, tool, client_id) do update set name = excluded.name, data = excluded.data;
  if (select count(*) from public.saved_work) <> 2 or (select revision from public.saved_work where client_id = 'local-1') <> 2 then
    raise exception 'FAIL: repeated import did not update in place';
  end if;
  raise notice 'ok: repeated import updates in place and raises the revision';

  begin insert into public.saved_work (user_id, tool, name, data)
      values ('bbbbbbbb-0000-4000-8000-000000000002', 'studio', 'planted', '{}');
    raise exception 'FAIL: A wrote a row owned by B';
  exception when insufficient_privilege then raise notice 'ok: A cannot write a row for B'; end;

  begin update public.saved_work set user_id = 'bbbbbbbb-0000-4000-8000-000000000002' where client_id = 'local-2';
    raise exception 'FAIL: A moved a row to B';
  exception when insufficient_privilege then raise notice 'ok: A cannot give a row to B'; end;

  begin update public.saved_work set tool = 'atlas' where client_id = 'local-2';
    raise exception 'FAIL: tool changed';
  exception when insufficient_privilege then raise notice 'ok: the tool of a row cannot change'; end;

  begin insert into public.saved_work (tool, name, data) values ('studio', 'big', jsonb_build_object('t', repeat(md5(random()::text), 40000)));
    raise exception 'FAIL: an item over 1 MB was accepted';
  exception when check_violation then raise notice 'ok: items over 1 MB are refused'; end;

  begin insert into public.saved_work (tool, name, data) values ('grid', 'x', '{}');
    raise exception 'FAIL: unknown tool accepted';
  exception when check_violation then raise notice 'ok: unknown tools are refused'; end;

  -- Optimistic concurrency: a save naming an old revision changes nothing.
  update public.saved_work set data = '{"shapes": [2]}' where client_id = 'local-1' and revision = 1;
  if (select data from public.saved_work where client_id = 'local-1') <> '{"shapes": [1]}'::jsonb then
    raise exception 'FAIL: a save against an old revision changed the row';
  end if;
  raise notice 'ok: a save against an old revision changes nothing';
end $$;
reset role;

-- ---------------------------------------------------------------- B sees nothing of A
select set_config('request.jwt.claims', pg_temp.claims(:B, 'aal1', 0), true);
set local role authenticated;
do $$ declare n int; begin
  select count(*) into n from public.saved_work;
  if n <> 0 then raise exception 'FAIL: B sees % of A''s rows', n; end if;
  select count(*) into n from public.account_settings;
  if n <> 0 then raise exception 'FAIL: B sees A''s settings'; end if;
  update public.saved_work set name = 'hijacked';
  delete from public.saved_work;
  raise notice 'ok: B cannot see A''s rows or settings';
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.saved_work where name = 'hijacked') or (select count(*) from public.saved_work) <> 2 then
    raise exception 'FAIL: B changed or deleted A''s rows';
  end if;
  raise notice 'ok: B''s update and delete did not touch A''s rows';
end $$;

-- ---------------------------------------------------------------- withdrawing the opt-in
select set_config('request.jwt.claims', pg_temp.claims(:A, 'aal1', 0), true);
set local role authenticated;
do $$ begin
  update public.account_settings set save_to_account = false;
  begin insert into public.saved_work (tool, name, data) values ('atlas', 'view', '{}');
    raise exception 'FAIL: saving accepted after the opt-in was withdrawn';
  exception when insufficient_privilege then raise notice 'ok: saving stops when the opt-in is withdrawn'; end;
  if (select count(*) from public.saved_work) <> 2 then raise exception 'FAIL: A cannot read after withdrawing'; end if;
  delete from public.saved_work where client_id = 'local-2';
  if (select count(*) from public.saved_work) <> 1 then raise exception 'FAIL: A cannot delete after withdrawing'; end if;
  raise notice 'ok: reading and deleting still work after withdrawing';
  update public.account_settings set save_to_account = true;
end $$;
reset role;

-- ---------------------------------------------------------------- two-factor
select set_config('request.jwt.claims', pg_temp.claims(:C, 'aal2', 0), true);
set local role authenticated;
insert into public.account_settings (save_to_account) values (true);
insert into public.saved_work (tool, name, data) values ('atlas', 'C view', '{}');
reset role;
select set_config('request.jwt.claims', pg_temp.claims(:C, 'aal1', 0), true);
set local role authenticated;
do $$ declare n int; begin
  select count(*) into n from public.saved_work;
  if n <> 0 then raise exception 'FAIL: an aal1 session of a two-factor user reads saved work'; end if;
  select count(*) into n from public.account_settings;
  if n <> 0 then raise exception 'FAIL: an aal1 session of a two-factor user reads settings'; end if;
  begin insert into public.saved_work (tool, name, data) values ('atlas', 'x', '{}');
    raise exception 'FAIL: an aal1 session of a two-factor user can save';
  exception when insufficient_privilege then null; end;
  begin perform public.delete_my_account(); raise exception 'FAIL: aal1 session deleted a two-factor account';
  exception when insufficient_privilege then null; end;
  raise notice 'ok: a two-factor account needs aal2 for everything';
end $$;
reset role;

-- ---------------------------------------------------------------- the 500-item limit
select set_config('request.jwt.claims', pg_temp.claims(:B, 'aal1', 0), true);
set local role authenticated;
insert into public.account_settings (save_to_account) values (true);
insert into public.saved_work (tool, name, data) select 'atlas', 'v' || i, '{}' from generate_series(1, 500) i;
do $$ begin
  begin insert into public.saved_work (tool, name, data) values ('atlas', 'one too many', '{}');
    raise exception 'FAIL: item 501 accepted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: at most 500 items per account'; end;
end $$;

-- ---------------------------------------------------------------- deleting an account
select set_config('request.jwt.claims', pg_temp.claims(:B, 'aal1', 30), true);
do $$ begin
  begin perform public.delete_my_account(); raise exception 'FAIL: an old sign-in deleted the account';
  exception when insufficient_privilege then raise notice 'ok: deletion needs a sign-in under 10 minutes old'; end;
end $$;
select set_config('request.jwt.claims', pg_temp.claims(:B, 'aal1', 1), true);
select public.delete_my_account();
reset role;
do $$ begin
  if exists (select 1 from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000002')
     or exists (select 1 from public.saved_work where user_id = 'bbbbbbbb-0000-4000-8000-000000000002')
     or exists (select 1 from public.account_settings where user_id = 'bbbbbbbb-0000-4000-8000-000000000002') then
    raise exception 'FAIL: deletion left data behind';
  end if;
  if not exists (select 1 from public.saved_work where user_id = 'aaaaaaaa-0000-4000-8000-000000000001') then
    raise exception 'FAIL: deleting B removed A''s work';
  end if;
  raise notice 'ok: deletion removes the account and all its work, and nobody else''s';
end $$;

-- ---------------------------------------------------------------- every public table has RLS and policies
do $$ declare t record; begin
  for t in select c.relname, c.relrowsecurity, c.relforcerowsecurity,
                  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
           from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' loop
    if not t.relrowsecurity or not t.relforcerowsecurity or t.policies = 0 then
      raise exception 'FAIL: table % lacks forced row level security or policies', t.relname;
    end if;
  end loop;
  raise notice 'ok: every public table has forced row level security and policies';
end $$;

rollback;
\echo 'accounts SQL tests: passed'
