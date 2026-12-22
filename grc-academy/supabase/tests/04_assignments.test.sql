-- Training assignments: creation rules, status visibility, reminders, notifications and tenant isolation.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set org_a '''a0000000-0000-4000-a000-000000000000'''
\set org_b '''b0000000-0000-4000-a000-000000000000'''
\set admin_a '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}'
\set coord_a '{"sub":"0000000a-0000-4000-a000-000000000002","role":"authenticated"}'
\set emp_a   '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}'
\set emp2_a  '{"sub":"0000000a-0000-4000-a000-000000000004","role":"authenticated"}'
\set admin_b '{"sub":"0000000b-0000-4000-a000-000000000001","role":"authenticated"}'
\set emp_b   '{"sub":"0000000b-0000-4000-a000-000000000003","role":"authenticated"}'
\set super   '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}'
\set iso     '''f1000000-0000-4000-8000-000000000001'''
\set gdpr    '''f1000000-0000-4000-8000-000000000004'''
\set mod1    '''d1000000-0000-4000-a000-000000000001'''
\set mod2    '''d1000000-0000-4000-a000-000000000002'''
\set mod_b   '''d2000000-0000-4000-a000-000000000001'''
\set dept1   '''a0000000-0000-4000-a000-0000000000d1'''
\set dept2   '''a0000000-0000-4000-a000-0000000000d2'''
\set m_emp   '''a0000000-0000-4000-a000-0000000000a3'''
\set m_emp2  '''a0000000-0000-4000-a000-0000000000a4'''
\set m_emp_b '''b0000000-0000-4000-a000-0000000000a3'''

select id as draft_module from public.training_modules where status = 'draft' and organization_id is null limit 1 \gset
-- pg_cron exists only in the server's cron database; a restored copy elsewhere (backup test) skips this check.
create function pg_temp.cron_jobs(p_name text) returns int language plpgsql as $$
declare n int;
begin
  execute 'select count(*)::int from cron.job where jobname = $1' into n using p_name;
  return n;
end;
$$;
select case when to_regclass('cron.job') is null then skip('pg_cron is not installed in this database', 1)
            else is(pg_temp.cron_jobs('grc-assignment-notifications'), 1, 'hourly notification job is scheduled') end;

-- Remove the seeded sample assignment so counts below are deterministic.
delete from public.training_assignments;
delete from public.notifications;

-- ============================================================ Org A admin
set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);

-- Helper: call create_training_assignment with sensible defaults.
create function pg_temp.assign(p_title text, p_modules uuid[], p_target public.assignment_target, p_depts uuid[] default '{}',
  p_members uuid[] default '{}', p_framework uuid default null, p_assigned date default current_date, p_due date default current_date + 14,
  p_org uuid default 'a0000000-0000-4000-a000-000000000000')
returns uuid language sql as $$
  select public.create_training_assignment(p_org, p_title, '', p_framework, p_modules, p_target, p_depts, p_members, p_assigned, p_due, 70, 3, true);
$$;

select throws_ok(format($$ select pg_temp.assign('Draft', array[%L]::uuid[], 'organization') $$, :'draft_module'),
  '23514', 'Some selected modules are not available to your organization', 'draft modules cannot be assigned');
select throws_ok(format($$ select pg_temp.assign('Other org', array[%L]::uuid[], 'organization') $$, :mod_b),
  '23514', 'Some selected modules are not available to your organization', 'another organization''s modules cannot be assigned');
select throws_ok(format($$ select pg_temp.assign('Wrong framework', array[%L]::uuid[], 'organization', p_framework => %L) $$, :mod1, :gdpr),
  '23514', null, 'framework must be one the organization selected');
select throws_ok($$ select pg_temp.assign('Nothing', '{}', 'organization') $$, '23514', 'Select between 1 and 50 modules', 'at least one module');
select throws_ok(format($$ select pg_temp.assign('Past', array[%L]::uuid[], 'organization', p_due => current_date - 1, p_assigned => current_date - 1) $$, :mod1),
  '23514', null, 'deadline cannot be in the past');
