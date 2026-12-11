-- SolarOps backend, phase 1a: companies (organizations), memberships, invitations and the QR join with approval.
-- Decisions: docs/v5/BACKEND_PLAN.md "Accounts and companies (approved 2026-12-08)".
--  - One person can belong to several companies; every company row is protected by Row Level Security (RLS).
--  - The first sign-up creates a company and becomes its Owner.
--  - Joining: a QR/link for a role → membership "pending" until an Owner approves; or an email invitation bound to the
--    invitee's email → "active" at once. Nobody can find or join a company on their own.
--  - Roles: owner, technician, viewer (the prototype's Owner / Technician / Viewer).

-- ---------------------------------------------------------------------------------------------------------------
-- 0. New tables and functions in public are NOT reachable by API roles unless granted explicitly below.
alter default privileges for role postgres in schema public revoke select, insert, update, delete on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke usage, select on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke execute on functions from public;

-- Helpers live in a schema the Data API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Tables
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  created_by uuid not null default auth.uid() references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);
comment on table public.organizations is 'A company using SolarOps (plant owner or maintenance contractor).';

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) <= 120),
  phone text check (phone is null or phone ~ '^\+?[0-9][0-9 ()/-]{2,19}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Display name and phone of a person, visible to members of the same companies.';

create table public.memberships (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'technician', 'viewer')),
  status text not null check (status in ('pending', 'active', 'removed')),
  joined_via text not null check (joined_via in ('created', 'email_invite', 'link')),
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);
comment on table public.memberships is 'Who belongs to which company, with which role. pending = joined by link, waiting for an Owner.';

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('email', 'link')),
  role text not null check (role in ('owner', 'technician', 'viewer')),
  email text check (email is null or email = lower(email)),
  token_hash text not null unique,
  expires_at timestamptz not null,
  max_uses integer check (max_uses is null or max_uses > 0),
  uses integer not null default 0 check (uses >= 0),
  revoked_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  check ((kind = 'email' and email is not null and max_uses = 1) or (kind = 'link' and email is null)),
  check (kind = 'email' or role <> 'owner') -- a shared link never makes someone Owner
);
create index invitations_org_id_idx on public.invitations (org_id);
comment on table public.invitations is 'Email invitations (single use, bound to the email) and join links/QR (role, expiry, optional use limit). Only a hash of the token is stored.';

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Membership checks used by policies (security definer so policies on memberships do not recurse).
create or replace function private.is_member(p_org uuid, p_roles text[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active'
      and (p_roles is null or m.role = any (p_roles))
  );
$$;
create or replace function private.shares_org(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships a join public.memberships b on b.org_id = a.org_id
    where a.user_id = (select auth.uid()) and a.status = 'active' and b.user_id = p_user and b.status <> 'removed'
  );
$$;
revoke execute on function private.is_member(uuid, text[]), private.shares_org(uuid) from public, anon;
grant execute on function private.is_member(uuid, text[]), private.shares_org(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Triggers
-- A profile for every new account (name from the sign-up form or Google, if given).
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

-- The person creating a company becomes its Owner.
create or replace function private.handle_new_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.memberships (org_id, user_id, role, status, joined_via, approved_by, approved_at)
  values (new.id, new.created_by, 'owner', 'active', 'created', new.created_by, now());
  return new;
end;
$$;
create trigger on_org_created after insert on public.organizations for each row execute function private.handle_new_org();

-- A company always keeps at least one active Owner.
create or replace function private.keep_an_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and old.status = 'active' and (tg_op = 'DELETE' or new.role <> 'owner' or new.status <> 'active') then
    if exists (select 1 from public.organizations o where o.id = old.org_id) and not exists (
      select 1 from public.memberships m where m.org_id = old.org_id and m.role = 'owner' and m.status = 'active' and m.user_id <> old.user_id
    ) then
      raise exception 'last_owner' using hint = 'A company needs at least one active Owner.';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger memberships_keep_owner before update or delete on public.memberships for each row execute function private.keep_an_owner();

-- Approval bookkeeping and timestamps.
create or replace function private.touch_membership()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if old.status = 'pending' and new.status = 'active' then
    new.approved_by := (select auth.uid());
    new.approved_at := now();
  end if;
  -- the keys of a membership never change
  new.org_id := old.org_id; new.user_id := old.user_id; new.joined_via := old.joined_via; new.created_at := old.created_at;
  return new;
end;
$$;
create trigger memberships_touch before update on public.memberships for each row execute function private.touch_membership();

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); new.id := old.id; return new; end;
$$;
create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Row Level Security
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;

-- organizations: members see their companies; Owners rename. Companies are created with create_organization() (below).
create policy org_select on public.organizations for select to authenticated using ((select private.is_member(id)));
create policy org_update on public.organizations for update to authenticated
  using ((select private.is_member(id, array['owner']))) with check ((select private.is_member(id, array['owner'])));

-- profiles: your own, and people who share a company with you.
create policy profile_select on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.shares_org(id)));
create policy profile_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- memberships: you see your own rows (also while pending); active members see their company's members.
-- Only Owners change memberships (approve, change role, remove). Rows are created only by the functions below.
create policy membership_select on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_member(org_id)));
create policy membership_update on public.memberships for update to authenticated
  using ((select private.is_member(org_id, array['owner']))) with check ((select private.is_member(org_id, array['owner'])));

-- invitations: Owners of the company only.
create policy invitation_select on public.invitations for select to authenticated using ((select private.is_member(org_id, array['owner'])));
create policy invitation_update on public.invitations for update to authenticated
  using ((select private.is_member(org_id, array['owner']))) with check ((select private.is_member(org_id, array['owner'])));

