-- Trigger functions are not meant to be called through the API. Supabase grants EXECUTE on new
-- functions to anon and authenticated by default; a trigger fires whatever its caller's privileges,
-- so revoking it changes nothing for the triggers and removes them from /rest/v1/rpc.
-- Found by the Supabase security advisor on 2026-12-16.
revoke all on function public.organization_members_rules(), public.organizations_rules(),
  public.saved_work_rules(), public.account_settings_rules() from public, anon, authenticated;
