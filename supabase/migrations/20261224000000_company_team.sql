-- Working together in a company: who changed an item last, earlier versions, notes on an item,
-- and the company key. Design: docs/ACCOUNTS-DESIGN.md, section 15.
-- The content of versions, notes and keys is encrypted in the browser, like saved work.

-- ---------------------------------------------------------------- tables

alter table public.saved_work add column updated_by uuid references auth.users (id) on delete set null;

-- Earlier versions of a company's coatings. Written only by the trigger below.
create table public.saved_work_versions (
  work_id        uuid not null references public.saved_work (id) on delete cascade,
  number         integer not null,                                        -- 1, 2, 3 ... for this item
  org_id         uuid not null references public.organizations (id) on delete cascade,
  data           jsonb not null,
  format_version integer not null,
  saved_by       uuid references auth.users (id) on delete set null,
  saved_at       timestamptz not null default now(),
  primary key (work_id, number)
);
create index saved_work_versions_org on public.saved_work_versions (org_id);

create table public.work_notes (
  id         uuid primary key default gen_random_uuid(),
  work_id    uuid not null references public.saved_work (id) on delete cascade,
  org_id     uuid not null references public.organizations (id) on delete cascade,
  body       jsonb not null check (pg_column_size(body) <= 16384),
  written_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index work_notes_work on public.work_notes (work_id, created_at);
create index work_notes_org on public.work_notes (org_id);

-- The company key, encrypted ("wrapped") in the browser with the company passphrase. The service
-- holds neither the passphrase nor the key. A new passphrase adds a row; no row is ever changed.
create table public.organization_keys (
  org_id     uuid not null references public.organizations (id) on delete cascade,
  generation integer not null check (generation >= 1),
  wrapped    jsonb not null check (pg_column_size(wrapped) <= 8192),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (org_id, generation)
);

alter table public.saved_work_versions enable row level security;
alter table public.work_notes          enable row level security;
alter table public.organization_keys   enable row level security;
alter table public.saved_work_versions force row level security;
alter table public.work_notes          force row level security;
alter table public.organization_keys   force row level security;

-- Supabase grants everything on new tables by default: take it back, then give only what is needed.
revoke all on public.saved_work_versions, public.work_notes, public.organization_keys from anon, authenticated, public;
grant select                 on public.saved_work_versions to authenticated;
grant select, insert, delete on public.work_notes          to authenticated;
grant select, insert         on public.organization_keys   to authenticated;

-- ---------------------------------------------------------------- policies

create policy "members read versions" on public.saved_work_versions for select to authenticated
  using (public.org_role(org_id) is not null);
create policy "two-factor" on public.saved_work_versions as restrictive for all to authenticated
  using ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id));

create policy "members read notes" on public.work_notes for select to authenticated
  using (public.org_role(org_id) is not null);
create policy "writers add notes" on public.work_notes for insert to authenticated
  with check (written_by = (select auth.uid()) and public.org_role(org_id) in ('owner', 'admin', 'member'));
create policy "remove: own note, or company admins" on public.work_notes for delete to authenticated
  using (public.org_role(org_id) in ('owner', 'admin') or (public.org_role(org_id) = 'member' and written_by = (select auth.uid())));
create policy "only after opt-in: add" on public.work_notes as restrictive for insert to authenticated
  with check ((select public.account_saving_on()));
create policy "two-factor" on public.work_notes as restrictive for all to authenticated
  using ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id))
  with check ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id));

create policy "members read the wrapped key" on public.organization_keys for select to authenticated
  using (public.org_role(org_id) is not null);
create policy "admins set a new key" on public.organization_keys for insert to authenticated
  with check (created_by = (select auth.uid()) and public.org_role(org_id) in ('owner', 'admin'));
create policy "two-factor" on public.organization_keys as restrictive for all to authenticated
  using ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id))
  with check ((select public.account_mfa_ok()) and public.org_mfa_ok(org_id));

-- ---------------------------------------------------------------- rules a client cannot skip