select throws_ok(format($$ select pg_temp.assign('Backwards', array[%L]::uuid[], 'organization', p_assigned => current_date + 5, p_due => current_date + 2) $$, :mod1),
  '23514', null, 'deadline cannot precede the assignment date');
select throws_ok(format($$ select pg_temp.assign('Foreign dept', array[%L]::uuid[], 'departments', p_depts => array['b0000000-0000-4000-a000-0000000000d1']::uuid[]) $$, :mod1),
  '23514', 'Select at least one of your departments', 'cannot target another organization''s department');
select throws_ok(format($$ select pg_temp.assign('Foreign member', array[%L]::uuid[], 'individuals', p_members => array[%L]::uuid[]) $$, :mod1, :m_emp_b),
  '23514', 'Select at least one active employee', 'cannot target another organization''s employee');
select throws_ok(format($$ select pg_temp.assign('Into B', array[%L]::uuid[], 'organization', p_org => %L) $$, :mod_b, :org_b),
  '42501', null, 'cannot create assignments in another organization');

select lives_ok(format($$ select pg_temp.assign('Everyone', array[%L, %L]::uuid[], 'organization', p_framework => %L) $$, :mod1, :mod2, :iso),
  'assign framework modules to all employees');
select id as a_all from public.training_assignments where title = 'Everyone' \gset
select is((select count(*)::int from public.user_assignments where assignment_id = :'a_all'), 4, 'every active member of the organization is assigned');
select is((select array_agg(module_id order by sort_order) from public.assignment_modules where assignment_id = :'a_all'), array[:mod1, :mod2]::uuid[], 'module order is kept');

select lives_ok(format($$ select pg_temp.assign('Clinical only', array[%L]::uuid[], 'departments', p_depts => array[%L]::uuid[]) $$, :mod1, :dept1),
  'assign to a department');
select id as a_dept from public.training_assignments where title = 'Clinical only' \gset
select is((select array_agg(member_id order by member_id) from public.user_assignments where assignment_id = :'a_dept'),
  array['a0000000-0000-4000-a000-0000000000a2', :m_emp]::uuid[], 'only members of the department are assigned');

select lives_ok(format($$ select pg_temp.assign('Just one', array[%L]::uuid[], 'individuals', p_members => array[%L]::uuid[]) $$, :mod2, :m_emp2),
  'assign to an individual');
select id as a_one from public.training_assignments where title = 'Just one' \gset

select lives_ok(format($$ select pg_temp.assign('Later', array[%L]::uuid[], 'organization', p_assigned => current_date + 7, p_due => current_date + 30) $$, :mod1),
  'schedule an assignment for a future date');
select id as a_later from public.training_assignments where title = 'Later' \gset

-- Settings edits through column grants; the trigger blocks past deadlines.
select lives_ok(format($$ update public.training_assignments set pass_percentage = 80, max_attempts = 2, certificate_enabled = false where id = %L $$, :'a_all'),
  'org admin edits passing criteria');
select throws_ok(format($$ update public.training_assignments set due_on = current_date - 3 where id = %L $$, :'a_all'),
  '23514', 'The deadline cannot be moved into the past', 'deadline cannot move into the past');
select throws_ok(format($$ update public.training_assignments set organization_id = %L where id = %L $$, :org_b, :'a_all'),
  '42501', null, 'organization cannot be changed');
select throws_ok(format($$ update public.training_assignments set status = 'cancelled' where id = %L $$, :'a_all'),
  '42501', null, 'status changes only through cancel_training_assignment');
select throws_ok(format($$ update public.user_assignments set status = 'completed' where assignment_id = %L $$, :'a_all'),
  '42501', null, 'training status cannot be set directly');
select throws_ok($$ insert into public.notifications (user_id, type, title) values ('0000000a-0000-4000-a000-000000000003', 'assignment_new', 'Fake') $$,
  '42501', null, 'notifications cannot be forged');

