-- =============================================================================
-- GRC Academy — Phase 2: core multi-tenancy
-- organizations, users, departments, organization_members, audit_logs,
-- rate limiting, RLS helper functions and policies.
--
-- Isolation model
--   * Every tenant-owned row carries organization_id.
--   * RLS is enabled on every table; anon has no access to any table.
--   * Access helpers live in the non-exposed `private` schema, are SECURITY
--     DEFINER with an empty search_path, and only ever consult auth.uid().
--   * Membership grants data access only while BOTH the membership and the
--     organization are active.
--   * Privileged writes (registration, invitations, audit, rate limits) go
--     through functions granted to service_role only.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
create type public.organization_status as enum ('pending', 'active', 'suspended');
create type public.member_role as enum ('org_admin', 'coordinator', 'employee');
create type public.member_status as enum ('invited', 'active', 'inactive');

-- -----------------------------------------------------------------------------
-- Shared trigger: updated_at
-- -----------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- users — application profile for each auth.users row
-- -----------------------------------------------------------------------------
create table public.users (
  id              uuid primary key references auth.users (id) on delete cascade,
  email           text not null,
  full_name       text not null default ''
                  check (char_length(full_name) <= 100 and full_name !~ '[<>[:cntrl:]]'),
  is_super_admin  boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index users_email_key on public.users (lower(email));
create trigger users_set_updated_at before update on public.users
  for each row execute function private.set_updated_at();

comment on table public.users is 'Application profile mirrored from auth.users by trigger.';
comment on column public.users.is_super_admin is 'Platform administrator flag. Only settable with service_role / SQL.';

-- -----------------------------------------------------------------------------
-- organizations
-- -----------------------------------------------------------------------------
create table public.organizations (
  id            uuid primary key default gen_random_uuid(),
  name          text not null
                check (char_length(name) between 2 and 120 and name !~ '[<>[:cntrl:]]'),
  slug          text not null unique
                check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  industry      text check (char_length(industry) <= 100),
  size_band     text check (size_band in ('1-50', '51-200', '201-1000', '1001-5000', '5000+')),
  status        public.organization_status not null default 'pending',
  activated_at  timestamptz,
  activated_by  uuid references public.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index organizations_status_idx on public.organizations (status, created_at desc);
create trigger organizations_set_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- departments
-- -----------------------------------------------------------------------------
create table public.departments (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null references public.organizations (id) on delete cascade,
  name                   text not null
                         check (char_length(name) between 2 and 100 and name !~ '[<>[:cntrl:]]'),
  description            text check (char_length(description) <= 500),
  coordinator_member_id  uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  -- Target for composite FKs that guarantee same-organization references.
  constraint departments_org_id_key unique (organization_id, id)
);
create unique index departments_org_name_key on public.departments (organization_id, lower(name));
create trigger departments_set_updated_at before update on public.departments
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- organization_members — a user's membership and role in an organization
-- -----------------------------------------------------------------------------
create table public.organization_members (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null,
  department_id    uuid,
  role             public.member_role not null default 'employee',
  status           public.member_status not null default 'invited',
  employee_code    text check (char_length(employee_code) between 1 and 50),
  job_title        text check (char_length(job_title) <= 100 and job_title !~ '[<>[:cntrl:]]'),
  invited_by       uuid,
  invited_at       timestamptz,
  joined_at        timestamptz,
  deactivated_at   timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint organization_members_user_id_fkey
    foreign key (user_id) references public.users (id) on delete cascade,
  constraint organization_members_invited_by_fkey
    foreign key (invited_by) references public.users (id) on delete set null,
  constraint organization_members_org_user_key unique (organization_id, user_id),
  constraint organization_members_org_id_key unique (organization_id, id),
  -- Department must belong to the same organization.
  constraint organization_members_department_fkey
    foreign key (organization_id, department_id)
    references public.departments (organization_id, id)
    on delete set null (department_id)
);
create index organization_members_user_idx on public.organization_members (user_id);
create index organization_members_org_dept_idx on public.organization_members (organization_id, department_id);
create index organization_members_org_status_idx on public.organization_members (organization_id, status);
create unique index organization_members_org_code_key
  on public.organization_members (organization_id, lower(employee_code))
  where employee_code is not null;
create trigger organization_members_set_updated_at before update on public.organization_members
  for each row execute function private.set_updated_at();

-- Coordinator must be a member of the same organization.
alter table public.departments
  add constraint departments_coordinator_fkey
  foreign key (organization_id, coordinator_member_id)
  references public.organization_members (organization_id, id)
  on delete set null (coordinator_member_id);
create index departments_coordinator_idx on public.departments (coordinator_member_id);

-- -----------------------------------------------------------------------------
-- audit_logs — append-only
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id               bigint generated always as identity primary key,
  -- No FK on purpose: audit history must survive deletion of the referenced rows.
  organization_id  uuid,
  actor_user_id    uuid,
  actor_email      text,
  action           text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  entity_type      text not null check (char_length(entity_type) <= 50),
  entity_id        uuid,
  metadata         jsonb not null default '{}'::jsonb,
  ip_address       inet,
  user_agent       text check (char_length(user_agent) <= 500),
  created_at       timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_user_id);

create function private.audit_logs_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = 'insufficient_privilege';
end;
$$;
create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function private.audit_logs_immutable();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function private.audit_logs_immutable();

-- -----------------------------------------------------------------------------
-- Rate limiting (fixed window), private table
-- -----------------------------------------------------------------------------
create table private.rate_limits (
  key           text primary key,
  window_start  timestamptz not null,
  hits          integer not null
);

-- =============================================================================
-- Access helper functions (used by RLS policies)
-- =============================================================================
create function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.is_super_admin from public.users u where u.id = (select auth.uid())),
    false
  );