-- As in 20261216000000, plus: the database writes who changed the item last. A change made by the
-- database itself (an account being deleted) is not an edit, so it keeps the revision and the time.
create or replace function public.saved_work_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (new.user_id <> old.user_id and (current_user = 'authenticated' or old.org_id is null))
       or new.id <> old.id or new.created_at <> old.created_at or new.tool <> old.tool
       or new.org_id is distinct from old.org_id
       or (new.saved_by is distinct from old.saved_by and (new.saved_by is not null or current_user = 'authenticated')) then
      raise exception 'owner, company, id, tool and creation time cannot change' using errcode = '42501';
    end if;
    if current_user <> 'authenticated' then return new; end if;
    new.updated_by := auth.uid();
    new.revision := old.revision + 1;
  else
    new.revision := 1;
    new.created_at := now();
    new.saved_by := new.user_id;
    new.updated_by := new.user_id;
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

-- Keeps each saved state of a company's coating, the newest 30 of them.
create or replace function public.saved_work_keep_version() returns trigger
language plpgsql security definer set search_path = '' as $$
declare next_number integer;
begin
  if new.org_id is null or new.tool <> 'coating' then return null; end if;
  if tg_op = 'UPDATE' and new.data = old.data then return null; end if;   -- a new label is not a new version
  if pg_column_size(new.data) > 131072 then return null; end if;          -- a real design takes up to about 40 kB; history is not a file store
  select coalesce(max(v.number), 0) + 1 into next_number from public.saved_work_versions v where v.work_id = new.id;
  insert into public.saved_work_versions (work_id, number, org_id, data, format_version, saved_by, saved_at)
    values (new.id, next_number, new.org_id, new.data, new.format_version, new.updated_by, new.updated_at);
  delete from public.saved_work_versions v where v.work_id = new.id and v.number <= next_number - 30;
  return null;
end $$;
create trigger saved_work_keep_version after insert or update of data on public.saved_work
  for each row execute function public.saved_work_keep_version();

-- A note belongs to the company of its item, whatever the client sends.
create or replace function public.work_notes_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.id := gen_random_uuid();
  new.org_id := (select w.org_id from public.saved_work w where w.id = new.work_id);
  new.written_by := auth.uid();
  new.created_at := now();
  if new.org_id is null or public.org_role(new.org_id) is null then
    raise exception 'notes belong to company work' using errcode = '42501';
  end if;
  if (select count(*) from public.work_notes n where n.work_id = new.work_id) >= 500 then
    raise exception 'too many notes: at most 500 on one item' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger work_notes_rules before insert on public.work_notes
  for each row execute function public.work_notes_rules();

-- Keys come one after another, so two admins cannot set two "next" keys at once.
create or replace function public.organization_keys_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_by := auth.uid();
  new.created_at := now();
  if public.org_role(new.org_id) is null then raise exception 'only owners and admins set the company key' using errcode = '42501'; end if;
  if new.generation <> (select coalesce(max(k.generation), 0) + 1 from public.organization_keys k where k.org_id = new.org_id) then
    raise exception 'the company key was changed meanwhile' using errcode = 'P0001';
  end if;
  if new.generation > 100 then raise exception 'too many company keys' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger organization_keys_rules before insert on public.organization_keys
  for each row execute function public.organization_keys_rules();

-- Trigger functions are not part of the API.
revoke all on function public.saved_work_rules(), public.saved_work_keep_version(), public.work_notes_rules(),
  public.organization_keys_rules() from public, anon, authenticated;

-- What was saved before this change counts as last changed by the person who saved it, and as version 1.
alter table public.saved_work disable trigger saved_work_rules;
update public.saved_work set updated_by = saved_by;
alter table public.saved_work enable trigger saved_work_rules;
insert into public.saved_work_versions (work_id, number, org_id, data, format_version, saved_by, saved_at)
  select id, 1, org_id, data, format_version, saved_by, updated_at from public.saved_work where org_id is not null and tool = 'coating';
