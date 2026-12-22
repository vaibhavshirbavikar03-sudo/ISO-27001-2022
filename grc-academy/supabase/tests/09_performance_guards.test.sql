-- Phase 9 migrations 011 and 012:
--   * the set-based RLS policies grant exactly what the per-row helpers granted
--   * assessment_score_summary is tenant-scoped
--   * assigned content cannot be unpublished or archived while learners are unfinished
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set admin_a '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}'
\set coord_a '{"sub":"0000000a-0000-4000-a000-000000000002","role":"authenticated"}'
\set emp_a   '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}'
\set admin_b '{"sub":"0000000b-0000-4000-a000-000000000001","role":"authenticated"}'
\set org_a   '''a0000000-0000-4000-a000-000000000000'''
\set asg     '''d5000000-0000-4000-a000-000000000001'''
\set mod1    '''d1000000-0000-4000-a000-000000000001'''

-- ============================================================ RLS equivalence
-- users_select now uses visible_user_ids(); it must match the previous rule
-- (own row, or private.can_view_user) for every role.
create function pg_temp.user_visibility_diff() returns integer language sql as $$
  select count(*)::integer from (
    (select id from public.users
     except
     select u.id from public.users u where u.id = (select auth.uid()) or private.can_view_user(u.id))
    union all
    (select u.id from public.users u where u.id = (select auth.uid()) or private.can_view_user(u.id)
     except
     select id from public.users)
  ) d;
$$;
grant execute on function pg_temp.user_visibility_diff() to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);
select is(pg_temp.user_visibility_diff(), 0, 'org admin: user visibility unchanged by the set-based policy');
select ok((select count(*) from public.users) > 1, 'sanity: org admin sees their employees');
select is((select count(*)::int from public.user_assignments where organization_id <> :org_a), 0, 'org admin: no other organization''s learner rows');

select set_config('request.jwt.claims', :'coord_a', true);
select is(pg_temp.user_visibility_diff(), 0, 'coordinator: user visibility unchanged by the set-based policy');
select is(
  (select count(*)::int from public.organization_members m
   where (m.department_id is null or m.department_id not in (select private.coordinated_department_ids()))
     and m.user_id <> (select auth.uid())),
  0, 'coordinator: sees only members of the departments they coordinate (and themself)');

select set_config('request.jwt.claims', :'emp_a', true);
select is(pg_temp.user_visibility_diff(), 0, 'employee: user visibility unchanged by the set-based policy');
select is((select count(*)::int from public.users), 1, 'employee: sees only their own profile');
select is((select count(*)::int from public.user_assignments where user_id <> (select auth.uid())), 0, 'employee: sees only their own learner rows');

select set_config('request.jwt.claims', :'admin_b', true);
select is((select count(*)::int from public.users where id in (select user_id from public.organization_members where organization_id = :org_a)), 0,
  'another organization''s admin sees none of Northwind''s users');
select is((select count(*)::int from public.assessment_score_summary where organization_id = :org_a), 0,
  'assessment_score_summary: no row for another organization');
select set_config('request.jwt.claims', :'admin_a', true);
select is((select count(*)::int from public.assessment_score_summary), 1, 'assessment_score_summary: one row for the admin''s own organization');

-- The admin of a suspended organization loses the set-based access too.
reset role;
update public.organizations set status = 'suspended' where id = :org_a;
set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);
select is((select count(*)::int from public.user_assignments where user_id <> (select auth.uid())), 0, 'admin of a suspended organization sees no learner rows');
select is((select count(*)::int from public.users), 1, 'admin of a suspended organization sees only their own profile');
reset role;
update public.organizations set status = 'active' where id = :org_a;

-- ============================================================ Content guard
select throws_ok(format($$ update public.training_modules set status = 'archived' where id = %L $$, :mod1), '23514', null,
  'a module in an active assignment with unfinished learners cannot be archived');
