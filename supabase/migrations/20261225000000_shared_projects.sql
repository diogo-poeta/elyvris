-- Shared projects: a company works on chosen coatings with people from other companies.
-- Design: docs/ACCOUNTS-DESIGN.md, section 16.
-- A project is a space of its own (own work, versions, notes and key) that belongs to a company, its host.
-- People of the host reach it through their role in the host, so leaving the host ends that too.
-- The rows of organization_members with a project's id are its guests, and only they.

alter table public.organizations add column host_id uuid references public.organizations (id) on delete cascade;
alter table public.organizations add constraint organizations_not_own_host check (host_id <> id);
create index organizations_host on public.organizations (host_id) where host_id is not null;

-- 'commenter': reads everything in the project and writes notes. Only for guests.
alter table public.organization_members drop constraint organization_members_role_check;
alter table public.organization_members add constraint organization_members_role_check check (role in ('owner', 'admin', 'member', 'viewer', 'commenter'));
alter table public.organization_invites drop constraint organization_invites_role_check;
alter table public.organization_invites add constraint organization_invites_role_check check (role in ('admin', 'member', 'viewer', 'commenter'));
-- The guest's company, as written by the person who invited them. Not verified.
alter table public.organization_members add column company text check (char_length(company) between 1 and 80);
alter table public.organization_invites add column company text check (char_length(company) between 1 and 80);
grant select (company) on public.organization_invites to authenticated;

-- The project's keys, encrypted in the browser with the key of the host company: colleagues of the
-- host then need no second passphrase.
alter table public.organization_keys add column host_box jsonb check (pg_column_size(host_box) <= 8192);

-- ---------------------------------------------------------------- who may do what

-- The caller's role in a company or project, or null. In a project, the role in the host counts first.
create or replace function public.org_role(p_org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.role from public.organizations p join public.organization_members m on m.org_id = p.host_id
      where p.id = p_org and m.user_id = auth.uid()),
    (select m.role from public.organization_members m where m.org_id = p_org and m.user_id = auth.uid()));
$$;
-- Two-factor required by the host also holds in its projects, for guests too.
create or replace function public.org_mfa_ok(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from public.organizations o left join public.organizations h on h.id = o.host_id
                      where o.id = p_org and (o.require_mfa or h.require_mfa));
$$;

drop policy "owners delete the company" on public.organizations;
create policy "owners delete the company, admins a project" on public.organizations for delete to authenticated
  using ((select public.org_role(id)) = 'owner' or (host_id is not null and (select public.org_role(id)) = 'admin'));

drop policy "writers add notes" on public.work_notes;
create policy "writers and commenters add notes" on public.work_notes for insert to authenticated
  with check (written_by = (select auth.uid()) and public.org_role(org_id) in ('owner', 'admin', 'member', 'commenter'));
drop policy "remove: own note, or company admins" on public.work_notes;
create policy "remove: own note, or company admins" on public.work_notes for delete to authenticated
  using (public.org_role(org_id) in ('owner', 'admin') or (public.org_role(org_id) in ('member', 'commenter') and written_by = (select auth.uid())));

-- ---------------------------------------------------------------- rules a client cannot skip

create or replace function public.organizations_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- created_by may only become empty, when its account is deleted (the foreign key does that, not a client).
  if new.id <> old.id or new.created_at <> old.created_at or new.host_id is distinct from old.host_id
     or (new.created_by is distinct from old.created_by and (new.created_by is not null or current_user = 'authenticated')) then
    raise exception 'id, host, creator and creation time cannot change' using errcode = '42501';
  end if;
  new.name := btrim(new.name);
  new.updated_at := now();
  return new;
end $$;

