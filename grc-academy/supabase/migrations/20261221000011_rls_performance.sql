-- Phase 9: RLS performance.
--
-- Several SELECT policies called a per-row helper:
-- private.has_org_role(organization_id, ...) or private.can_view_user(id).
-- That helper ran once for every candidate row.
-- In a 3,000-employee organization, a full training report (about 18k rows)
-- took about 3.2 s, and 2.6 s of that was spent in can_view_user.
--
-- These policies now test membership in a set that is computed once per
-- statement, as "x in (select private.fn())". The planner hashes that set,
-- following Supabase's guidance on RLS performance.
--
-- The access rules are identical to the previous ones:
--   admin_org_ids()    = organizations where the caller is an active org admin
--                        of an active organization (same as has_org_role(org, {org_admin})).
--   visible_user_ids() = users who are members of such an organization, or of a
--                        department the caller coordinates (same as can_view_user).
-- supabase/tests/08_security.test.sql checks tenant isolation against these policies.

create function private.admin_org_ids()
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
    and m.role = 'org_admin'
    and o.status = 'active';
$$;

create function private.visible_user_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id
  from public.organization_members m
  where m.organization_id in (select private.admin_org_ids())
  union
  select m.user_id
  from public.organization_members m
  where m.department_id in (select private.coordinated_department_ids());
$$;

revoke all on function private.admin_org_ids(), private.visible_user_ids() from public;
grant execute on function private.admin_org_ids(), private.visible_user_ids()
  to authenticated, service_role;

alter policy users_select on public.users using (
  id = (select auth.uid())
  or (select private.is_super_admin())
  or id in (select private.visible_user_ids())
);

alter policy members_select on public.organization_members using (
  user_id = (select auth.uid())
  or (select private.is_super_admin())
  or organization_id in (select private.admin_org_ids())
  or department_id in (select private.coordinated_department_ids())
);

alter policy user_assignments_select on public.user_assignments using (
  organization_id in (select private.admin_org_ids())
  or member_id in (select private.coordinated_member_ids())
  or (user_id = (select auth.uid())
      and assignment_id in (select private.learner_assignment_ids()))
);

alter policy training_assignments_select on public.training_assignments using (
  organization_id in (select private.admin_org_ids())
  or id in (select private.learner_assignment_ids())
  or id in (select private.coordinator_assignment_ids())
);

alter policy assessment_attempts_select on public.assessment_attempts using (
  user_id = (select auth.uid())
  or organization_id in (select private.admin_org_ids())
  or member_id in (select private.coordinated_member_ids())
);

alter policy certificates_select on public.certificates using (
  user_id = (select auth.uid())
  or organization_id in (select private.admin_org_ids())
  or member_id in (select private.coordinated_member_ids())
);

alter policy lesson_progress_select on public.lesson_progress using (
  user_id = (select auth.uid())
  or organization_id in (select private.admin_org_ids())
  or member_id in (select private.coordinated_member_ids())
);

alter policy module_acknowledgements_select on public.module_acknowledgements using (
  user_id = (select auth.uid())
  or organization_id in (select private.admin_org_ids())
  or member_id in (select private.coordinated_member_ids())
);

alter policy audit_logs_select on public.audit_logs using (
  (select private.is_super_admin())
  or (organization_id is not null and organization_id in (select private.admin_org_ids()))
);

-- effective_training_status() is a one-line SQL CASE over its arguments and
-- current_date. A SET clause prevents Postgres from inlining SQL functions,
-- so every report row paid for a function call (about 100k calls for an 18k-row
-- department summary). It is not SECURITY DEFINER and names only built-ins and
-- its own parameter types, so search_path cannot change its meaning; reset it
-- so the planner can inline the expression.
alter function public.effective_training_status(public.training_status, date) reset search_path;

-- Organization-wide assessment figures for the Org Admin dashboard, so it no
-- longer reads every report row. It is security_invoker, so RLS on the
-- underlying tables applies exactly as it does to report_training_rows.
create view public.assessment_score_summary
with (security_invoker = true) as
select
  r.organization_id,
  count(*) filter (where r.attempts > 0 and r.best_score is not null)::integer as assessed,
  round(avg(r.best_score) filter (where r.attempts > 0 and r.best_score is not null), 2) as average_score
from public.report_training_rows r
group by r.organization_id;

revoke all on public.assessment_score_summary from anon, authenticated;
grant select on public.assessment_score_summary to authenticated;