$$;

-- Organizations where the caller has an ACTIVE membership in an ACTIVE organization.
create function private.active_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.organization_id
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and o.status = 'active';
$$;

-- Organizations the caller belongs to in any non-inactive state
-- (used only to let users see their own organization's status).
create function private.member_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.organization_id
  from public.organization_members m
  where m.user_id = (select auth.uid())
    and m.status <> 'inactive';
$$;

create function private.has_org_role(p_org uuid, p_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and o.status = 'active'
      and m.role = any (p_roles)
  );
$$;

-- Departments the caller coordinates (active coordinator, active organization).
create function private.coordinated_department_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.id
  from public.departments d
  join public.organization_members m on m.id = d.coordinator_member_id
  join public.organizations o on o.id = d.organization_id
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and m.role = 'coordinator'
    and o.status = 'active';
$$;

-- Can the caller see this user's profile (beyond their own)?
create function private.can_view_user(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.user_id = p_user
      and (
        private.has_org_role(m.organization_id, array['org_admin']::public.member_role[])
        or m.department_id in (select private.coordinated_department_ids())
      )
  );
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.is_super_admin(),
  private.active_org_ids(),
  private.member_org_ids(),
  private.has_org_role(uuid, public.member_role[]),
  private.coordinated_department_ids(),
  private.can_view_user(uuid)
to authenticated, service_role;

-- =============================================================================
-- Integrity triggers
-- =============================================================================

-- Mirror auth.users into public.users.
create function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    left(regexp_replace(coalesce(new.raw_user_meta_data ->> 'full_name', ''), '[<>[:cntrl:]]', '', 'g'), 100)
  );
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_auth_user();

create function private.handle_auth_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.users set email = lower(new.email) where id = new.id;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_auth_user_email_change();

-- A department coordinator must be an active member with the coordinator role.
create function private.validate_department_coordinator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.coordinator_member_id is not null and not exists (
    select 1 from public.organization_members m
    where m.id = new.coordinator_member_id
      and m.organization_id = new.organization_id
      and m.role = 'coordinator'
      and m.status = 'active'
  ) then
    raise exception 'Department coordinator must be an active member with the coordinator role'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger departments_validate_coordinator
  before insert or update of coordinator_member_id on public.departments
  for each row execute function private.validate_department_coordinator();