-- Add people, remove a not-started person.
select is(public.add_assignment_targets(:'a_one', array[:dept2]::uuid[], '{}'), 0, 'already-assigned members are not duplicated');
select is(public.add_assignment_targets(:'a_one', '{}', array[:m_emp]::uuid[]), 1, 'adding a person assigns them');
select lives_ok(format($$ select public.remove_assignee((select id from public.user_assignments where assignment_id = %L and member_id = %L)) $$, :'a_one', :m_emp),
  'a not-started person can be removed');
select is((select count(*)::int from public.user_assignments where assignment_id = :'a_one'), 1, 'removed person is gone');

-- ============================================================ Notifications
reset role;
select is((select count(*)::int from public.notifications where type = 'assignment_new'), 4 + 2 + 2, 'released assignments notify each assignee once');
select is((select count(*)::int from public.notifications n join public.user_assignments ua on ua.user_id = n.user_id
           where ua.assignment_id = :'a_later' and n.title like '%Later%'), 0, 'future assignments do not notify yet');
select is(private.dispatch_assignment_notifications(), 0, 'dispatch is idempotent');

-- Simulate time passing: due soon and overdue.
update public.training_assignments set due_on = current_date + 2 where id = :'a_dept';
set local session_replication_role = replica; -- bypass the "no past deadline" trigger to simulate elapsed time
update public.training_assignments set assigned_on = current_date - 20, due_on = current_date - 1 where id = :'a_one';
set local session_replication_role = origin;
update public.user_assignments set status = 'in_progress', started_at = now() where assignment_id = :'a_all' and member_id = :m_emp;
update public.user_assignments set status = 'completed', completed_at = now() where assignment_id = :'a_all' and member_id = :m_emp2;
select is(private.dispatch_assignment_notifications(), 2 + 1, 'due-soon and overdue notifications are created');
select is(private.dispatch_assignment_notifications(), 0, 'and only once');
select is((select effective_status from public.assignment_progress where assignment_id = :'a_one'), 'overdue', 'past-deadline pending training is overdue');
select is((select effective_status from public.assignment_progress where assignment_id = :'a_all' and member_id = :m_emp2), 'completed', 'completed training is never overdue');
select is((select row(total, not_started, in_progress, completed, overdue)::text from public.assignment_summary where assignment_id = :'a_all'),
  '(4,2,1,1,0)', 'assignment summary counts statuses');
select is((select overdue from public.assignment_summary where assignment_id = :'a_one'), 1, 'overdue is counted');

-- ============================================================ Employee view
set local role authenticated;
select set_config('request.jwt.claims', :'emp_a', true);
select is((select count(*)::int from public.user_assignments), 2, 'employee sees only their own released assignments');
select is((select count(*)::int from public.training_assignments), 2, 'employee sees only assignments they are on');
select is((select count(*)::int from public.assignment_targets), 0, 'employee cannot see targeting');
select ok((select count(*) from public.notifications) > 0, 'employee sees own notifications');
select is((select count(*)::int from public.notifications where user_id <> '0000000a-0000-4000-a000-000000000003'), 0, 'and no one else''s');
select ok(public.mark_notifications_read() > 0, 'employee marks notifications read');
select is((select count(*)::int from public.notifications where read_at is null), 0, 'all read');
select throws_ok(format($$ select public.send_assignment_reminders(%L) $$, :'a_all'), '42501', null, 'employees cannot send reminders');
select throws_ok(format($$ select public.cancel_training_assignment(%L) $$, :'a_all'), '42501', null, 'employees cannot cancel');

-- ============================================================ Coordinator (department d1)
select set_config('request.jwt.claims', :'coord_a', true);
select is((select array_agg(distinct member_id order by member_id) from public.user_assignments),
  array['a0000000-0000-4000-a000-0000000000a2', :m_emp]::uuid[], 'coordinator sees only their department''s statuses');
