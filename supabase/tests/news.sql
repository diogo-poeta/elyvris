-- Tests of the news opt-in. Run like accounts.sql: one transaction, rolled back at the end.
\set ON_ERROR_STOP 1
\set QUIET 1
\set A '''aaaaaaaa-0000-4000-8000-000000000001'''
\set B '''bbbbbbbb-0000-4000-8000-000000000002'''

begin;
insert into auth.users (id, email) values (:A, 'a@test.invalid'), (:B, 'b@test.invalid');

select set_config('request.jwt.claims', json_build_object('sub', :A, 'role', 'authenticated', 'aal', 'aal1')::text, true);
set local role authenticated;
do $$ declare s public.account_settings; begin
  insert into public.account_settings (save_to_account) values (true) returning * into s;
  if s.news_opt_in or s.news_consented_at is not null then raise exception 'FAIL: news is on without a choice'; end if;
  raise notice 'ok: news is off until chosen, also when saving is on';

  update public.account_settings set news_opt_in = true, news_consented_at = '2001-01-01' returning * into s;
  if s.news_consented_at is distinct from now() then raise exception 'FAIL: the browser chose the news consent time'; end if;
  update public.account_settings set news_consented_at = '2001-01-01' returning * into s;
  if s.news_consented_at is distinct from now() then raise exception 'FAIL: the browser changed the news consent time'; end if;
  raise notice 'ok: the database records the news consent time';

  update public.account_settings set news_opt_in = false returning * into s;
  if s.news_consented_at is not null or not s.save_to_account then raise exception 'FAIL: turning news off'; end if;
  raise notice 'ok: turning news off clears its time and leaves saving alone';
  update public.account_settings set news_opt_in = true;
end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :B, 'role', 'authenticated', 'aal', 'aal1')::text, true);
set local role authenticated;
do $$ begin
  update public.account_settings set news_opt_in = false;
  if exists (select 1 from public.account_settings) then raise exception 'FAIL: B sees A''s news choice'; end if;
end $$;
reset role;
do $$ begin
  if not (select news_opt_in from public.account_settings where user_id = 'aaaaaaaa-0000-4000-8000-000000000001') then
    raise exception 'FAIL: B changed A''s news choice';
  end if;
  raise notice 'ok: nobody else can see or change the news choice';
end $$;
rollback;
