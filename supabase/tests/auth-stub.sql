-- A small stand-in for the parts of Supabase that the accounts migration uses, so the migration
-- and its tests can run on a plain local PostgreSQL (website/scripts/check_accounts_sql.py).
-- NEVER run this on the Supabase project: there these objects already exist.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
-- As in Supabase: new tables and functions in public are granted to the API roles by default.
-- Migrations must therefore revoke what they do not want, not only grant what they do.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated;

create table auth.users (
  id    uuid primary key,
  email text,
  email_confirmed_at timestamptz default now()
);
create table auth.mfa_factors (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  factor_type text not null,
  status      text not null,
  created_at  timestamptz not null,
  updated_at  timestamptz not null
);

-- As in Supabase: the claims of the request's JWT, set by PostgREST for each request.
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid;
$$;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated;