-- As before, plus: a guest can only comment or edit, and 'commenter' exists only in projects.
create or replace function public.organization_members_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.org_id <> old.org_id or new.user_id <> old.user_id or new.email <> old.email or new.joined_at <> old.joined_at
       or new.company is distinct from old.company then
      raise exception 'only the role of a member can change' using errcode = '42501';
    end if;
    if exists (select 1 from public.organizations o where o.id = new.org_id and o.host_id is not null) then
      if new.role not in ('member', 'commenter') then raise exception 'a guest can comment or edit' using errcode = '42501'; end if;
    elsif new.role = 'commenter' then raise exception 'unknown role' using errcode = '22023';
    end if;
  end if;
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from public.organizations o where o.id = old.org_id)   -- not while the company itself is being deleted
     and (select count(*) from public.organization_members m where m.org_id = old.org_id and m.role = 'owner') <= 1 then
    raise exception 'a company needs an owner: make someone else owner first, or delete the company' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Projects hold coatings only, at most 200.
create or replace function public.saved_work_project_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.org_id is not null and exists (select 1 from public.organizations o where o.id = new.org_id and o.host_id is not null) then
    if new.tool <> 'coating' then raise exception 'a project holds coatings only' using errcode = '22023'; end if;
    if (select count(*) from public.saved_work w where w.org_id = new.org_id) >= 200 then
      raise exception 'project full: at most 200 coatings' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger saved_work_project_rules before insert on public.saved_work
  for each row execute function public.saved_work_project_rules();
revoke all on function public.organizations_rules(), public.organization_members_rules(), public.saved_work_project_rules() from public, anon, authenticated;

-- ---------------------------------------------------------------- functions the page calls

-- As before, but projects do not count as companies.
create or replace function public.create_organization(p_name text, p_country text default null, p_vat text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); new_id uuid; mail text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not public.account_mfa_ok() then raise exception 'two-factor needed' using errcode = '42501'; end if;
  if (select count(*) from public.organizations o where o.created_by = uid and o.host_id is null) >= 10 then
    raise exception 'at most 10 companies per person' using errcode = 'P0001';
  end if;
  select u.email into mail from auth.users u where u.id = uid;
  insert into public.organizations (name, country, vat_number, created_by)
    values (btrim(p_name), nullif(upper(btrim(p_country)), ''), nullif(upper(replace(btrim(p_vat), ' ', '')), ''), uid)
    returning id into new_id;
  insert into public.organization_members (org_id, user_id, role, email) values (new_id, uid, 'owner', coalesce(mail, ''));
  return new_id;
end $$;

