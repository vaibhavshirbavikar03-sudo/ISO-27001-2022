-- Assessments: question bank rights and review, hidden answer keys, randomised attempts, scoring, retakes, timing, isolation.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set org_a   '''a0000000-0000-4000-a000-000000000000'''
\set super   '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}'
\set admin_a '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}'
\set coord_a '{"sub":"0000000a-0000-4000-a000-000000000002","role":"authenticated"}'
\set emp_a   '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}'
\set emp2_a  '{"sub":"0000000a-0000-4000-a000-000000000004","role":"authenticated"}'
\set admin_b '{"sub":"0000000b-0000-4000-a000-000000000001","role":"authenticated"}'
\set sample  '''d5000000-0000-4000-a000-000000000001'''
\set mod1    '''d1000000-0000-4000-a000-000000000001'''
\set mod_b   '''d2000000-0000-4000-a000-000000000001'''
\set q1      '''e5000000-0000-4000-a000-000000000001'''
\set m_emp   '''a0000000-0000-4000-a000-0000000000a3'''
\set m_emp2  '''a0000000-0000-4000-a000-0000000000a4'''
\set opts_tf '''[{"text":"True","correct":true},{"text":"False","correct":false}]'''

-- Fixtures: both sample lessons done for Priya (a3) and Rahul (a4); stricter pass mark and two attempts.
insert into public.lesson_progress (organization_id, member_id, user_id, module_id, lesson_id, seconds_spent, completed_at)
select 'a0000000-0000-4000-a000-000000000000', m.id, m.user_id, l.module_id, l.id, 60, now()
from public.organization_members m, public.training_lessons l
where m.id in (:m_emp, :m_emp2) and l.id in ('d3000000-0000-4000-a000-000000000001', 'd3000000-0000-4000-a000-000000000002');
update public.training_assignments set pass_percentage = 90, max_attempts = 2 where id = :sample;
select private.refresh_learner_assignments(:m_emp);
select is((select status::text from public.user_assignments where member_id = :m_emp and assignment_id = :sample), 'in_progress',
  'lessons alone do not complete training that has an assessment');

create function pg_temp.key(p_q uuid) returns uuid[] language sql security definer as $$
  select array_agg(id) from public.assessment_options where question_id = p_q and is_correct;
$$;
create function pg_temp.wrong(p_q uuid) returns uuid[] language sql security definer as $$
  select array[(select id from public.assessment_options where question_id = p_q and not is_correct order by sort_order limit 1)];
$$;
-- Answer every question of an attempt correctly, except p_wrong.
create function pg_temp.answer(p_attempt uuid, p_wrong uuid default null) returns void language sql as $$
  select public.save_attempt_answer(p_attempt, (x ->> 'id')::uuid,
           case when (x ->> 'id')::uuid = p_wrong then pg_temp.wrong((x ->> 'id')::uuid) else pg_temp.key((x ->> 'id')::uuid) end)
  from jsonb_array_elements(public.get_attempt(p_attempt) -> 'questions') x;
$$;
grant execute on function pg_temp.key(uuid), pg_temp.wrong(uuid), pg_temp.answer(uuid, uuid) to authenticated;

-- ============================================================ Question bank
set local role authenticated;
select set_config('request.jwt.claims', :'emp_a', true);
select is((select count(*)::int from public.assessment_questions), 0, 'learners cannot read questions');
select is((select count(*)::int from public.assessment_options), 0, 'learners cannot read answer keys');
select throws_ok($$ select * from public.attempt_questions $$, '42501', null, 'attempt answers are not directly readable');

select set_config('request.jwt.claims', :'admin_a', true);
select is((select count(*)::int from public.assessment_questions), 0, 'org admins cannot read platform answer keys');
select throws_ok(format($$ select public.save_question(null, %L, 'true_false', null, 'Injected platform question', null, %L::jsonb) $$, :mod1, :opts_tf),
  '42501', null, 'org admins cannot add platform questions');
select throws_ok(format($$ select public.set_module_quiz(%L, 1) $$, :mod1), '42501', null, 'org admins cannot change platform quiz settings');

select set_config('request.jwt.claims', :'super', true);
select is((select count(*)::int from public.assessment_questions where module_id = :mod1), 3, 'super admin sees the platform bank');
select throws_ok(format($$ select public.save_question(null, %L, 'true_false', null, 'Three-way truth', null,
  '[{"text":"True","correct":true},{"text":"False","correct":false},{"text":"Maybe","correct":false}]'::jsonb) $$, :mod1),
  '23514', 'A true/false question has exactly two options, one of them correct', 'true/false shape is enforced');
select throws_ok(format($$ select public.save_question(null, %L, 'multi_select', null, 'Everything is right', null,
  '[{"text":"A","correct":true},{"text":"B","correct":true},{"text":"C","correct":true}]'::jsonb) $$, :mod1),
  '23514', null, 'multi-select needs at least one wrong option');
