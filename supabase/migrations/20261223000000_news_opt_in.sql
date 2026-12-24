-- News by email: an optional choice, off until the person ticks it on the account page.
-- The existing rules of account_settings apply: each person reads and changes only their own row,
-- and a two-factor account needs its second step.
alter table public.account_settings
  add column news_opt_in       boolean not null default false,  -- the opt-in to news by email
  add column news_consented_at timestamptz;                     -- when it was turned on; empty while it is off

-- The database sets the consent time, so a browser cannot choose or change it.
create or replace function public.account_settings_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'owner cannot change' using errcode = '42501';
  end if;
  if new.save_to_account and (tg_op = 'INSERT' or not old.save_to_account) then
    new.consented_at := now();
  end if;
  if not new.news_opt_in then
    new.news_consented_at := null;
  elsif tg_op = 'INSERT' or not old.news_opt_in then
    new.news_consented_at := now();
  else
    new.news_consented_at := old.news_consented_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
