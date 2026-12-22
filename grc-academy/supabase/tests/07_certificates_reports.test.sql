-- Certificates and reports: automatic issue, snapshot, visibility, public verification, revocation, report scoping.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set admin_a '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}'
\set coord_a '{"sub":"0000000a-0000-4000-a000-000000000002","role":"authenticated"}'
\set emp_a   '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}'
\set emp2_a  '{"sub":"0000000a-0000-4000-a000-000000000004","role":"authenticated"}'
\set admin_b '{"sub":"0000000b-0000-4000-a000-000000000001","role":"authenticated"}'
\set super   '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}'
\set sample  '''d5000000-0000-4000-a000-000000000001'''
\set m_emp   '''a0000000-0000-4000-a000-0000000000a3'''
\set m_emp2  '''a0000000-0000-4000-a000-0000000000a4'''

-- Fixtures: both sample lessons done for Priya (a3) and Rahul (a4).
insert into public.lesson_progress (organization_id, member_id, user_id, module_id, lesson_id, seconds_spent, completed_at)
select 'a0000000-0000-4000-a000-000000000000', m.id, m.user_id, l.module_id, l.id, 60, now()
from public.organization_members m, public.training_lessons l
where m.id in (:m_emp, :m_emp2) and l.id in ('d3000000-0000-4000-a000-000000000001', 'd3000000-0000-4000-a000-000000000002');

create function pg_temp.key(p_q uuid) returns uuid[] language sql security definer as $$
  select array_agg(id) from public.assessment_options where question_id = p_q and is_correct;
$$;
-- Start, answer correctly and submit the sample assessment as the current user.
create function pg_temp.pass_sample() returns void language plpgsql as $$
declare v_att uuid;
begin
  v_att := public.start_assessment('d5000000-0000-4000-a000-000000000001');
  perform public.save_attempt_answer(v_att, (x ->> 'id')::uuid, pg_temp.key((x ->> 'id')::uuid))
  from jsonb_array_elements(public.get_attempt(v_att) -> 'questions') x;
  perform public.submit_assessment(v_att);
end;
$$;
grant execute on function pg_temp.key(uuid), pg_temp.pass_sample() to authenticated;

-- ============================================================ Issue on completion
set local role authenticated;
select set_config('request.jwt.claims', :'emp2_a', true);
select lives_ok($$ select pg_temp.pass_sample() $$, 'Rahul passes the sample assessment');
reset role;

select is((select count(*)::int from public.certificates where member_id = :m_emp2), 1, 'completing certificate-enabled training issues a certificate');
select ok((select certificate_no ~ ('^GRC-' || to_char(now() at time zone 'utc', 'YYYY') || '-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$')
           from public.certificates where member_id = :m_emp2), 'the reference has the documented unguessable format');
select is((select row(holder_name, organization_name, training_title, framework_name, score_percent, pass_percentage, cardinality(module_titles))::text
           from public.certificates where member_id = :m_emp2),
  '("Rahul Iyer","Northwind Health (Sample)","(Sample) Information security awareness","ISO/IEC 27001 Information Security Management Systems",100.00,70,2)',
  'the certificate keeps a snapshot of holder, organization, training, framework, score and modules');
select is((select count(*)::int from public.notifications where user_id = '0000000a-0000-4000-a000-000000000004' and type = 'certificate_issued'), 1,
  'the holder is notified');
select is(private.issue_certificate((select id from public.user_assignments where member_id = :m_emp2 and assignment_id = :sample)),
  (select id from public.certificates where member_id = :m_emp2), 'issuing again returns the same certificate');
select is((select count(*)::int from public.certificates where member_id = :m_emp2), 1, 'no duplicate certificates');

-- Certificates disabled: completion issues none; enabling later issues the missing ones.
update public.training_assignments set certificate_enabled = false where id = :sample;
set local role authenticated;
select set_config('request.jwt.claims', :'emp_a', true);
select lives_ok($$ select pg_temp.pass_sample() $$, 'Priya passes while certificates are switched off');
reset role;
select is((select status::text from public.user_assignments where member_id = :m_emp and assignment_id = :sample), 'completed', 'Priya completed');
select is((select count(*)::int from public.certificates where member_id = :m_emp), 0, 'no certificate while certificates are off');
update public.training_assignments set certificate_enabled = true where id = :sample;
select is((select count(*)::int from public.certificates where member_id = :m_emp), 1, 'switching certificates on issues them for completed learners');

-- Renaming later does not change what an issued certificate states.
update public.users set full_name = 'Rahul Renamed' where id = '0000000a-0000-4000-a000-000000000004';
select is((select holder_name from public.certificates where member_id = :m_emp2), 'Rahul Iyer', 'issued certificates are not rewritten by later renames');
update public.users set full_name = 'Rahul Iyer' where id = '0000000a-0000-4000-a000-000000000004';

select certificate_no as cert_rahul, id as cert_rahul_id from public.certificates where member_id = :m_emp2 \gset
select id as cert_priya_id from public.certificates where member_id = :m_emp \gset

