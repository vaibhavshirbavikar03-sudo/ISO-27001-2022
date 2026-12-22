-- =============================================================================
-- GRC Academy — Phase 6: employee learning portal (lesson progress)
--
--   lesson_progress          per learner and lesson: time spent, completion
--   module_acknowledgements  "I have read and understood" for policy modules
--
-- Completion rules (enforced here, not in the browser):
--   * a lesson opens only after the previous lessons of its module are complete;
--   * reading time is measured by the server from heartbeats (a gap longer than
--     45 s — a hidden tab, a closed laptop — earns nothing), and a lesson can be
--     completed only once its minimum time is reached;
--   * policy modules also need an explicit acknowledgement;
--   * an assignment becomes completed when every lesson of every module is
--     complete and every policy is acknowledged. (Phase 7 adds passing the
--     assessment to this rule.)
-- Progress belongs to the learner and module, so a module that appears in two
-- assignments is only taken once.
-- =============================================================================

create table public.lesson_progress (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  member_id        uuid not null,
  user_id          uuid not null references public.users (id) on delete cascade,
  module_id        uuid not null references public.training_modules (id) on delete cascade,
  lesson_id        uuid not null references public.training_lessons (id) on delete cascade,
  seconds_spent    integer not null default 0 check (seconds_spent between 0 and 86400),
  started_at       timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  completed_at     timestamptz,
  constraint lesson_progress_member_lesson_key unique (member_id, lesson_id),
  constraint lesson_progress_member_fkey foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade
);
create index lesson_progress_user_idx on public.lesson_progress (user_id, module_id);
create index lesson_progress_org_idx on public.lesson_progress (organization_id);