-- Every organization keeps at least one active org_admin.
create function private.protect_last_org_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'org_admin' and old.status = 'active'
     and (new.role <> 'org_admin' or new.status <> 'active')
     and not exists (
       select 1 from public.organization_members m
       where m.organization_id = old.organization_id
         and m.id <> old.id
         and m.role = 'org_admin'
         and m.status = 'active'
     ) then
    raise exception 'An organization must keep at least one active administrator'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger organization_members_protect_last_admin
  before update of role, status on public.organization_members
  for each row execute function private.protect_last_org_admin();

-- Membership identity columns are immutable.
create function private.members_immutable_keys()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id or new.user_id <> old.user_id then
    raise exception 'organization_id and user_id cannot be changed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger organization_members_immutable_keys
  before update on public.organization_members
  for each row execute function private.members_immutable_keys();

-- Stamp lifecycle timestamps on status changes.
create function private.members_status_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'inactive' then
      new.deactivated_at := now();
    elsif new.status = 'active' then
      new.deactivated_at := null;
      new.joined_at := coalesce(new.joined_at, now());
    end if;
  end if;
  return new;
end;
$$;
create trigger organization_members_status_timestamps
  before update of status on public.organization_members
  for each row execute function private.members_status_timestamps();

-- Losing the coordinator role (or being deactivated) releases department assignments.
create function private.release_coordinator_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.role = 'coordinator' and new.role <> 'coordinator')
     or (old.status = 'active' and new.status <> 'active') then
    update public.departments set coordinator_member_id = null
    where coordinator_member_id = new.id;
  end if;
  return new;
end;
$$;
create trigger organization_members_release_coordinator
  after update of role, status on public.organization_members
  for each row execute function private.release_coordinator_assignments();

-- =============================================================================
-- RPC functions
-- =============================================================================

-- Registration: create a pending organization with its first administrator.
-- service_role only (called by the server after Supabase sign-up).
create function public.register_organization(
  p_user_id uuid,
  p_name text,
  p_industry text,
  p_size_band text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_slug text;
  v_org  uuid;
begin
  if exists (select 1 from public.organization_members where user_id = p_user_id) then
    raise exception 'User already belongs to an organization' using errcode = 'unique_violation';
  end if;

  v_base := trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g'));
  if v_base = '' then v_base := 'org'; end if;
  v_base := left(v_base, 60);
  v_slug := v_base;
  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 6);
  end loop;

  insert into public.organizations (name, slug, industry, size_band)
  values (trim(p_name), v_slug, p_industry, p_size_band)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role, status, joined_at)
  values (v_org, p_user_id, 'org_admin', 'active', now());

  return v_org;
end;
$$;

-- Super Admin: change an organization's status.
create function public.set_organization_status(p_org uuid, p_status public.organization_status)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.organizations;
begin
  if not private.is_super_admin() then
    raise exception 'Only platform administrators can change organization status'
      using errcode = 'insufficient_privilege';
  end if;

  update public.organizations
  set status = p_status,
      activated_at = case when p_status = 'active' then coalesce(activated_at, now()) else activated_at end,
      activated_by = case when p_status = 'active' then coalesce(activated_by, (select auth.uid())) else activated_by end
  where id = p_org
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Organization not found' using errcode = 'no_data_found';
  end if;
  return v_row;
end;
$$;

-- Invited users accept their invitations after setting a password.
create function public.accept_my_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.organization_members
  set status = 'active', joined_at = coalesce(joined_at, now())
  where user_id = (select auth.uid()) and status = 'invited';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Append an audit record. service_role only: the server supplies the actor
-- it has authenticated, plus request metadata.
create function public.record_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_organization_id uuid default null,
  p_actor_user_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_ip inet default null,
  p_user_agent text default null
)
returns bigint
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs
    (action, entity_type, entity_id, organization_id, actor_user_id, actor_email, metadata, ip_address, user_agent)
  values (
    p_action, p_entity_type, p_entity_id, p_organization_id, p_actor_user_id,
    (select u.email from public.users u where u.id = p_actor_user_id),
    coalesce(p_metadata, '{}'::jsonb), p_ip, left(p_user_agent, 500)
  )
  returning id;
