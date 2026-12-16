-- Elyvris business accounts: companies, members with roles, invitations by link, company work.
-- Design: docs/ACCOUNTS-DESIGN.md, section 13. Applies after 20261215000000_accounts.sql.
-- Rows in the company tables are created only through the security-definer functions below
-- (create_organization, create_invite, accept_invite), so no client can insert them directly.

-- ---------------------------------------------------------------- tables

create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 120),
  country     text check (country ~ '^[A-Z]{2}$'),
  vat_number  text check (vat_number ~ '^[A-Z]{2}[A-Z0-9]{2,13}$'),   -- format only
  require_mfa boolean not null default false,                         -- every member must use two-factor
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.organization_members (
  org_id    uuid not null references public.organizations (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  role      text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  email     text not null,
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index organization_members_user on public.organization_members (user_id);

create table public.organization_invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id) on delete cascade,
  email       text not null check (char_length(email) between 3 and 254),
  role        text not null check (role in ('admin', 'member', 'viewer')),
  token_hash  text not null unique,
  invited_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);
create index organization_invites_org on public.organization_invites (org_id);

alter table public.saved_work add column org_id uuid references public.organizations (id) on delete cascade;
alter table public.saved_work add column saved_by uuid references auth.users (id) on delete set null;
create index saved_work_org on public.saved_work (org_id, updated_at desc) where org_id is not null;

alter table public.organizations        enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invites enable row level security;
alter table public.organizations        force row level security;
alter table public.organization_members force row level security;
alter table public.organization_invites force row level security;

revoke all on public.organizations, public.organization_members, public.organization_invites from anon, public;
grant select, update, delete on public.organizations to authenticated;
grant select, update, delete on public.organization_members to authenticated;
-- The hash of an invitation's secret is never readable.
grant select (id, org_id, email, role, invited_by, created_at, expires_at, accepted_at), delete on public.organization_invites to authenticated;

-- ---------------------------------------------------------------- helpers

-- The caller's role in a company, or null.
create or replace function public.org_role(p_org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.organization_members m where m.org_id = p_org and m.user_id = auth.uid();
$$;
-- True unless the company requires two-factor and this session has not used it.
create or replace function public.org_mfa_ok(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from public.organizations o where o.id = p_org and o.require_mfa);
$$;
revoke all on function public.org_role(uuid), public.org_mfa_ok(uuid) from public, anon;
grant execute on function public.org_role(uuid), public.org_mfa_ok(uuid) to authenticated;

-- ---------------------------------------------------------------- policies: companies

create policy "members read their companies" on public.organizations for select to authenticated
  using ((select public.org_role(id)) is not null);
create policy "admins edit the profile" on public.organizations for update to authenticated
  using ((select public.org_role(id)) in ('owner', 'admin')) with check ((select public.org_role(id)) in ('owner', 'admin'));
create policy "owners delete the company" on public.organizations for delete to authenticated
  using ((select public.org_role(id)) = 'owner');
create policy "two-factor" on public.organizations as restrictive for all to authenticated
  using ((select public.account_mfa_ok()) and public.org_mfa_ok(id))
  with check ((select public.account_mfa_ok()) and public.org_mfa_ok(id));

create policy "members see who is in" on public.organization_members for select to authenticated
  using ((select public.org_role(org_id)) is not null);
create policy "admins change roles" on public.organization_members for update to authenticated
  using ((select public.org_role(org_id)) in ('owner', 'admin') and (role <> 'owner' or (select public.org_role(org_id)) = 'owner'))
  with check ((select public.org_role(org_id)) in ('owner', 'admin') and (role <> 'owner' or (select public.org_role(org_id)) = 'owner'));
create policy "leave, or admins remove" on public.organization_members for delete to authenticated
  using (user_id = (select auth.uid())
      or ((select public.org_role(org_id)) in ('owner', 'admin') and (role <> 'owner' or (select public.org_role(org_id)) = 'owner')));
create policy "two-factor" on public.organization_members as restrictive for all to authenticated
  using ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id))
  with check ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id));

create policy "admins see invitations" on public.organization_invites for select to authenticated
  using ((select public.org_role(org_id)) in ('owner', 'admin'));
create policy "admins withdraw invitations" on public.organization_invites for delete to authenticated
  using ((select public.org_role(org_id)) in ('owner', 'admin'));