select throws_ok(format($$ select public.save_question(null, %L, 'single_choice', null, 'Two right answers', null,
  '[{"text":"A","correct":true},{"text":"B","correct":true}]'::jsonb) $$, :mod1),
  '23514', null, 'single choice needs exactly one correct option');
select throws_ok(format($$ select public.save_question(null, %L, 'scenario', null, 'Scenario without a scenario', null, %L::jsonb) $$, :mod1, :opts_tf),
  '23514', null, 'scenario questions need a scenario');
select lives_ok(format($$ select public.save_question(null, %L, 'true_false', null, 'Draft AI question', 'Because.', %L::jsonb, true) $$, :mod1, :opts_tf),
  'super admin drafts an AI-assisted question');
select id as draft_q from public.assessment_questions where prompt = 'Draft AI question' \gset
select throws_ok(format($$ select public.review_question(%L, 'approve') $$, :'draft_q'),
  '23514', 'Confirm that you have reviewed this AI-assisted question before approving it', 'AI-assisted questions need an attestation');
select is(public.review_question(:'draft_q', 'approve', true), 'approved'::public.question_status, 'approved after review');
select throws_ok(format($$ select public.save_question(%L, %L, 'true_false', null, 'Edited after approval', null, %L::jsonb) $$, :'draft_q', :mod1, :opts_tf),
  '23514', null, 'approved questions are immutable');
select throws_ok(format($$ select public.delete_question(%L) $$, :'draft_q'), '23514', null, 'approved questions cannot be deleted');
select is(public.review_question(:'draft_q', 'retire'), 'retired'::public.question_status, 'approved questions can be retired');
select throws_ok(format($$ update public.assessment_options set is_correct = true where question_id = %L $$, :q1), '42501', null, 'answer keys cannot be edited directly');

select set_config('request.jwt.claims', :'admin_b', true);
select lives_ok(format($$ select public.save_question(null, %L, 'true_false', null, 'Contoso custom question', null, %L::jsonb) $$, :mod_b, :opts_tf),
  'org admins write custom questions for their own modules');
select is((select count(*)::int from public.assessment_questions), 1, 'and see only their own bank');

-- ============================================================ Attempts
select set_config('request.jwt.claims', :'emp_a', true);
select throws_ok($$ select public.start_assessment('d5000000-0000-4000-a000-0000000000ff') $$, '42501', null, 'unknown assignments are refused');
select is((select row(has_assessment, question_count, attempts_used, max_attempts)::text from public.my_assessments() where assignment_id = :sample),
  '(t,6,0,2)', 'the learner sees the assessment size and attempts, not its content');
select lives_ok(format($$ select public.start_assessment(%L) $$, :sample), 'the employee starts the assessment');
select id as att1 from public.assessment_attempts where member_id = :m_emp and attempt_no = 1 \gset
select is(public.start_assessment(:sample), :'att1'::uuid, 'starting again resumes the open attempt');
select is((select total_questions from public.assessment_attempts where id = :'att1'), 6, 'all approved questions are drawn (default limit 10 per module)');
select is(jsonb_array_length(public.get_attempt(:'att1') -> 'questions'), 6, 'the attempt lists its questions');
select ok(public.get_attempt(:'att1')::text !~* 'correct|explanation', 'no answer key or explanation is sent before submission');
select throws_ok(format($$ select public.save_attempt_answer(%L, %L, array['e6000000-0000-4000-a000-000000000041']::uuid[]) $$, :'att1', :q1),
  '23514', 'Invalid answer', 'options of another question are refused');
select throws_ok(format($$ select public.save_attempt_answer(%L, %L, array['e6000000-0000-4000-a000-000000000011', 'e6000000-0000-4000-a000-000000000012']::uuid[]) $$, :'att1', :q1),
  '23514', 'Choose one answer', 'single-answer questions take one option');

select pg_temp.answer(:'att1', :q1);
select is(public.submit_assessment(:'att1'), '{"passed": false, "status": "submitted", "score_percent": 83.33}'::jsonb, '5 of 6 is 83.33%: below the 90% pass mark');
select is((select status::text from public.user_assignments where member_id = :m_emp and assignment_id = :sample), 'in_progress', 'one attempt left: still in progress');
select is(public.get_attempt_result(:'att1') ->> 'answers_revealed', 'false', 'answers stay hidden while retakes remain');
select ok(not (public.get_attempt_result(:'att1')::text ~ '"correct": true'), 'no correct option is marked');
select is((select count(*)::int from jsonb_array_elements(public.get_attempt_result(:'att1') -> 'questions') x where (x ->> 'is_correct')::boolean), 5,
  'per-question right/wrong is shown');
select is((select count(*)::int from public.notifications where type = 'assessment_completed'), 1, 'the learner is notified of the result');