select throws_ok(format($$ update public.framework_versions set status = 'draft' where id = (select framework_version_id from public.training_modules where id = %L) $$, :mod1),
  '23514', null, 'its framework version cannot be unpublished');
select throws_ok(format($$ update public.frameworks set status = 'archived' where id = (select v.framework_id from public.framework_versions v join public.training_modules m on m.framework_version_id = v.id where m.id = %L) $$, :mod1),
  '23514', null, 'its framework cannot be archived');
select matches(
  (select private.open_assignment_count(array[:mod1::uuid])::text), '^1$', 'the guard counts the one open assignment');

-- Unassigned published modules are unaffected.
select lives_ok($$ update public.training_modules set status = 'archived'
  where id = (select m.id from public.training_modules m where m.status = 'published'
              and not exists (select 1 from public.assignment_modules am where am.module_id = m.id) limit 1) $$,
  'a published module that is not assigned can still be archived');

-- When every learner has finished, the module can be archived.
savepoint finished;
set local session_replication_role = replica;
update public.user_assignments set status = 'completed', completed_at = now() where assignment_id = :asg;
set local session_replication_role = origin;
select lives_ok(format($$ update public.training_modules set status = 'archived' where id = %L $$, :mod1),
  'once all learners finished, the module can be archived');
rollback to savepoint finished;

-- A cancelled assignment no longer holds the content.
set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);
select lives_ok(format($$ select public.cancel_training_assignment(%L) $$, :asg), 'the org admin cancels the assignment');
reset role;
select lives_ok(format($$ update public.training_modules set status = 'archived' where id = %L $$, :mod1),
  'after cancellation, the module can be archived');

-- ============================================================ Abandoned uploads
-- Only objects older than the grace period with no training_assets row are listed.
reset role;
insert into storage.objects (bucket_id, name, created_at, metadata) values
  ('training-content', 'platform/f3000000-0000-4000-8000-000000000001/f4000000-0000-4000-8000-000000000101/00000000-0000-4000-a000-0000000000a1.pdf', now() - interval '3 days', '{"size": 10}'),
  ('training-content', 'platform/f3000000-0000-4000-8000-000000000001/f4000000-0000-4000-8000-000000000101/00000000-0000-4000-a000-0000000000a2.pdf', now(), '{"size": 10}'),
  ('training-content', 'platform/f3000000-0000-4000-8000-000000000001/f4000000-0000-4000-8000-000000000101/00000000-0000-4000-a000-0000000000a3.pdf', now() - interval '3 days', '{"size": 10}');
set local session_replication_role = replica;
insert into public.training_assets (lesson_id, module_id, kind, file_name, storage_path, mime_type, size_bytes)
select l.id, l.module_id, 'pdf', 'ref.pdf', 'platform/f3000000-0000-4000-8000-000000000001/f4000000-0000-4000-8000-000000000101/00000000-0000-4000-a000-0000000000a3.pdf', 'application/pdf', 10
from public.training_lessons l where l.id = 'f4000000-0000-4000-8000-000000000101';
set local session_replication_role = origin;
select is(
  (select coalesce(string_agg(path, ','), '') from public.abandoned_uploads(24, 1000) where path like 'platform/f3000000-0000-4000-8000-000000000001/f4000000-0000-4000-8000-000000000101/00000000-0000-4000-a000-0000000000a%'),
  'platform/f3000000-0000-4000-8000-000000000001/f4000000-0000-4000-8000-000000000101/00000000-0000-4000-a000-0000000000a1.pdf', 'abandoned_uploads lists only old objects that no asset references');
select ok(not has_function_privilege('authenticated', 'public.abandoned_uploads(integer, integer)', 'execute'), 'signed-in users cannot list abandoned uploads');
select ok(not has_function_privilege('anon', 'public.abandoned_uploads(integer, integer)', 'execute'), 'anonymous users cannot list abandoned uploads');

select * from finish();
rollback;