create policy "two-factor" on public.organization_invites as restrictive for all to authenticated
  using ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id));

-- ---------------------------------------------------------------- policies: saved work, personal and company

drop policy "own rows: read"   on public.saved_work;
drop policy "own rows: add"    on public.saved_work;
drop policy "own rows: change" on public.saved_work;
drop policy "own rows: remove" on public.saved_work;

create policy "read: own or company" on public.saved_work for select to authenticated
  using ((org_id is null and user_id = (select auth.uid())) or (org_id is not null and public.org_role(org_id) is not null));
create policy "add: own, or company as a writer" on public.saved_work for insert to authenticated
  with check (user_id = (select auth.uid()) and (org_id is null or public.org_role(org_id) in ('owner', 'admin', 'member')));
create policy "change: own, or company as a writer" on public.saved_work for update to authenticated
  using ((org_id is null and user_id = (select auth.uid())) or (org_id is not null and public.org_role(org_id) in ('owner', 'admin', 'member')))
  with check ((org_id is null and user_id = (select auth.uid())) or (org_id is not null and public.org_role(org_id) in ('owner', 'admin', 'member')));
create policy "remove: own, company admins, or the member who saved it" on public.saved_work for delete to authenticated
  using ((org_id is null and user_id = (select auth.uid()))
      or (org_id is not null and (public.org_role(org_id) in ('owner', 'admin') or (public.org_role(org_id) = 'member' and user_id = (select auth.uid())))));
create policy "company two-factor" on public.saved_work as restrictive for all to authenticated
  using (org_id is null or public.org_mfa_ok(org_id)) with check (org_id is null or public.org_mfa_ok(org_id));

-- ---------------------------------------------------------------- rules a client cannot skip

create or replace function public.saved_work_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    -- Only delete_my_account (running as the table owner, not as a signed-in client) may hand
    -- company work to another member.
    if (new.user_id <> old.user_id and (current_user = 'authenticated' or old.org_id is null))
       or new.id <> old.id or new.created_at <> old.created_at or new.tool <> old.tool
       or new.org_id is distinct from old.org_id
       or (new.saved_by is distinct from old.saved_by and (new.saved_by is not null or current_user = 'authenticated')) then
      raise exception 'owner, company, id, tool and creation time cannot change' using errcode = '42501';
    end if;
    new.revision := old.revision + 1;
  else
    new.revision := 1;
    new.created_at := now();
    new.saved_by := new.user_id;
    if new.org_id is null then
      if (select count(*) from public.saved_work w where w.user_id = new.user_id and w.org_id is null) >= 500 then
        raise exception 'account full: at most 500 saved items' using errcode = 'P0001';
      end if;
    elsif (select count(*) from public.saved_work w where w.org_id = new.org_id) >= 2000 then
      raise exception 'company full: at most 2000 saved items' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.organizations_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- created_by may only become empty, when its account is deleted (the foreign key does that, not a client).
  if new.id <> old.id or new.created_at <> old.created_at
     or (new.created_by is distinct from old.created_by and (new.created_by is not null or current_user = 'authenticated')) then
    raise exception 'id, creator and creation time cannot change' using errcode = '42501';
  end if;
  new.name := btrim(new.name);
  new.updated_at := now();
  return new;
end $$;
create trigger organizations_rules before update on public.organizations
  for each row execute function public.organizations_rules();

-- Members: ids and emails fixed; a company never loses its last owner.
create or replace function public.organization_members_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.org_id <> old.org_id or new.user_id <> old.user_id or new.email <> old.email or new.joined_at <> old.joined_at) then
    raise exception 'only the role of a member can change' using errcode = '42501';
  end if;
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from public.organizations o where o.id = old.org_id)   -- not while the company itself is being deleted
     and (select count(*) from public.organization_members m where m.org_id = old.org_id and m.role = 'owner') <= 1 then
    raise exception 'a company needs an owner: make someone else owner first, or delete the company' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger organization_members_rules before update or delete on public.organization_members
  for each row execute function public.organization_members_rules();

-- ---------------------------------------------------------------- functions the page calls

