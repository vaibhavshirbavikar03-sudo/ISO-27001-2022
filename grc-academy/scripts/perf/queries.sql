-- RLS query timings for the performance organization (LOCAL ONLY; run after scripts/perf/seed.sql).
-- psql "$DB_URL" -X -f scripts/perf/queries.sql | grep -E "^==|Execution Time"
\set admin '{"sub":"0000000e-0000-4000-a000-000000000001","role":"authenticated"}'
\set coord '{"sub":"0000000e-0000-4000-a000-000000000002","role":"authenticated"}'
\set org '''e0000000-0000-4000-a000-000000000000'''
begin;
set local role authenticated;
select set_config('request.jwt.claims', :'admin', true);
\echo == report_training_rows (admin, whole org)
explain (analyze, summary, costs off, timing off) select * from public.report_training_rows where organization_id = :org order by assigned_on desc limit 20001;
\echo == certificate register (admin)
explain (analyze, summary, costs off, timing off) select * from public.certificates where organization_id = :org order by issued_at desc limit 501;
\echo == assignment_summary (admin)
explain (analyze, summary, costs off, timing off) select * from public.assignment_summary where organization_id = :org;
\echo == department_training_summary (admin)
explain (analyze, summary, costs off, timing off) select * from public.department_training_summary where organization_id = :org;
\echo == employees list page (admin)
explain (analyze, summary, costs off, timing off) select m.*, u.full_name, u.email from public.organization_members m join public.users u on u.id = m.user_id where m.organization_id = :org order by u.full_name limit 50;
select set_config('request.jwt.claims', :'coord', true);
\echo == report_training_rows (coordinator)
explain (analyze, summary, costs off, timing off) select * from public.report_training_rows where organization_id = :org;
rollback;
