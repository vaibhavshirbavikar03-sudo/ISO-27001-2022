-- =============================================================================
-- GRC Academy — Phase 5: training assignments, status tracking, notifications
--
--   training_assignments   what is assigned (modules), when, and the pass rules
--   assignment_modules     ordered modules of an assignment
--   assignment_targets     who it was aimed at (departments / individuals)
--   user_assignments       one row per assigned member: the tracked status
--   notifications          in-app notifications (an email channel can be added
--                          later by delivering rows with emailed_at IS NULL)
--
-- "Overdue" is not stored: it is derived from the due date (see the
-- assignment_progress view), so it can never be stale. Stored statuses are
-- not_started / in_progress / completed / failed; Phases 6–7 advance them.
-- Every write goes through SECURITY DEFINER functions that re-check the
-- caller's role; tables only grant SELECT (plus a few editable settings).
-- =============================================================================

create type public.assignment_target as enum ('organization', 'departments', 'individuals');
create type public.assignment_state as enum ('active', 'cancelled');
create type public.training_status as enum ('not_started', 'in_progress', 'completed', 'failed');
create type public.notification_type as enum (
  'assignment_new', 'assignment_due_soon', 'assignment_overdue', 'assignment_reminder', 'assignment_cancelled'
);

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.training_assignments (
  id                   uuid primary key default gen_random_uuid(),
  organization_id      uuid not null references public.organizations (id) on delete cascade,
  title                text not null check (char_length(title) between 3 and 150 and title !~ '[<>[:cntrl:]]'),
  description          text not null default '' check (char_length(description) <= 1000 and description !~ '[<>]'),
  framework_id         uuid references public.frameworks (id) on delete restrict,
  target_type          public.assignment_target not null,
  assigned_on          date not null default current_date,
  due_on               date not null,
  pass_percentage      integer not null default 70 check (pass_percentage between 1 and 100),
  max_attempts         integer not null default 3 check (max_attempts between 1 and 10),
  certificate_enabled  boolean not null default true,
  status               public.assignment_state not null default 'active',
  cancelled_at         timestamptz,
  cancelled_by         uuid references public.users (id) on delete set null,
  created_by           uuid references public.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint training_assignments_due_after_assigned check (due_on >= assigned_on),
  constraint training_assignments_org_id_key unique (organization_id, id)
);
create index training_assignments_org_idx on public.training_assignments (organization_id, status, due_on);
create trigger training_assignments_set_updated_at before update on public.training_assignments
  for each row execute function private.set_updated_at();

-- Deadline changes: never into the past; moving it later re-arms the due-soon / overdue notices.
create function private.training_assignment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.due_on is distinct from old.due_on then
    if new.due_on < current_date then
      raise exception 'The deadline cannot be moved into the past' using errcode = 'check_violation';
    end if;
    if new.due_on > old.due_on then
      update public.user_assignments
         set notified_due_soon_at = null, notified_overdue_at = null
       where assignment_id = new.id and status in ('not_started', 'in_progress');
    end if;
  end if;
  return new;
end;
$$;
create trigger training_assignments_rules before update on public.training_assignments
  for each row execute function private.training_assignment_rules();

create table public.assignment_modules (
  assignment_id    uuid not null,
  organization_id  uuid not null,
  module_id        uuid not null references public.training_modules (id) on delete restrict,
  sort_order       integer not null,
  primary key (assignment_id, module_id),
  constraint assignment_modules_assignment_fkey foreign key (organization_id, assignment_id)
    references public.training_assignments (organization_id, id) on delete cascade
);
create index assignment_modules_module_idx on public.assignment_modules (module_id);