create or replace function public.create_organization(p_name text, p_country text default null, p_vat text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); new_id uuid; mail text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not public.account_mfa_ok() then raise exception 'two-factor needed' using errcode = '42501'; end if;
  if (select count(*) from public.organizations o where o.created_by = uid) >= 10 then
    raise exception 'at most 10 companies per person' using errcode = 'P0001';
  end if;
  select u.email into mail from auth.users u where u.id = uid;
  insert into public.organizations (name, country, vat_number, created_by)
    values (btrim(p_name), nullif(upper(btrim(p_country)), ''), nullif(upper(replace(btrim(p_vat), ' ', '')), ''), uid)
    returning id into new_id;
  insert into public.organization_members (org_id, user_id, role, email) values (new_id, uid, 'owner', coalesce(mail, ''));
  return new_id;
end $$;

-- Returns the secret for the invitation link. Only its SHA-256 is stored.
create or replace function public.create_invite(p_org uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare secret text;
begin
  if public.org_role(p_org) not in ('owner', 'admin') or public.org_role(p_org) is null then
    raise exception 'only owners and admins invite' using errcode = '42501';
  end if;
  if not (public.account_mfa_ok() and public.org_mfa_ok(p_org)) then raise exception 'two-factor needed' using errcode = '42501'; end if;
  if p_role not in ('admin', 'member', 'viewer') then raise exception 'unknown role' using errcode = '22023'; end if;
  if p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or char_length(p_email) > 254 then raise exception 'not an email address' using errcode = '22023'; end if;
  if (select count(*) from public.organization_members m where m.org_id = p_org) >= 50 then
    raise exception 'company full: at most 50 members' using errcode = 'P0001';
  end if;
  if (select count(*) from public.organization_invites i where i.org_id = p_org and i.accepted_at is null and i.expires_at > now()) >= 100 then
    raise exception 'too many open invitations' using errcode = 'P0001';
  end if;
  secret := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');   -- 244 random bits
  insert into public.organization_invites (org_id, email, role, token_hash, invited_by)
    values (p_org, lower(btrim(p_email)), p_role, encode(sha256(convert_to(secret, 'UTF8')), 'hex'), auth.uid());
  return secret;
end $$;

-- Joins the company of an invitation. The signed-in person's confirmed email must be the invited one.
create or replace function public.accept_invite(p_secret text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); inv public.organization_invites; mail text; confirmed timestamptz;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into inv from public.organization_invites i
    where i.token_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex')
    for update;
  if inv.id is null or inv.accepted_at is not null or inv.expires_at <= now() then
    raise exception 'this invitation is not valid: it may have expired or been used' using errcode = 'P0001';
  end if;
  select u.email, u.email_confirmed_at into mail, confirmed from auth.users u where u.id = uid;
  if confirmed is null or lower(mail) <> inv.email then
    raise exception 'this invitation is for another email address' using errcode = '42501';
  end if;
  insert into public.organization_members (org_id, user_id, role, email) values (inv.org_id, uid, inv.role, lower(mail))
    on conflict (org_id, user_id) do nothing;
  update public.organization_invites set accepted_at = now() where id = inv.id;
  return inv.org_id;
end $$;

revoke all on function public.create_organization(text, text, text), public.create_invite(uuid, text, text), public.accept_invite(text) from public, anon;
grant execute on function public.create_organization(text, text, text), public.create_invite(uuid, text, text), public.accept_invite(text) to authenticated;

-- ---------------------------------------------------------------- account deletion, with companies

-- As before, plus: refuses while the person is the last owner of a company that has other members
-- (they hand over or delete it first); deletes companies where they are the only member; and keeps
-- the work they saved in other companies, handing it to an owner of that company.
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
  if exists (
    select 1 from public.organization_members me
    where me.user_id = uid and me.role = 'owner'
      and not exists (select 1 from public.organization_members o where o.org_id = me.org_id and o.role = 'owner' and o.user_id <> uid)
      and exists (select 1 from public.organization_members o where o.org_id = me.org_id and o.user_id <> uid)) then
    raise exception 'you are the last owner of a company with other members: make someone else owner first, or delete the company' using errcode = 'P0001';
  end if;
  delete from public.organizations o
    where exists (select 1 from public.organization_members m where m.org_id = o.id and m.user_id = uid)
      and not exists (select 1 from public.organization_members m where m.org_id = o.id and m.user_id <> uid);
  update public.saved_work w
    set user_id = (select m.user_id from public.organization_members m where m.org_id = w.org_id and m.role = 'owner' and m.user_id <> uid
                   order by m.joined_at limit 1)
    where w.org_id is not null and w.user_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