select lives_ok(format($$ select public.start_assessment(%L) $$, :sample), 'retake');
select id as att2 from public.assessment_attempts where member_id = :m_emp and attempt_no = 2 \gset
select pg_temp.answer(:'att2', :q1);
select is((public.submit_assessment(:'att2') ->> 'passed'), 'false', 'second attempt fails too');
select is((select status::text from public.user_assignments where member_id = :m_emp and assignment_id = :sample), 'failed', 'no attempts left: Failed Assessment');
select is(public.get_attempt_result(:'att2') ->> 'answers_revealed', 'true', 'answers are revealed when no attempts remain');
select throws_ok(format($$ select public.start_assessment(%L) $$, :sample), '23514', 'You have used all 2 attempts for this assessment', 'retake limit enforced');

-- ============================================================ Visibility of results
select set_config('request.jwt.claims', :'coord_a', true);
select is((select count(*)::int from public.assessment_attempts where member_id = :m_emp), 2, 'coordinator sees their department''s attempts');
select set_config('request.jwt.claims', :'admin_b', true);
select is((select count(*)::int from public.assessment_attempts), 0, 'another organization sees no attempts');
select is((select count(*)::int from public.assessment_results), 0, 'or results');
select set_config('request.jwt.claims', :'emp2_a', true);
select throws_ok(format($$ select public.get_attempt_result(%L) $$, :'att1'), '42501', null, 'colleagues cannot read each other''s attempts');
select is((select count(*)::int from public.assessment_attempts), 0, 'colleagues see no attempts');

-- ============================================================ Granting another attempt, quiz size, passing
select set_config('request.jwt.claims', :'admin_a', true);
select lives_ok(format($$ update public.training_assignments set max_attempts = 3 where id = %L $$, :sample), 'org admin grants a third attempt');
select is((select best_score from public.assessment_results where member_id = :m_emp), 83.33, 'results show the best score');
select set_config('request.jwt.claims', :'super', true);
select lives_ok(format($$ select public.set_module_quiz(%L, 2) $$, :mod1), 'super admin limits module 1 to two questions');

select set_config('request.jwt.claims', :'emp_a', true);
select lives_ok(format($$ select public.start_assessment(%L) $$, :sample), 'third attempt');
select id as att3 from public.assessment_attempts where member_id = :m_emp and attempt_no = 3 \gset
select is((select status::text from public.user_assignments where member_id = :m_emp and assignment_id = :sample), 'in_progress', 'back in progress');
select is((select total_questions from public.assessment_attempts where id = :'att3'), 5, 'two from module 1, three from module 2');
select pg_temp.answer(:'att3');
select is(public.submit_assessment(:'att3'), '{"passed": true, "status": "submitted", "score_percent": 100.00}'::jsonb, 'all correct: passed');
select is((select status::text from public.user_assignments where member_id = :m_emp and assignment_id = :sample), 'completed', 'passing completes the training');
select is(public.get_attempt_result(:'att3') ->> 'answers_revealed', 'true', 'answers revealed after passing');
select ok(public.get_attempt_result(:'att3')::text ~ '"correct": true', 'correct options are marked');
select throws_ok(format($$ select public.start_assessment(%L) $$, :sample), '23514', 'You have already completed this training', 'no attempts after completion');

-- ============================================================ Lessons first, and time limits
select set_config('request.jwt.claims', :'coord_a', true);
select throws_ok(format($$ select public.start_assessment(%L) $$, :sample), '23514', 'Complete every lesson before starting the assessment', 'lessons must be finished first');

select set_config('request.jwt.claims', :'admin_a', true);
select lives_ok(format($$ update public.training_assignments set time_limit_minutes = 5 where id = %L $$, :sample), 'org admin sets a 5-minute limit');
select set_config('request.jwt.claims', :'emp2_a', true);
select lives_ok(format($$ select public.start_assessment(%L) $$, :sample), 'Rahul starts a timed attempt');
select id as att_t from public.assessment_attempts where member_id = :m_emp2 \gset
select ok((public.get_attempt(:'att_t') ->> 'expires_at') is not null, 'the attempt has a deadline');
reset role;
update public.assessment_attempts set expires_at = now() - interval '10 minutes' where id = :'att_t';
set local role authenticated;
select set_config('request.jwt.claims', :'emp2_a', true);
select throws_ok(format($$ select public.save_attempt_answer(%L, %L, pg_temp.key(%L)) $$, :'att_t', :q1, :q1), '23514', 'This attempt has ended', 'no answers after time runs out');
select is(public.get_attempt(:'att_t') ->> 'status', 'expired', 'an expired attempt is closed and scored');
select is((select score_percent from public.assessment_attempts where id = :'att_t'), 0.00, 'unanswered questions score zero');

select * from finish();
rollback;