-- Grants: signed-in users only; no anonymous access to any of these tables.
grant select, update on public.organizations to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.memberships to authenticated;
grant select, update on public.invitations to authenticated;
grant all on public.organizations, public.profiles, public.memberships, public.invitations to service_role;
-- Owners may only change these columns on an invitation (revoke it); memberships only role and status.
revoke update on public.invitations from authenticated;
grant update (revoked_at) on public.invitations to authenticated;
revoke update on public.memberships from authenticated;
grant update (role, status) on public.memberships to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
revoke update on public.organizations from authenticated;
grant update (name) on public.organizations to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Functions the app calls (RPC). Each checks the caller itself.

-- Anyone signed in creates a company and becomes its Owner (trigger on_org_created adds the membership).
create or replace function private.create_organization(p_name text)
returns table (org_id uuid, org_name text)
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  insert into public.organizations (name, created_by) values (btrim(p_name), (select auth.uid())) returning id into v_id;
  return query select v_id, btrim(p_name);
end;
$$;

-- Owner creates an email invitation or a join link/QR. Returns the token ONCE (only its hash is stored).
create or replace function private.create_invitation(p_org uuid, p_kind text, p_role text, p_email text default null, p_days integer default 7, p_max_uses integer default null)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_id uuid;
  v_exp timestamptz := now() + make_interval(days => least(greatest(coalesce(p_days, 7), 1), 30));
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  if not private.is_member(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if p_kind not in ('email', 'link') then raise exception 'invalid_kind'; end if;
  if p_kind = 'email' and (p_email is null or p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then raise exception 'invalid_email'; end if;
  insert into public.invitations (org_id, kind, role, email, token_hash, expires_at, max_uses, created_by)
  values (p_org, p_kind, p_role, case when p_kind = 'email' then lower(btrim(p_email)) end,
          encode(extensions.digest(v_token, 'sha256'), 'hex'), v_exp,
          case when p_kind = 'email' then 1 else p_max_uses end, (select auth.uid()))
  returning id into v_id;
  return query select v_id, v_token, v_exp;
end;
$$;

-- A signed-in person uses a token. Email invitation: their account email must match → active at once.
-- Link/QR: → pending until an Owner approves. Returns the company and the resulting status.
create or replace function private.accept_invitation(p_token text)
returns table (org_id uuid, org_name text, status text, role text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invitations;
  v_email text;
  v_status text;
  v_existing public.memberships;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_inv from public.invitations i where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') for update;
  if not found or v_inv.revoked_at is not null then raise exception 'invitation_invalid'; end if;
  if v_inv.expires_at < now() then raise exception 'invitation_expired'; end if;
  if v_inv.max_uses is not null and v_inv.uses >= v_inv.max_uses then raise exception 'invitation_used'; end if;
  if v_inv.kind = 'email' then
    select lower(u.email) into v_email from auth.users u where u.id = v_uid and u.email_confirmed_at is not null;
    if v_email is distinct from v_inv.email then raise exception 'invitation_other_email'; end if;
    v_status := 'active';
  else
    v_status := 'pending';
  end if;
  select * into v_existing from public.memberships m where m.org_id = v_inv.org_id and m.user_id = v_uid;
  if found and v_existing.status = 'active' then
    return query select v_inv.org_id, (select o.name from public.organizations o where o.id = v_inv.org_id), 'active'::text, v_existing.role;
    return;
  end if;
  insert into public.memberships (org_id, user_id, role, status, joined_via, approved_by, approved_at)
  values (v_inv.org_id, v_uid, v_inv.role, v_status, case when v_inv.kind = 'email' then 'email_invite' else 'link' end,
          case when v_status = 'active' then v_inv.created_by end, case when v_status = 'active' then now() end)
  on conflict on constraint memberships_pkey do update
    set role = excluded.role, status = excluded.status, joined_via = excluded.joined_via, approved_by = excluded.approved_by, approved_at = excluded.approved_at, updated_at = now();
  update public.invitations i set uses = i.uses + 1 where i.id = v_inv.id;
  return query select v_inv.org_id, (select o.name from public.organizations o where o.id = v_inv.org_id), v_status, v_inv.role;
end;
$$;

revoke execute on function private.create_organization(text), private.create_invitation(uuid, text, text, text, integer, integer), private.accept_invitation(text) from public, anon;
grant execute on function private.create_organization(text), private.create_invitation(uuid, text, text, text, integer, integer), private.accept_invitation(text) to authenticated;

-- Thin public wrappers (invoker) so the app can call them through the Data API; the checks are inside.
create or replace function public.create_organization(p_name text)
returns table (org_id uuid, org_name text)
language sql security invoker set search_path = '' as $$ select * from private.create_organization(p_name); $$;
create or replace function public.create_invitation(p_org uuid, p_kind text, p_role text, p_email text default null, p_days integer default 7, p_max_uses integer default null)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language sql security invoker set search_path = '' as $$ select * from private.create_invitation(p_org, p_kind, p_role, p_email, p_days, p_max_uses); $$;
create or replace function public.accept_invitation(p_token text)
returns table (org_id uuid, org_name text, status text, role text)
language sql security invoker set search_path = '' as $$ select * from private.accept_invitation(p_token); $$;
revoke execute on function public.create_organization(text), public.create_invitation(uuid, text, text, text, integer, integer), public.accept_invitation(text) from public, anon;
grant execute on function public.create_organization(text), public.create_invitation(uuid, text, text, text, integer, integer), public.accept_invitation(text) to authenticated;