create table public.assignment_targets (
  id               bigint generated always as identity primary key,
  assignment_id    uuid not null,
  organization_id  uuid not null,
  department_id    uuid,
  member_id        uuid,
  created_at       timestamptz not null default now(),
  constraint assignment_targets_one_kind check (num_nonnulls(department_id, member_id) = 1),
  constraint assignment_targets_assignment_fkey foreign key (organization_id, assignment_id)
    references public.training_assignments (organization_id, id) on delete cascade,
  constraint assignment_targets_department_fkey foreign key (organization_id, department_id)
    references public.departments (organization_id, id) on delete cascade,
  constraint assignment_targets_member_fkey foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade
);
create unique index assignment_targets_unique on public.assignment_targets (assignment_id, coalesce(department_id, member_id));

create table public.user_assignments (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null,
  assignment_id          uuid not null,
  member_id              uuid not null,
  user_id                uuid not null references public.users (id) on delete cascade,
  status                 public.training_status not null default 'not_started',
  started_at             timestamptz,
  completed_at           timestamptz,
  notified_assigned_at   timestamptz,
  notified_due_soon_at   timestamptz,
  notified_overdue_at    timestamptz,
  last_reminded_at       timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint user_assignments_assignment_member_key unique (assignment_id, member_id),
  constraint user_assignments_assignment_fkey foreign key (organization_id, assignment_id)
    references public.training_assignments (organization_id, id) on delete cascade,
  constraint user_assignments_member_fkey foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade
);
create index user_assignments_user_idx on public.user_assignments (user_id);
create index user_assignments_member_idx on public.user_assignments (member_id);
create index user_assignments_org_status_idx on public.user_assignments (organization_id, status);
create trigger user_assignments_set_updated_at before update on public.user_assignments
  for each row execute function private.set_updated_at();