select ok(:'a_one' not in (select id from public.training_assignments), 'coordinator does not see assignments outside their department');
select is(public.send_assignment_reminders(:'a_all', array[:m_emp2]::uuid[]), 0, 'coordinator cannot remind people outside their department');
select is(public.send_assignment_reminders(:'a_all'), 2, 'coordinator reminds their pending department members');
select is(public.send_assignment_reminders(:'a_all'), 0, 'reminders are throttled to one per day');
select throws_ok(format($$ select public.send_assignment_reminders(%L) $$, :'a_one'), '42501', null, 'coordinator cannot remind on other departments'' assignments');
select throws_ok(format($$ select public.add_assignment_targets(%L, '{}', array[%L]::uuid[]) $$, :'a_all', :m_emp), '42501', null, 'coordinators cannot change assignees');

select is((select total from public.assignment_summary where assignment_id = :'a_all'), 2, 'coordinator summaries count only their department');
select is((select sum(total)::int from public.department_training_summary), (select count(*)::int from public.training_status_rows), 'department summary matches visible rows');
select is((select count(distinct department_id)::int from public.department_training_summary), 1, 'coordinator summary covers only their department');

-- ============================================================ Organization B isolation
select set_config('request.jwt.claims', :'admin_b', true);
select is((select count(*)::int from public.training_assignments), 0, 'org B admin sees none of org A''s assignments');
select is((select count(*)::int from public.user_assignments), 0, 'org B admin sees none of org A''s statuses');
select is((select count(*)::int from public.assignment_progress), 0, 'or progress');
select is((select coalesce(sum(total), 0)::int from public.department_training_summary), 0, 'or summaries');
select throws_ok(format($$ select public.send_assignment_reminders(%L) $$, :'a_all'), '42501', null, 'org B admin cannot remind org A');
select throws_ok(format($$ select public.cancel_training_assignment(%L) $$, :'a_all'), '42501', null, 'org B admin cannot cancel org A assignments');
select throws_ok(format($$ select public.add_assignment_targets(%L, '{}', array[%L]::uuid[]) $$, :'a_all', :m_emp_b), '42501', null, 'org B admin cannot add to org A assignments');
select is((select count(*)::int from public.training_assignments where id = :'a_all' and pass_percentage = 80), 0, 'org B admin cannot read org A settings');
update public.training_assignments set title = 'Hijacked' where id = :'a_all';
select set_config('request.jwt.claims', :'emp_b', true);
select is((select count(*)::int from public.notifications), 0, 'org B employee has no org A notifications');
select is((select count(*)::int from public.user_assignments), 0, 'org B employee sees no org A training');
select throws_ok(format($$ select pg_temp.assign('B policy', array[%L]::uuid[], 'organization', p_org => %L) $$, :mod_b, :org_b),
  '42501', null, 'employees cannot create assignments');

select set_config('request.jwt.claims', :'admin_b', true);
select lives_ok(format($$ select pg_temp.assign('B policy', array[%L]::uuid[], 'organization', p_org => %L) $$, :mod_b, :org_b),
  'org B admin assigns its own published module');

select set_config('request.jwt.claims', :'super', true);
select throws_ok(format($$ select pg_temp.assign('Platform', array[%L]::uuid[], 'organization') $$, :mod1), '42501', null, 'super admin does not assign on behalf of organizations');

reset role;
select is((select title from public.training_assignments where id = :'a_all'), 'Everyone', 'org B update did not touch org A');

-- Cancelling notifies pending assignees and freezes the assignment.
set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);
select lives_ok(format($$ select public.cancel_training_assignment(%L) $$, :'a_dept'), 'org admin cancels an assignment');
select throws_ok(format($$ select public.add_assignment_targets(%L, array[%L]::uuid[], '{}') $$, :'a_dept', :dept2), '23514', null, 'cancelled assignments cannot gain assignees');
select is((select count(*)::int from public.training_assignments where id = :'a_dept' and status = 'cancelled'), 1, 'assignment is cancelled');
update public.training_assignments set title = 'Edited after cancel' where id = :'a_dept';
select is((select title from public.training_assignments where id = :'a_dept'), 'Clinical only', 'cancelled assignments are read-only');
reset role;
select is((select count(*)::int from public.notifications where type = 'assignment_cancelled'), 2, 'pending assignees are told about the cancellation');

select * from finish();
rollback;