create or replace function public.create_project(p_host uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if coalesce(public.org_role(p_host), '') not in ('owner', 'admin')
     or not exists (select 1 from public.organizations o where o.id = p_host and o.host_id is null) then
    raise exception 'only owners and admins share a project' using errcode = '42501';
  end if;
  if not (public.account_mfa_ok() and public.org_mfa_ok(p_host)) then raise exception 'two-factor needed' using errcode = '42501'; end if;
  if (select count(*) from public.organizations o where o.host_id = p_host) >= 50 then
    raise exception 'at most 50 projects per company' using errcode = 'P0001';
  end if;
  insert into public.organizations (name, host_id, created_by) values (btrim(p_name), p_host, auth.uid()) returning id into new_id;
  return new_id;
end $$;

-- The projects the caller can open, with the name of the host, which a guest cannot read otherwise.
create or replace function public.my_projects()
returns table (id uuid, name text, host_id uuid, host_name text, role text, guest boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, h.id, h.name, public.org_role(p.id),
      not exists (select 1 from public.organization_members m where m.org_id = h.id and m.user_id = auth.uid()), p.created_at
    from public.organizations p join public.organizations h on h.id = p.host_id
    where public.org_role(p.id) is not null and public.account_mfa_ok() and public.org_mfa_ok(p.id)
    order by lower(p.name), p.created_at;
$$;

-- Who is in a project. A guest sees the other guests, and of the host only the people who worked in this project.
create or replace function public.project_people(p_project uuid)
returns table (user_id uuid, email text, role text, company text, guest boolean)
language plpgsql stable security definer set search_path = '' as $$
declare host uuid; inside boolean;
begin
  select o.host_id into host from public.organizations o where o.id = p_project;
  if host is null or public.org_role(p_project) is null or not (public.account_mfa_ok() and public.org_mfa_ok(p_project)) then return; end if;
  inside := exists (select 1 from public.organization_members m where m.org_id = host and m.user_id = auth.uid());
  return query
    select m.user_id, m.email, m.role, h.name, false
      from public.organization_members m join public.organizations h on h.id = m.org_id
      where m.org_id = host and (inside
        or exists (select 1 from public.organizations o where o.id = p_project and o.created_by = m.user_id)
        or exists (select 1 from public.saved_work w where w.org_id = p_project and m.user_id in (w.user_id, w.saved_by, w.updated_by))
        or exists (select 1 from public.saved_work_versions v where v.org_id = p_project and v.saved_by = m.user_id)
        or exists (select 1 from public.work_notes n where n.org_id = p_project and n.written_by = m.user_id))
    union all
    select m.user_id, m.email, m.role, m.company, true
      from public.organization_members m
      where m.org_id = p_project and not exists (select 1 from public.organization_members x where x.org_id = host and x.user_id = m.user_id);
end $$;

-- As before, plus the guest's company. In a project the roles are 'member' (can edit) and 'commenter'.
drop function public.create_invite(uuid, text, text);
create function public.create_invite(p_org uuid, p_email text, p_role text, p_company text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare secret text; project boolean; firm text := nullif(btrim(p_company), '');
begin
  if coalesce(public.org_role(p_org), '') not in ('owner', 'admin') then
    raise exception 'only owners and admins invite' using errcode = '42501';
  end if;
  if not (public.account_mfa_ok() and public.org_mfa_ok(p_org)) then raise exception 'two-factor needed' using errcode = '42501'; end if;
  select o.host_id is not null into project from public.organizations o where o.id = p_org;
  if p_role is null or (project and p_role not in ('member', 'commenter')) or (not project and p_role not in ('admin', 'member', 'viewer')) then
    raise exception 'unknown role' using errcode = '22023';
  end if;
  if project and firm is null then raise exception 'name the company of the guest' using errcode = '22023'; end if;
  if p_email is null or p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or char_length(p_email) > 254 then raise exception 'not an email address' using errcode = '22023'; end if;
  if (select count(*) from public.organization_members m where m.org_id = p_org) >= 50 then
    raise exception 'company full: at most 50 members' using errcode = 'P0001';
  end if;
  if (select count(*) from public.organization_invites i where i.org_id = p_org and i.accepted_at is null and i.expires_at > now()) >= 100 then
    raise exception 'too many open invitations' using errcode = 'P0001';
  end if;
  secret := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');   -- 244 random bits
  insert into public.organization_invites (org_id, email, role, token_hash, invited_by, company)
    values (p_org, lower(btrim(p_email)), p_role, encode(sha256(convert_to(secret, 'UTF8')), 'hex'), auth.uid(), case when project then firm end);
  return secret;
end $$;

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
  -- Someone of the host already has the project through their own role.
  if not exists (select 1 from public.organizations o join public.organization_members m on m.org_id = o.host_id
                  where o.id = inv.org_id and m.user_id = uid) then
    insert into public.organization_members (org_id, user_id, role, email, company) values (inv.org_id, uid, inv.role, lower(mail), inv.company)
      on conflict (org_id, user_id) do nothing;
  end if;
  update public.organization_invites set accepted_at = now() where id = inv.id;
  return inv.org_id;
end $$;

revoke all on function public.create_project(uuid, text), public.my_projects(), public.project_people(uuid), public.create_invite(uuid, text, text, text) from public, anon;
grant execute on function public.create_project(uuid, text), public.my_projects(), public.project_people(uuid), public.create_invite(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------- account deletion, with projects

-- As before, plus: a guest who deletes the account never takes the host's project along. What they
-- saved there stays, handed to an owner of the host. Deleting a company deletes its projects.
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
    where o.host_id is null
      and exists (select 1 from public.organization_members m where m.org_id = o.id and m.user_id = uid)
      and not exists (select 1 from public.organization_members m where m.org_id = o.id and m.user_id <> uid);
  update public.saved_work w
    set user_id = (select m.user_id from public.organizations o join public.organization_members m on m.org_id = coalesce(o.host_id, o.id)
                    where o.id = w.org_id and m.role = 'owner' and m.user_id <> uid
                    order by m.joined_at limit 1)
    where w.org_id is not null and w.user_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