create table public.notifications (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid references public.organizations (id) on delete cascade,
  user_id          uuid not null references public.users (id) on delete cascade,
  type             public.notification_type not null,
  title            text not null check (char_length(title) between 1 and 200),
  body             text not null default '' check (char_length(body) <= 1000),
  link             text check (link ~ '^/[A-Za-z0-9/_?=&.-]*$'),
  read_at          timestamptz,
  emailed_at       timestamptz, -- reserved for a future email channel
  created_at       timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- -----------------------------------------------------------------------------
-- Derived status
-- -----------------------------------------------------------------------------
create function public.effective_training_status(p_status public.training_status, p_due_on date)
returns text
language sql
stable
set search_path = ''
as $$
  select case when p_status in ('not_started', 'in_progress') and p_due_on < current_date then 'overdue' else p_status::text end;
$$;

create view public.assignment_progress with (security_invoker = true) as
select
  ua.id,
  ua.organization_id,
  ua.assignment_id,
  ua.member_id,
  ua.user_id,
  ua.status,
  public.effective_training_status(ua.status, a.due_on) as effective_status,
  ua.started_at,
  ua.completed_at,
  ua.last_reminded_at,
  ua.created_at,
  a.title,
  a.assigned_on,
  a.due_on,
  a.status as assignment_status,
  a.framework_id
from public.user_assignments ua
join public.training_assignments a on a.id = ua.assignment_id;

-- Status rows for reporting: active assignments, members who are not deactivated.
-- security_invoker: each caller only aggregates the rows RLS lets them see
-- (Org Admin: organization; coordinator: their departments; employee: own).
create view public.training_status_rows with (security_invoker = true) as
select
  ua.organization_id,
  ua.assignment_id,
  a.framework_id,
  m.department_id,
  ua.member_id,
  public.effective_training_status(ua.status, a.due_on) as effective_status
from public.user_assignments ua
join public.training_assignments a on a.id = ua.assignment_id and a.status = 'active'
join public.organization_members m on m.id = ua.member_id and m.status <> 'inactive';

create view public.assignment_summary with (security_invoker = true) as
select
  a.id as assignment_id,
  a.organization_id,
  count(r.member_id)::integer as total,
  count(*) filter (where r.effective_status = 'not_started')::integer as not_started,
  count(*) filter (where r.effective_status = 'in_progress')::integer as in_progress,
  count(*) filter (where r.effective_status = 'completed')::integer as completed,
  count(*) filter (where r.effective_status = 'overdue')::integer as overdue,
  count(*) filter (where r.effective_status = 'failed')::integer as failed
from public.training_assignments a
left join public.training_status_rows r on r.assignment_id = a.id
group by a.id, a.organization_id;

create view public.department_training_summary with (security_invoker = true) as
select
  r.organization_id,
  r.department_id,
  count(*)::integer as total,
  count(*) filter (where r.effective_status = 'not_started')::integer as not_started,
  count(*) filter (where r.effective_status = 'in_progress')::integer as in_progress,
  count(*) filter (where r.effective_status = 'completed')::integer as completed,
  count(*) filter (where r.effective_status = 'overdue')::integer as overdue,
  count(*) filter (where r.effective_status = 'failed')::integer as failed
from public.training_status_rows r
group by r.organization_id, r.department_id;

create view public.framework_training_summary with (security_invoker = true) as
select
  r.organization_id,
  r.framework_id,
  count(*)::integer as total,
  count(*) filter (where r.effective_status = 'not_started')::integer as not_started,
  count(*) filter (where r.effective_status = 'in_progress')::integer as in_progress,
  count(*) filter (where r.effective_status = 'completed')::integer as completed,
  count(*) filter (where r.effective_status = 'overdue')::integer as overdue,
  count(*) filter (where r.effective_status = 'failed')::integer as failed
from public.training_status_rows r
group by r.organization_id, r.framework_id;

-- -----------------------------------------------------------------------------
-- Visibility helpers (SECURITY DEFINER: avoid recursive RLS between tables)
-- -----------------------------------------------------------------------------
-- Members of the departments the caller coordinates.
create function private.coordinated_member_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.organization_members m
  where m.department_id in (select private.coordinated_department_ids());
$$;

-- Assignments the caller is a learner on: active membership, active org, released (assigned_on reached).
create function private.learner_assignment_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ua.assignment_id
  from public.user_assignments ua
  join public.training_assignments a on a.id = ua.assignment_id
  join public.organization_members m on m.id = ua.member_id
  join public.organizations o on o.id = ua.organization_id
  where ua.user_id = (select auth.uid())
    and m.status = 'active' and o.status = 'active'
    and a.assigned_on <= current_date;
$$;

create function private.coordinator_assignment_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct ua.assignment_id from public.user_assignments ua
  where ua.member_id in (select private.coordinated_member_ids());
$$;

revoke all on function private.coordinated_member_ids(), private.learner_assignment_ids(), private.coordinator_assignment_ids() from public;
grant execute on function private.coordinated_member_ids(), private.learner_assignment_ids(), private.coordinator_assignment_ids() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Internal operations
-- -----------------------------------------------------------------------------
create function private.notify(p_org uuid, p_user uuid, p_type public.notification_type, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (organization_id, user_id, type, title, body, link)
  values (p_org, p_user, p_type, left(p_title, 200), left(p_body, 1000), p_link);
$$;

-- Materialise one user_assignments row per targeted, non-inactive member. Idempotent.
create function private.sync_assignment_members(p_assignment uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.training_assignments;
  v_added integer;
begin
  select * into v_a from public.training_assignments where id = p_assignment;
  if v_a.id is null or v_a.status <> 'active' then
    return 0;
  end if;
  insert into public.user_assignments (organization_id, assignment_id, member_id, user_id)
  select v_a.organization_id, v_a.id, m.id, m.user_id
  from public.organization_members m
  where m.organization_id = v_a.organization_id
    and m.status <> 'inactive'
    and (
      v_a.target_type = 'organization'
      or m.department_id in (select t.department_id from public.assignment_targets t where t.assignment_id = v_a.id and t.department_id is not null)
      or m.id in (select t.member_id from public.assignment_targets t where t.assignment_id = v_a.id and t.member_id is not null)
    )
  on conflict (assignment_id, member_id) do nothing;
  get diagnostics v_added = row_count;
  return v_added;
end;
$$;

-- New / due-soon / overdue notifications. Each fires once per person.
-- Runs hourly (pg_cron) and immediately after an assignment is created.
create function private.dispatch_assignment_notifications(p_assignment uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_n integer;
begin
  with due as (
    update public.user_assignments ua set notified_assigned_at = now()
    from public.training_assignments a, public.organization_members m
    where a.id = ua.assignment_id and m.id = ua.member_id
      and (p_assignment is null or a.id = p_assignment)
      and a.status = 'active' and a.assigned_on <= current_date and m.status <> 'inactive'
      and ua.notified_assigned_at is null and ua.status not in ('completed', 'failed')
    returning ua.organization_id, ua.user_id, a.title, a.due_on
  )
  insert into public.notifications (organization_id, user_id, type, title, body, link)
  select organization_id, user_id, 'assignment_new', 'New training assigned: ' || left(title, 160),
         'Complete it by ' || to_char(due_on, 'DD Mon YYYY') || '.', '/learn'
  from due;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  with due as (
    update public.user_assignments ua set notified_due_soon_at = now()
    from public.training_assignments a, public.organization_members m
    where a.id = ua.assignment_id and m.id = ua.member_id
      and (p_assignment is null or a.id = p_assignment)
      and a.status = 'active' and a.assigned_on <= current_date and m.status <> 'inactive'
      and a.due_on between current_date and current_date + 3
      and ua.notified_due_soon_at is null and ua.status in ('not_started', 'in_progress')
    returning ua.organization_id, ua.user_id, a.title, a.due_on
  )
  insert into public.notifications (organization_id, user_id, type, title, body, link)
  select organization_id, user_id, 'assignment_due_soon', 'Training due soon: ' || left(title, 160),
         'Due on ' || to_char(due_on, 'DD Mon YYYY') || '.', '/learn'
  from due;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  with due as (
    update public.user_assignments ua set notified_overdue_at = now()
    from public.training_assignments a, public.organization_members m
    where a.id = ua.assignment_id and m.id = ua.member_id
      and (p_assignment is null or a.id = p_assignment)
      and a.status = 'active' and m.status <> 'inactive'
      and a.due_on < current_date
      and ua.notified_overdue_at is null and ua.status in ('not_started', 'in_progress')
    returning ua.organization_id, ua.user_id, a.title, a.due_on
  )
  insert into public.notifications (organization_id, user_id, type, title, body, link)
  select organization_id, user_id, 'assignment_overdue', 'Training overdue: ' || left(title, 160),
         'It was due on ' || to_char(due_on, 'DD Mon YYYY') || '. Please complete it as soon as possible.', '/learn'
  from due;
  get diagnostics v_n = row_count; v_total := v_total + v_n;
  return v_total;
end;
$$;
revoke all on function private.notify(uuid, uuid, public.notification_type, text, text, text),
  private.sync_assignment_members(uuid), private.dispatch_assignment_notifications(uuid) from public;

-- -----------------------------------------------------------------------------
-- RPCs (each re-checks the caller's role)
-- -----------------------------------------------------------------------------
create function public.create_training_assignment(
  p_org uuid,
  p_title text,
  p_description text,
  p_framework uuid,
  p_module_ids uuid[],
  p_target public.assignment_target,
  p_department_ids uuid[],
  p_member_ids uuid[],
  p_assigned_on date,
  p_due_on date,
  p_pass_percentage integer,
  p_max_attempts integer,
  p_certificate_enabled boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_modules uuid[] := (select array_agg(distinct x) from unnest(coalesce(p_module_ids, '{}')) as x);
  v_bad integer;
begin
  if not private.has_org_role(p_org, array['org_admin']::public.member_role[]) then
    raise exception 'Not allowed' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(cardinality(v_modules), 0) = 0 or cardinality(v_modules) > 50 then
    raise exception 'Select between 1 and 50 modules' using errcode = 'check_violation';
  end if;
  if p_assigned_on is null or p_assigned_on < current_date - 1 then
    raise exception 'The assignment date cannot be in the past' using errcode = 'check_violation';
  end if;
  if p_due_on is null or p_due_on < greatest(p_assigned_on, current_date) then
    raise exception 'The deadline must be on or after the assignment date and not in the past' using errcode = 'check_violation';
  end if;
  if p_framework is not null and not exists (
    select 1 from public.organization_frameworks where organization_id = p_org and framework_id = p_framework
  ) then
    raise exception 'Select one of your organization''s frameworks' using errcode = 'check_violation';
  end if;

  -- Every module must be published and usable by this organization:
  --   its own modules, or platform modules of the framework version it selected.
  select count(*) into v_bad
  from unnest(v_modules) as mid
  left join public.training_modules tm on tm.id = mid
  left join public.framework_versions v on v.id = tm.framework_version_id
  where tm.id is null
     or tm.status <> 'published'
     or (tm.organization_id is not null and tm.organization_id <> p_org)
     or (tm.organization_id is null and not exists (
           select 1 from public.organization_frameworks ofw
           where ofw.organization_id = p_org and ofw.framework_version_id = tm.framework_version_id))
     or (tm.organization_id is null and p_framework is not null and v.framework_id <> p_framework);
  if v_bad > 0 then
    raise exception 'Some selected modules are not available to your organization' using errcode = 'check_violation';
  end if;

  if p_target = 'departments' then
    if coalesce(cardinality(p_department_ids), 0) = 0
       or exists (select 1 from unnest(p_department_ids) d where not exists (
            select 1 from public.departments where id = d and organization_id = p_org)) then
      raise exception 'Select at least one of your departments' using errcode = 'check_violation';
    end if;
  elsif p_target = 'individuals' then
    if coalesce(cardinality(p_member_ids), 0) = 0
       or exists (select 1 from unnest(p_member_ids) x where not exists (
            select 1 from public.organization_members where id = x and organization_id = p_org and status <> 'inactive')) then
      raise exception 'Select at least one active employee' using errcode = 'check_violation';
    end if;
  end if;

  insert into public.training_assignments (organization_id, title, description, framework_id, target_type, assigned_on, due_on,
                                           pass_percentage, max_attempts, certificate_enabled, created_by)
  values (p_org, p_title, coalesce(p_description, ''), p_framework, p_target, p_assigned_on, p_due_on,
          p_pass_percentage, p_max_attempts, p_certificate_enabled, (select auth.uid()))
  returning id into v_id;

  insert into public.assignment_modules (assignment_id, organization_id, module_id, sort_order)
  select v_id, p_org, mid, ord::integer * 10
  from unnest(p_module_ids) with ordinality as t(mid, ord)
  where mid = any (v_modules)
  on conflict do nothing;

  if p_target = 'departments' then
    insert into public.assignment_targets (assignment_id, organization_id, department_id)
    select distinct v_id, p_org, d from unnest(p_department_ids) d;
  elsif p_target = 'individuals' then
    insert into public.assignment_targets (assignment_id, organization_id, member_id)
    select distinct v_id, p_org, x from unnest(p_member_ids) x;
  end if;

  perform private.sync_assignment_members(v_id);
  perform private.dispatch_assignment_notifications(v_id);
  return v_id;
end;
$$;

-- Add departments or people to an active assignment (and pick up members who joined targeted departments since).
create function public.add_assignment_targets(p_assignment uuid, p_department_ids uuid[], p_member_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.training_assignments;
  v_added integer;
begin
  select * into v_a from public.training_assignments where id = p_assignment;
  if v_a.id is null or not private.has_org_role(v_a.organization_id, array['org_admin']::public.member_role[]) then
    raise exception 'Assignment not found' using errcode = 'insufficient_privilege';
  end if;
  if v_a.status <> 'active' then
    raise exception 'Cancelled assignments cannot be changed' using errcode = 'check_violation';
  end if;
  if exists (select 1 from unnest(coalesce(p_department_ids, '{}')) d where not exists (
       select 1 from public.departments where id = d and organization_id = v_a.organization_id))
     or exists (select 1 from unnest(coalesce(p_member_ids, '{}')) x where not exists (
       select 1 from public.organization_members where id = x and organization_id = v_a.organization_id and status <> 'inactive')) then
    raise exception 'Select departments and active employees of your organization' using errcode = 'check_violation';
  end if;

  insert into public.assignment_targets (assignment_id, organization_id, department_id)
  select distinct v_a.id, v_a.organization_id, d from unnest(coalesce(p_department_ids, '{}')) d
  on conflict do nothing;
  insert into public.assignment_targets (assignment_id, organization_id, member_id)
  select distinct v_a.id, v_a.organization_id, x from unnest(coalesce(p_member_ids, '{}')) x
  on conflict do nothing;

  v_added := private.sync_assignment_members(v_a.id);
  perform private.dispatch_assignment_notifications(v_a.id);
  return v_added;
end;
$$;

create function public.cancel_training_assignment(p_assignment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.training_assignments;
begin
  select * into v_a from public.training_assignments where id = p_assignment for update;
  if v_a.id is null or not private.has_org_role(v_a.organization_id, array['org_admin']::public.member_role[]) then
    raise exception 'Assignment not found' using errcode = 'insufficient_privilege';
  end if;
  if v_a.status <> 'active' then
    raise exception 'This assignment is already cancelled' using errcode = 'check_violation';
  end if;
  update public.training_assignments set status = 'cancelled', cancelled_at = now(), cancelled_by = (select auth.uid())
   where id = p_assignment;
  insert into public.notifications (organization_id, user_id, type, title, body, link)
  select ua.organization_id, ua.user_id, 'assignment_cancelled', 'Training cancelled: ' || left(v_a.title, 160),
         'You no longer need to complete this training.', '/learn'
  from public.user_assignments ua
  where ua.assignment_id = p_assignment and ua.notified_assigned_at is not null and ua.status in ('not_started', 'in_progress');
end;
$$;

-- Remove one person who has not started yet (started work is kept as history).
create function public.remove_assignee(p_user_assignment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ua public.user_assignments;
begin
  select * into v_ua from public.user_assignments where id = p_user_assignment;
  if v_ua.id is null or not private.has_org_role(v_ua.organization_id, array['org_admin']::public.member_role[]) then
    raise exception 'Assignee not found' using errcode = 'insufficient_privilege';
  end if;
  if v_ua.status <> 'not_started' then
    raise exception 'Only people who have not started can be removed' using errcode = 'check_violation';
  end if;
  delete from public.user_assignments where id = p_user_assignment;
  delete from public.assignment_targets where assignment_id = v_ua.assignment_id and member_id = v_ua.member_id;
end;
$$;

-- Manual reminders: Org Admins for anyone, coordinators for their departments.
-- At most one reminder per person per assignment every 24 hours.
create function public.send_assignment_reminders(p_assignment uuid, p_member_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.training_assignments;
  v_is_admin boolean;
  v_count integer;
begin
  select * into v_a from public.training_assignments where id = p_assignment;
  if v_a.id is null then
    raise exception 'Assignment not found' using errcode = 'insufficient_privilege';
  end if;
  v_is_admin := private.has_org_role(v_a.organization_id, array['org_admin']::public.member_role[]);
  if not v_is_admin and not exists (
    select 1 from public.user_assignments ua where ua.assignment_id = v_a.id and ua.member_id in (select private.coordinated_member_ids())
  ) then
    raise exception 'Assignment not found' using errcode = 'insufficient_privilege';
  end if;
  if v_a.status <> 'active' or v_a.assigned_on > current_date then
    raise exception 'Reminders can only be sent for active, released assignments' using errcode = 'check_violation';
  end if;

  with targets as (
    update public.user_assignments ua set last_reminded_at = now()
    from public.organization_members m
    where m.id = ua.member_id
      and ua.assignment_id = v_a.id
      and m.status <> 'inactive'
      and ua.status in ('not_started', 'in_progress')
      and (ua.last_reminded_at is null or ua.last_reminded_at < now() - interval '24 hours')
      and (p_member_ids is null or ua.member_id = any (p_member_ids))
      and (v_is_admin or ua.member_id in (select private.coordinated_member_ids()))
    returning ua.organization_id, ua.user_id
  )
  insert into public.notifications (organization_id, user_id, type, title, body, link)
  select organization_id, user_id, 'assignment_reminder', 'Reminder: ' || left(v_a.title, 160),
         case when v_a.due_on < current_date then 'This training is overdue (due ' || to_char(v_a.due_on, 'DD Mon YYYY') || ').'
              else 'Please complete it by ' || to_char(v_a.due_on, 'DD Mon YYYY') || '.' end,
         '/learn'
  from targets;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with u as (
    update public.notifications set read_at = now()
    where user_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids))
    returning 1
  )
  select count(*)::integer from u;
$$;

revoke all on function public.create_training_assignment(uuid, text, text, uuid, uuid[], public.assignment_target, uuid[], uuid[], date, date, integer, integer, boolean),
  public.add_assignment_targets(uuid, uuid[], uuid[]), public.cancel_training_assignment(uuid), public.remove_assignee(uuid),
  public.send_assignment_reminders(uuid, uuid[]), public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.create_training_assignment(uuid, text, text, uuid, uuid[], public.assignment_target, uuid[], uuid[], date, date, integer, integer, boolean),
  public.add_assignment_targets(uuid, uuid[], uuid[]), public.cancel_training_assignment(uuid), public.remove_assignee(uuid),
  public.send_assignment_reminders(uuid, uuid[]), public.mark_notifications_read(uuid[]) to authenticated;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on public.training_assignments, public.assignment_modules, public.assignment_targets,
              public.user_assignments, public.notifications, public.assignment_progress, public.training_status_rows,
              public.assignment_summary, public.department_training_summary, public.framework_training_summary from anon, authenticated;
grant select on public.training_assignments, public.assignment_modules, public.assignment_targets,
                public.user_assignments, public.assignment_progress, public.training_status_rows,
                public.assignment_summary, public.department_training_summary, public.framework_training_summary to authenticated;
grant update (title, description, due_on, pass_percentage, max_attempts, certificate_enabled) on public.training_assignments to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant execute on function public.effective_training_status(public.training_status, date) to authenticated;

-- -----------------------------------------------------------------------------
-- Row-Level Security
-- -----------------------------------------------------------------------------
alter table public.training_assignments enable row level security;
alter table public.assignment_modules enable row level security;
alter table public.assignment_targets enable row level security;
alter table public.user_assignments enable row level security;
alter table public.notifications enable row level security;

create policy training_assignments_select on public.training_assignments for select to authenticated
  using (
    private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    or id in (select private.learner_assignment_ids())
    or id in (select private.coordinator_assignment_ids())
  );
create policy training_assignments_update on public.training_assignments for update to authenticated
  using (status = 'active' and private.has_org_role(organization_id, array['org_admin']::public.member_role[]))
  with check (status = 'active' and private.has_org_role(organization_id, array['org_admin']::public.member_role[]));

create policy assignment_modules_select on public.assignment_modules for select to authenticated
  using (exists (select 1 from public.training_assignments a where a.id = assignment_id));
create policy assignment_targets_select on public.assignment_targets for select to authenticated
  using (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));

create policy user_assignments_select on public.user_assignments for select to authenticated
  using (
    private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    or member_id in (select private.coordinated_member_ids())
    or (user_id = (select auth.uid()) and assignment_id in (select private.learner_assignment_ids()))
  );

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Schedule: hourly due-soon / overdue / newly released notifications.
-- -----------------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('grc-assignment-notifications', '7 * * * *', 'select private.dispatch_assignment_notifications()');