create table public.module_acknowledgements (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  member_id        uuid not null,
  user_id          uuid not null references public.users (id) on delete cascade,
  module_id        uuid not null references public.training_modules (id) on delete cascade,
  statement        text not null check (char_length(statement) between 10 and 500),
  acknowledged_at  timestamptz not null default now(),
  constraint module_acknowledgements_member_module_key unique (member_id, module_id),
  constraint module_acknowledgements_member_fkey foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade
);
create index module_acknowledgements_user_idx on public.module_acknowledgements (user_id);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
-- The caller's membership through which they may take a module: an active,
-- released assignment in an active organization that includes the module,
-- while the module is published. NULL when the caller may not take it.
create function private.learner_member_for_module(p_module uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ua.member_id
  from public.user_assignments ua
  join public.training_assignments a on a.id = ua.assignment_id
  join public.assignment_modules am on am.assignment_id = a.id and am.module_id = p_module
  join public.training_modules tm on tm.id = p_module and tm.status = 'published'
  join public.organization_members m on m.id = ua.member_id and m.status = 'active'
  join public.organizations o on o.id = ua.organization_id and o.status = 'active'
  where ua.user_id = (select auth.uid())
    and a.status = 'active'
    and a.assigned_on <= current_date
  limit 1;
$$;

-- Lessons of a module in learning order.
create function private.module_lessons(p_module uuid)
returns table (lesson_id uuid, seq bigint, min_seconds integer)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, row_number() over (order by l.sort_order, l.id), l.min_seconds
  from public.training_lessons l
  where l.module_id = p_module;
$$;

-- Advance stored statuses of a member's active assignments from their progress.
create function private.refresh_learner_assignments(p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Any progress on any module of the assignment → in progress.
  update public.user_assignments ua
     set status = 'in_progress', started_at = coalesce(ua.started_at, now())
   where ua.member_id = p_member
     and ua.status = 'not_started'
     and exists (
       select 1 from public.assignment_modules am
       join public.lesson_progress lp on lp.module_id = am.module_id and lp.member_id = p_member
       where am.assignment_id = ua.assignment_id
     );

  -- Every lesson complete and every policy acknowledged → completed.
  update public.user_assignments ua
     set status = 'completed', completed_at = now(), started_at = coalesce(ua.started_at, now())
    from public.training_assignments a
   where a.id = ua.assignment_id
     and a.status = 'active'
     and ua.member_id = p_member
     and ua.status in ('not_started', 'in_progress')
     and exists (select 1 from public.assignment_modules am where am.assignment_id = ua.assignment_id)
     and not exists (
       select 1
       from public.assignment_modules am
       join public.training_modules tm on tm.id = am.module_id
       where am.assignment_id = ua.assignment_id
         and (
           not exists (select 1 from public.training_lessons l where l.module_id = am.module_id)
           or exists (
             select 1 from public.training_lessons l
             where l.module_id = am.module_id
               and not exists (
                 select 1 from public.lesson_progress lp
                 where lp.member_id = p_member and lp.lesson_id = l.id and lp.completed_at is not null)
           )
           or (tm.module_type = 'policy' and not exists (
                 select 1 from public.module_acknowledgements ma where ma.member_id = p_member and ma.module_id = am.module_id))
         )
     );
end;
$$;

revoke all on function private.learner_member_for_module(uuid), private.module_lessons(uuid),
  private.refresh_learner_assignments(uuid) from public;

-- -----------------------------------------------------------------------------
-- RPCs for the learner
-- -----------------------------------------------------------------------------
-- Open (or resume) a lesson. Returns the time spent, the minimum and completion.
create function public.start_lesson(p_lesson uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.training_lessons;
  v_member uuid;
  v_org uuid;
  v_position bigint;
  v_progress public.lesson_progress;
begin
  select * into v_lesson from public.training_lessons where id = p_lesson;
  v_member := case when v_lesson.id is null then null else private.learner_member_for_module(v_lesson.module_id) end;
  if v_member is null then
    raise exception 'This lesson is not part of your assigned training' using errcode = 'insufficient_privilege';
  end if;
  select organization_id into v_org from public.organization_members where id = v_member;

  select seq into v_position from private.module_lessons(v_lesson.module_id) where lesson_id = p_lesson;
  if exists (
    select 1 from private.module_lessons(v_lesson.module_id) ml
    where ml.seq < v_position
      and not exists (select 1 from public.lesson_progress lp
                      where lp.member_id = v_member and lp.lesson_id = ml.lesson_id and lp.completed_at is not null)
  ) then
    raise exception 'Complete the previous lessons first' using errcode = 'check_violation';
  end if;

  insert into public.lesson_progress (organization_id, member_id, user_id, module_id, lesson_id)
  values (v_org, v_member, (select auth.uid()), v_lesson.module_id, p_lesson)
  on conflict (member_id, lesson_id) do update set last_seen_at = now()
  returning * into v_progress;

  perform private.refresh_learner_assignments(v_member);
  return jsonb_build_object(
    'seconds_spent', v_progress.seconds_spent,
    'min_seconds', v_lesson.min_seconds,
    'completed', v_progress.completed_at is not null
  );
end;
$$;

-- Heartbeat while the lesson is visible. The server measures the time since the
-- previous heartbeat; gaps over 45 seconds count as zero.
create function public.record_lesson_time(p_lesson uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
  v_seconds integer;
begin
  select private.learner_member_for_module(l.module_id) into v_member from public.training_lessons l where l.id = p_lesson;
  if v_member is null then
    raise exception 'This lesson is not part of your assigned training' using errcode = 'insufficient_privilege';
  end if;
  update public.lesson_progress
     set seconds_spent = least(86400, seconds_spent + case
           when now() - last_seen_at <= interval '45 seconds'
           then greatest(0, floor(extract(epoch from now() - last_seen_at)))::integer
           else 0 end),
         last_seen_at = now()
   where member_id = v_member and lesson_id = p_lesson
  returning seconds_spent into v_seconds;
  if v_seconds is null then
    raise exception 'Open the lesson first' using errcode = 'check_violation';
  end if;
  return v_seconds;
end;
$$;

create function public.complete_lesson(p_lesson uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.training_lessons;
  v_member uuid;
  v_progress public.lesson_progress;
  v_next uuid;
begin
  select * into v_lesson from public.training_lessons where id = p_lesson;
  v_member := case when v_lesson.id is null then null else private.learner_member_for_module(v_lesson.module_id) end;
  if v_member is null then
    raise exception 'This lesson is not part of your assigned training' using errcode = 'insufficient_privilege';
  end if;
  -- Count the time since the last heartbeat before checking the minimum.
  perform public.record_lesson_time(p_lesson);
  select * into v_progress from public.lesson_progress where member_id = v_member and lesson_id = p_lesson for update;
  if v_progress.completed_at is null then
    if v_progress.seconds_spent < v_lesson.min_seconds then
      raise exception 'Spend at least % more seconds on this lesson before completing it',
        v_lesson.min_seconds - v_progress.seconds_spent using errcode = 'check_violation';
    end if;
    update public.lesson_progress set completed_at = now() where id = v_progress.id;
  end if;

  perform private.refresh_learner_assignments(v_member);

  select ml.lesson_id into v_next
  from private.module_lessons(v_lesson.module_id) ml
  where ml.seq > (select seq from private.module_lessons(v_lesson.module_id) where lesson_id = p_lesson)
  order by ml.seq
  limit 1;
  return jsonb_build_object('next_lesson_id', v_next);
end;
$$;

create function public.acknowledge_policy(p_module uuid, p_statement text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid := private.learner_member_for_module(p_module);
begin
  if v_member is null then
    raise exception 'This module is not part of your assigned training' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.training_modules where id = p_module and module_type = 'policy') then
    raise exception 'Only policies need an acknowledgement' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.training_lessons l
    where l.module_id = p_module
      and not exists (select 1 from public.lesson_progress lp where lp.member_id = v_member and lp.lesson_id = l.id and lp.completed_at is not null)
  ) then
    raise exception 'Read every section of the policy before acknowledging it' using errcode = 'check_violation';
  end if;
  insert into public.module_acknowledgements (organization_id, member_id, user_id, module_id, statement)
  select m.organization_id, m.id, (select auth.uid()), p_module, p_statement
  from public.organization_members m where m.id = v_member
  on conflict (member_id, module_id) do nothing;
  perform private.refresh_learner_assignments(v_member);
end;
$$;

revoke all on function public.start_lesson(uuid), public.record_lesson_time(uuid), public.complete_lesson(uuid),
  public.acknowledge_policy(uuid, text) from public, anon;
grant execute on function public.start_lesson(uuid), public.record_lesson_time(uuid), public.complete_lesson(uuid),
  public.acknowledge_policy(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Privileges and RLS: read-only to users; writes only through the functions.
-- -----------------------------------------------------------------------------
revoke all on public.lesson_progress, public.module_acknowledgements from anon, authenticated;
grant select on public.lesson_progress, public.module_acknowledgements to authenticated;

alter table public.lesson_progress enable row level security;
alter table public.module_acknowledgements enable row level security;

create policy lesson_progress_select on public.lesson_progress for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    or member_id in (select private.coordinated_member_ids())
  );
create policy module_acknowledgements_select on public.module_acknowledgements for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    or member_id in (select private.coordinated_member_ids())
  );
