-- Learning progress: lesson order, server-measured time, completion, policy acknowledgement, status advancement, isolation.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set org_b   '''b0000000-0000-4000-a000-000000000000'''
\set admin_a '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}'
\set coord_a '{"sub":"0000000a-0000-4000-a000-000000000002","role":"authenticated"}'
\set emp_a   '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}'
\set emp2_a  '{"sub":"0000000a-0000-4000-a000-000000000004","role":"authenticated"}'
\set admin_b '{"sub":"0000000b-0000-4000-a000-000000000001","role":"authenticated"}'
\set emp_b   '{"sub":"0000000b-0000-4000-a000-000000000003","role":"authenticated"}'
\set sample  '''d5000000-0000-4000-a000-000000000001'''
\set mod1    '''d1000000-0000-4000-a000-000000000001'''
\set mod2    '''d1000000-0000-4000-a000-000000000002'''
\set mod_b   '''d2000000-0000-4000-a000-000000000001'''
\set les1    '''d3000000-0000-4000-a000-000000000001'''
\set les1b   '''d3000000-0000-4000-a000-0000000000b1'''
\set les2    '''d3000000-0000-4000-a000-000000000002'''
\set les_dr  '''d3000000-0000-4000-a000-000000000003'''
\set les_b   '''d3000000-0000-4000-a000-000000000004'''
\set emp_a_member '''a0000000-0000-4000-a000-0000000000a3'''

-- Fixtures (bypassing the "published content is frozen" trigger): a second lesson in module 1,
-- and the Contoso module as a policy.
set local session_replication_role = replica;
insert into public.training_lessons (id, module_id, organization_id, title, body, min_seconds, sort_order)
values (:les1b, :mod1, null, 'Second lesson', '[{"type":"paragraph","text":"Second."}]', 0, 20);
update public.training_modules set module_type = 'policy' where id = :mod_b;
-- Phase 6 rules without an assessment (06_assessments covers the assessment requirement).
update public.assessment_questions set status = 'retired';
set local session_replication_role = origin;

create function pg_temp.status(p_member uuid, p_assignment uuid) returns text language sql as $$
  select status::text from public.user_assignments where member_id = p_member and assignment_id = p_assignment;
$$;
create function pg_temp.rewind(p_lesson uuid, p_seconds integer) returns void language sql security definer as $$
  update public.lesson_progress set last_seen_at = now() - make_interval(secs => p_seconds) where lesson_id = p_lesson;
$$;
grant execute on function pg_temp.status(uuid, uuid), pg_temp.rewind(uuid, integer) to authenticated;

-- ============================================================ Employee A learns
set local role authenticated;
select set_config('request.jwt.claims', :'emp_a', true);

select throws_ok(format($$ select public.start_lesson(%L) $$, :les1b), '23514', 'Complete the previous lessons first', 'lessons open in order');
select throws_ok(format($$ select public.start_lesson(%L) $$, :les_dr), '42501', null, 'lessons of unassigned (draft) modules cannot be opened');
select throws_ok(format($$ select public.start_lesson(%L) $$, :les_b), '42501', null, 'another organization''s lessons cannot be opened');
select throws_ok(format($$ select public.record_lesson_time(%L) $$, :les1), '23514', 'Open the lesson first', 'time needs an opened lesson');

select is(public.start_lesson(:les1), '{"completed": false, "min_seconds": 30, "seconds_spent": 0}'::jsonb, 'opening a lesson starts progress');
select is(pg_temp.status(:emp_a_member, :sample), 'in_progress', 'the assignment is now in progress');
select is((select started_at is not null from public.user_assignments where member_id = :emp_a_member and assignment_id = :sample), true, 'start time recorded');
select throws_ok(format($$ select public.complete_lesson(%L) $$, :les1), '23514', 'Spend at least 30 more seconds on this lesson before completing it',
  'a lesson cannot be completed before its minimum time');

select pg_temp.rewind(:les1, 20);
select is(public.record_lesson_time(:les1), 20, 'heartbeats add the elapsed time');
select pg_temp.rewind(:les1, 300);
select is(public.record_lesson_time(:les1), 20, 'a long gap (hidden tab) earns nothing');
select is(public.record_lesson_time(:les1), 20, 'repeated heartbeats cannot inflate time');
select pg_temp.rewind(:les1, 15);
select is(public.record_lesson_time(:les1), 35, 'time accumulates across heartbeats');

select throws_ok(format($$ update public.lesson_progress set seconds_spent = 9999 where lesson_id = %L $$, :les1), '42501', null, 'progress cannot be edited directly');
select throws_ok(format($$ insert into public.lesson_progress (organization_id, member_id, user_id, module_id, lesson_id, completed_at)
  values ('a0000000-0000-4000-a000-000000000000', %L, '0000000a-0000-4000-a000-000000000003', %L, %L, now()) $$, :emp_a_member, :mod2, :les2),
  '42501', null, 'completion cannot be forged');