$$;

-- Fixed-window rate limiter. Returns true when the request is allowed.
create function public.rate_limit_hit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits integer;
begin
  insert into private.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case
                 when r.window_start < now() - make_interval(secs => p_window_seconds) then 1
                 else r.hits + 1
               end,
        window_start = case
                 when r.window_start < now() - make_interval(secs => p_window_seconds) then now()
                 else r.window_start
               end
  returning hits into v_hits;

  -- Opportunistic cleanup of stale keys.
  if random() < 0.01 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_hits <= p_max;
end;
$$;

revoke all on function public.register_organization(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.record_audit(text, text, uuid, uuid, uuid, jsonb, inet, text) from public, anon, authenticated;
revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.set_organization_status(uuid, public.organization_status) from public, anon;
revoke all on function public.accept_my_invitations() from public, anon;

grant execute on function public.register_organization(uuid, text, text, text) to service_role;
grant execute on function public.record_audit(text, text, uuid, uuid, uuid, jsonb, inet, text) to service_role;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
grant execute on function public.set_organization_status(uuid, public.organization_status) to authenticated, service_role;
grant execute on function public.accept_my_invitations() to authenticated;

-- =============================================================================
-- Table privileges (least privilege; RLS further restricts rows)
-- =============================================================================
revoke all on public.users, public.organizations, public.departments,
              public.organization_members, public.audit_logs
  from anon, authenticated;

grant select on public.users to authenticated;
grant update (full_name) on public.users to authenticated;

grant select on public.organizations to authenticated;
grant update (name, industry, size_band) on public.organizations to authenticated;

grant select, insert, delete on public.departments to authenticated;
grant update (name, description, coordinator_member_id) on public.departments to authenticated;

grant select on public.organization_members to authenticated;
grant update (department_id, role, status, employee_code, job_title) on public.organization_members to authenticated;

grant select on public.audit_logs to authenticated;

-- =============================================================================
-- Row-Level Security
-- =============================================================================
alter table public.users enable row level security;
alter table public.organizations enable row level security;
alter table public.departments enable row level security;
alter table public.organization_members enable row level security;
alter table public.audit_logs enable row level security;

-- users ----------------------------------------------------------------------
create policy users_select on public.users for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_super_admin())
    or private.can_view_user(id)
  );

create policy users_update on public.users for update to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.organization_members m
      where m.user_id = users.id
        and private.has_org_role(m.organization_id, array['org_admin']::public.member_role[])
    )
  )
  with check (true);

-- organizations --------------------------------------------------------------
create policy organizations_select on public.organizations for select to authenticated
  using (
    (select private.is_super_admin())
    or id in (select private.member_org_ids())
  );

create policy organizations_update on public.organizations for update to authenticated
  using (private.has_org_role(id, array['org_admin']::public.member_role[]))
  with check (private.has_org_role(id, array['org_admin']::public.member_role[]));

-- departments ----------------------------------------------------------------
create policy departments_select on public.departments for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id in (select private.active_org_ids())
  );

create policy departments_insert on public.departments for insert to authenticated
  with check (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));

create policy departments_update on public.departments for update to authenticated
  using (private.has_org_role(organization_id, array['org_admin']::public.member_role[]))
  with check (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));

create policy departments_delete on public.departments for delete to authenticated
  using (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));

-- organization_members -------------------------------------------------------
create policy members_select on public.organization_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_super_admin())
    or private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    or department_id in (select private.coordinated_department_ids())
  );

create policy members_update on public.organization_members for update to authenticated
  using (private.has_org_role(organization_id, array['org_admin']::public.member_role[]))
  with check (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));

-- audit_logs -----------------------------------------------------------------
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select private.is_super_admin())
    or (
      organization_id is not null
      and private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    )
  );