-- ============================================================ Visibility and writes
set local role authenticated;
select set_config('request.jwt.claims', :'emp2_a', true);
select is((select array_agg(member_id)::text from public.certificates), '{' || :m_emp2 || '}', 'a learner sees only their own certificate');
select throws_ok($$ insert into public.certificates (organization_id, user_assignment_id, assignment_id, member_id, user_id, certificate_no, holder_name,
                     organization_name, training_title, completed_at) values ('a0000000-0000-4000-a000-000000000000', gen_random_uuid(), gen_random_uuid(),
                     'a0000000-0000-4000-a000-0000000000a4', '0000000a-0000-4000-a000-000000000004', 'GRC-2026-AAAAA-AAAAA', 'Forged', 'X', 'Y', now()) $$,
  '42501', null, 'certificates cannot be forged');

select set_config('request.jwt.claims', :'admin_a', true);
select is((select count(*)::int from public.certificates), 2, 'the org admin sees the organization''s certificates');
select throws_ok(format($$ update public.certificates set status = 'revoked' where id = %L $$, :'cert_rahul_id'), '42501', null,
  'certificates cannot be changed directly');

select set_config('request.jwt.claims', :'coord_a', true);
select is((select array_agg(member_id)::text from public.certificates), '{' || :m_emp || '}', 'a coordinator sees only their departments');

select set_config('request.jwt.claims', :'admin_b', true);
select is((select count(*)::int from public.certificates), 0, 'another organization sees none');
select is((select count(*)::int from public.report_training_rows where organization_id = 'a0000000-0000-4000-a000-000000000000'), 0,
  'another organization''s admin gets no report rows');

-- ============================================================ Public verification
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select holder_name from public.verify_certificate(:'cert_rahul')), 'Rahul Iyer', 'anyone can verify a reference');
select is((select status::text from public.verify_certificate(lower(replace(:'cert_rahul', '-', ' ')))), 'valid',
  'verification ignores case, spaces and dashes');
select is((select count(*)::int from public.verify_certificate('GRC-2026-AAAAA-AAAAA')), 0, 'unknown references return nothing');
select is((select count(*)::int from public.verify_certificate(repeat('A', 100))), 0, 'over-long input returns nothing');
select is((select count(*)::int from public.verify_certificate(null)), 0, 'empty input returns nothing');
select throws_ok($$ select * from public.certificates $$, '42501', null, 'anonymous users cannot list certificates');
select throws_ok($$ select * from public.report_training_rows $$, '42501', null, 'anonymous users cannot read reports');

-- ============================================================ Revocation
reset role;
set local role authenticated;
select set_config('request.jwt.claims', :'emp2_a', true);
select throws_ok(format($$ select public.revoke_certificate(%L, 'Not allowed here') $$, :'cert_rahul_id'), '42501', null, 'holders cannot revoke');
select set_config('request.jwt.claims', :'coord_a', true);
select throws_ok(format($$ select public.revoke_certificate(%L, 'Not allowed here') $$, :'cert_priya_id'), '42501', null, 'coordinators cannot revoke');
select set_config('request.jwt.claims', :'admin_b', true);
select throws_ok(format($$ select public.revoke_certificate(%L, 'Not allowed here') $$, :'cert_rahul_id'), '42501', null, 'other organizations cannot revoke');
select set_config('request.jwt.claims', :'admin_a', true);
select throws_ok(format($$ select public.revoke_certificate(%L, 'no') $$, :'cert_rahul_id'), '23514', null, 'a reason is required');
select lives_ok(format($$ select public.revoke_certificate(%L, 'Issued against the wrong person') $$, :'cert_rahul_id'), 'the org admin revokes');
select throws_ok(format($$ select public.revoke_certificate(%L, 'Issued against the wrong person') $$, :'cert_rahul_id'), '23514', null, 'revoking twice is refused');
select is((select status::text from public.verify_certificate(:'cert_rahul')), 'revoked', 'verification shows the revocation');

-- ============================================================ Reports
select is((select count(*)::int from public.report_training_rows where assignment_id = :sample),
          (select count(*)::int from public.training_status_rows where assignment_id = :sample),
  'the org admin''s report covers every active assignee');
select is((select certificate_no from public.report_training_rows where member_id = :m_emp2), :'cert_rahul', 'report rows carry the certificate');
select is((select best_score from public.report_training_rows where member_id = :m_emp2), 100.00, 'report rows carry the best score');
select set_config('request.jwt.claims', :'coord_a', true);
select is((select array_agg(distinct department_name)::text from public.report_training_rows), '{"Clinical Operations"}',
  'a coordinator''s report is limited to their departments');
select set_config('request.jwt.claims', :'emp_a', true);
select is((select array_agg(distinct member_id)::text from public.report_training_rows), '{' || :m_emp || '}', 'an employee sees only their own rows');
select set_config('request.jwt.claims', :'super', true);
select is((select count(*)::int from public.certificates), 0, 'the platform admin does not browse organizations'' certificates');

select * from finish();
rollback;