select is(public.complete_lesson(:les1), jsonb_build_object('next_lesson_id', :les1b::uuid), 'completing returns the next lesson');
select lives_ok(format($$ select public.start_lesson(%L) $$, :les1b), 'the next lesson unlocks');
select lives_ok(format($$ select public.complete_lesson(%L) $$, :les1b), 'a lesson with no minimum completes at once');
select is(pg_temp.status(:emp_a_member, :sample), 'in_progress', 'one of two modules done: still in progress');

select lives_ok(format($$ select public.start_lesson(%L) $$, :les2), 'second module');
select pg_temp.rewind(:les2, 31);
select is(public.complete_lesson(:les2), '{"next_lesson_id": null}'::jsonb, 'last lesson of the module');
select is(pg_temp.status(:emp_a_member, :sample), 'completed', 'all lessons complete: the assignment is completed');
select is((select completed_at is not null from public.user_assignments where member_id = :emp_a_member and assignment_id = :sample), true, 'completion time recorded');
select is((select count(*)::int from public.lesson_progress), 3, 'employee sees their own progress');
select is(public.start_lesson(:les1) ->> 'completed', 'true', 'completed lessons can be revisited');

-- ============================================================ Who can see progress
select set_config('request.jwt.claims', :'emp2_a', true);
select is((select count(*)::int from public.lesson_progress), 0, 'colleagues cannot see each other''s progress');
select set_config('request.jwt.claims', :'coord_a', true);
select is((select count(*)::int from public.lesson_progress where member_id = :emp_a_member), 3, 'the coordinator sees their department''s progress');
select set_config('request.jwt.claims', :'admin_a', true);
select is((select count(*)::int from public.lesson_progress), 3, 'the org admin sees the organization''s progress');
select set_config('request.jwt.claims', :'admin_b', true);
select is((select count(*)::int from public.lesson_progress), 0, 'another organization sees nothing');

-- ============================================================ Policy acknowledgement (Contoso)
select lives_ok(format($$ select public.create_training_assignment(%L, 'Policy sign-off', '', null, array[%L]::uuid[], 'organization', '{}', '{}',
  current_date, current_date + 7, 70, 3, false) $$, :org_b, :mod_b), 'Contoso assigns its policy');
select id as pol_assignment from public.training_assignments where title = 'Policy sign-off' \gset

select set_config('request.jwt.claims', :'emp_b', true);
select throws_ok(format($$ select public.acknowledge_policy(%L, 'I have read and understood this policy.') $$, :mod_b),
  '23514', 'Read every section of the policy before acknowledging it', 'policies must be read before acknowledging');
select lives_ok(format($$ select public.start_lesson(%L) $$, :les_b), 'Contoso employee opens the policy');
select pg_temp.rewind(:les_b, 31);
select lives_ok(format($$ select public.complete_lesson(%L) $$, :les_b), 'reads it');
select is(pg_temp.status('b0000000-0000-4000-a000-0000000000a3', :'pol_assignment'), 'in_progress', 'a read but unacknowledged policy is not complete');
select throws_ok(format($$ select public.acknowledge_policy(%L, 'I have read and understood this policy.') $$, :mod1), '42501', null,
  'cannot acknowledge another organization''s module');
select lives_ok(format($$ select public.acknowledge_policy(%L, 'I have read and understood this policy.') $$, :mod_b), 'acknowledges');
select is(pg_temp.status('b0000000-0000-4000-a000-0000000000a3', :'pol_assignment'), 'completed', 'acknowledged policy completes the assignment');
select throws_ok(format($$ insert into public.module_acknowledgements (organization_id, member_id, user_id, module_id, statement)
  values (%L, 'b0000000-0000-4000-a000-0000000000a3', '0000000b-0000-4000-a000-000000000003', %L, 'Forged acknowledgement') $$, :org_b, :mod_b),
  '42501', null, 'acknowledgements cannot be forged');

-- ============================================================ Cancelled and future assignments
select set_config('request.jwt.claims', :'admin_a', true);
select lives_ok(format($$ select public.cancel_training_assignment(%L) $$, :sample), 'Northwind cancels the sample assignment');
select set_config('request.jwt.claims', :'emp2_a', true);
select throws_ok(format($$ select public.start_lesson(%L) $$, :les1), '42501', null, 'cancelled training cannot be taken');
select set_config('request.jwt.claims', :'admin_a', true);
select lives_ok(format($$ select public.create_training_assignment('a0000000-0000-4000-a000-000000000000', 'Next month', '', null, array[%L]::uuid[],
  'organization', '{}', '{}', current_date + 30, current_date + 60, 70, 3, true) $$, :mod2), 'schedule future training');
select set_config('request.jwt.claims', :'emp2_a', true);
select throws_ok(format($$ select public.start_lesson(%L) $$, :les2), '42501', null, 'training cannot be taken before its start date');

select * from finish();
rollback;
