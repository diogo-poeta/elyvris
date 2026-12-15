-- Elyvris accounts: saved work and the opt-in to save it.
-- Project: "elyvris-accounts" (EU, Frankfurt). Not the Grid project. See docs/ACCOUNTS-DESIGN.md.
-- Every table has Row Level Security: a signed-in person reads and writes only their own rows,
-- and the anon role reaches nothing.

-- ---------------------------------------------------------------- tables

create table public.account_settings (
  user_id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  save_to_account boolean not null default false,   -- the opt-in to save work in the account
  consented_at    timestamptz,                       -- when it was last turned on
  imported_at     timestamptz,                       -- when local work was last offered for copying
  updated_at      timestamptz not null default now()
);

create table public.saved_work (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tool           text not null check (tool in ('studio', 'coating', 'atlas', 'notes')),
  name           text not null check (char_length(name) between 1 and 120),
  data           jsonb not null check (pg_column_size(data) <= 1048576),   -- 1 MB per item
  format_version integer not null default 1 check (format_version between 1 and 1000),
  client_id      text check (char_length(client_id) <= 80),                -- the local id: a repeated import updates
  revision       integer not null default 1,                               -- a save names the revision it changes
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, tool, client_id)
);
create index saved_work_user_tool on public.saved_work (user_id, tool, updated_at desc);

alter table public.account_settings enable row level security;
alter table public.saved_work       enable row level security;
alter table public.account_settings force row level security;
alter table public.saved_work       force row level security;

revoke all on public.account_settings, public.saved_work from anon, public;
grant select, insert, update on public.account_settings to authenticated;
grant select, insert, update, delete on public.saved_work to authenticated;

-- ---------------------------------------------------------------- helpers

-- True when the session may touch account data: a person with a verified two-factor method
-- must have used it in this session (aal2). Security definer so it can read auth.mfa_factors.
create or replace function public.account_mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.account_mfa_ok() from public, anon;
grant execute on function public.account_mfa_ok() to authenticated;

-- True when the person has turned on saving to the account.
create or replace function public.account_saving_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.account_settings s where s.user_id = auth.uid() and s.save_to_account);
$$;
revoke all on function public.account_saving_on() from public, anon;
grant execute on function public.account_saving_on() to authenticated;

-- ---------------------------------------------------------------- policies

create policy "own settings: read"   on public.account_settings for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own settings: add"    on public.account_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own settings: change" on public.account_settings for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "two-factor when enrolled" on public.account_settings as restrictive for all to authenticated
  using ((select public.account_mfa_ok())) with check ((select public.account_mfa_ok()));

create policy "own rows: read"   on public.saved_work for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own rows: add"    on public.saved_work for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own rows: change" on public.saved_work for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: remove" on public.saved_work for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "two-factor when enrolled" on public.saved_work as restrictive for all to authenticated
  using ((select public.account_mfa_ok())) with check ((select public.account_mfa_ok()));
-- New or changed work is accepted only while saving is turned on. Reading and deleting stay allowed.
create policy "only after opt-in: add" on public.saved_work as restrictive for insert to authenticated
  with check ((select public.account_saving_on()));
create policy "only after opt-in: change" on public.saved_work as restrictive for update to authenticated
  using (true) with check ((select public.account_saving_on()));

-- ---------------------------------------------------------------- rules a client cannot skip

create or replace function public.saved_work_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.id <> old.id or new.created_at <> old.created_at or new.tool <> old.tool then
      raise exception 'owner, id, tool and creation time cannot change' using errcode = '42501';
    end if;
    new.revision := old.revision + 1;
  else
    new.revision := 1;
    new.created_at := now();
    if (select count(*) from public.saved_work w where w.user_id = new.user_id) >= 500 then
      raise exception 'account full: at most 500 saved items' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger saved_work_rules before insert or update on public.saved_work
  for each row execute function public.saved_work_rules();

create or replace function public.account_settings_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'owner cannot change' using errcode = '42501';
  end if;
  if new.save_to_account and (tg_op = 'INSERT' or not old.save_to_account) then
    new.consented_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger account_settings_rules before insert or update on public.account_settings
  for each row execute function public.account_settings_rules();

-- ---------------------------------------------------------------- account deletion

-- Deletes the signed-in person's account and, through "on delete cascade", all their saved work.
-- The session must come from a sign-in less than 10 minutes old, so a stolen long-lived
-- session alone cannot delete an account.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  signed_in_at bigint;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not public.account_mfa_ok() then
    raise exception 'two-factor needed' using errcode = '42501';
  end if;
  select max((m ->> 'timestamp')::bigint) into signed_in_at
    from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m;
  if signed_in_at is null or signed_in_at < extract(epoch from now())::bigint - 600 then
    raise exception 'sign in again to delete the account' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
