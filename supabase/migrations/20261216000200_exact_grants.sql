-- Exact table privileges for the API roles.
-- Supabase grants ALL on every new table in public to anon and authenticated by default. The
-- earlier migrations revoked that from anon only, so authenticated kept extra privileges, among
-- them reading organization_invites.token_hash and TRUNCATE. Row Level Security still limited the
-- rows, but the design says nobody reads the hash. Found by running supabase/tests/business.sql
-- against the live project on 2026-12-16, before any real account existed.
revoke all on public.account_settings, public.saved_work, public.organizations,
  public.organization_members, public.organization_invites from anon, authenticated, public;

grant select, insert, update         on public.account_settings     to authenticated;
grant select, insert, update, delete on public.saved_work           to authenticated;
grant select, update, delete         on public.organizations        to authenticated;
grant select, update, delete         on public.organization_members to authenticated;
grant delete                         on public.organization_invites to authenticated;
grant select (id, org_id, email, role, invited_by, created_at, expires_at, accepted_at) on public.organization_invites to authenticated;
