-- Performance test data (LOCAL ONLY). One large sample organization:
-- 3,000 employees in 10 departments, 6 organization-wide assignments
-- (18,000 learner assignments), about half completed (certificates issued by the
-- real triggers), some in progress, some overdue. Remove with cleanup.sql.
-- Sign in as perf-admin@perf.example.test / perf-coordinator@perf.example.test (SamplePass123).
\set ON_ERROR_STOP on
\set org '''e0000000-0000-4000-a000-000000000000'''
\set admin_user '''0000000e-0000-4000-a000-000000000001'''
\set coord_user '''0000000e-0000-4000-a000-000000000002'''
\set employees 3000

begin;
-- Guard: refuse to run anywhere but a development database that holds the
-- sample seed (supabase/seed.sql), so the test data can never reach production.
do $$
begin
  if not exists (select 1 from public.organizations where id = 'a0000000-0000-4000-a000-000000000000' and name like '%(Sample)%') then
    raise exception 'perf seed refused: this database does not hold the development sample data';
  end if;
end $$;
-- One password hash for every account keeps seeding fast.
create temp table perf_hash as select extensions.crypt('SamplePass123', extensions.gen_salt('bf')) as h;

create temp table perf_people as
select gs as n,
       case gs when 1 then :admin_user::uuid when 2 then :coord_user::uuid else gen_random_uuid() end as user_id,
       gen_random_uuid() as member_id,
       case gs when 1 then 'perf-admin@perf.example.test' when 2 then 'perf-coordinator@perf.example.test'
               else format('perf-employee-%s@perf.example.test', gs) end as email,
       case gs when 1 then 'Perf Admin' when 2 then 'Perf Coordinator' else format('Employee %s', gs) end as full_name
from generate_series(1, :employees + 2) gs;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change,
                        email_change_token_current, phone_change, phone_change_token, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', p.user_id, 'authenticated', 'authenticated', p.email, (select h from perf_hash), now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p.full_name), now(), now(), '', '', '', '', '', '', '', ''
from perf_people p;
insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), p.user_id::text, p.user_id, jsonb_build_object('sub', p.user_id::text, 'email', p.email), 'email', now(), now(), now()
from perf_people p where p.n <= 2;

insert into public.organizations (id, name, slug, industry, size_band, status, activated_at, activated_by)
values (:org, 'Perf Test Org (Sample)', 'perf-test-org-sample', 'Other', '1001-5000', 'active', now(), '00000000-0000-4000-a000-000000000001');

insert into public.departments (id, organization_id, name)
select ('e0000000-0000-4000-a000-0000000000' || lpad(d::text, 2, '0'))::uuid, :org, format('Department %s', d)
from generate_series(1, 10) d;

insert into public.organization_members (id, organization_id, user_id, department_id, role, status, employee_code, joined_at)
select p.member_id, :org, p.user_id,
       case when p.n = 1 then null else ('e0000000-0000-4000-a000-0000000000' || lpad((((p.n - 1) % 10) + 1)::text, 2, '0'))::uuid end,
       case p.n when 1 then 'org_admin' when 2 then 'coordinator' else 'employee' end::public.member_role,
       'active', format('PF-%s', lpad(p.n::text, 5, '0')), now()
from perf_people p;

update public.departments set coordinator_member_id = (select member_id from perf_people where n = 2)
where id = 'e0000000-0000-4000-a000-000000000002';

insert into public.organization_frameworks (organization_id, framework_id, framework_version_id, selected_by)
select :org, v.framework_id, v.id, :admin_user from public.framework_versions v
where v.is_current and v.framework_id = 'f1000000-0000-4000-8000-000000000001';

-- Six organization-wide assignments over the last 90 days; the oldest two are past their deadline.
insert into public.training_assignments (id, organization_id, title, description, framework_id, target_type, assigned_on, due_on,
                                         pass_percentage, max_attempts, certificate_enabled, created_by)
select ('e5000000-0000-4000-a000-00000000000' || a)::uuid, :org, format('(Perf) Awareness campaign %s', a), 'Performance test data.',
       'f1000000-0000-4000-8000-000000000001', 'organization', current_date, current_date + 30, 70, 3, true, :admin_user
from generate_series(1, 6) a;
insert into public.assignment_modules (assignment_id, organization_id, module_id, sort_order)
select ('e5000000-0000-4000-a000-00000000000' || a)::uuid, :org, 'd1000000-0000-4000-a000-000000000001', 10 from generate_series(1, 6) a;
select private.sync_assignment_members(('e5000000-0000-4000-a000-00000000000' || a)::uuid) from generate_series(1, 6) a;
-- Back-date (the deadline rules apply to user edits; this is fixture data).
set session_replication_role = replica;
update public.training_assignments set assigned_on = current_date - (100 - 15 * a), due_on = current_date - (70 - 15 * a)
from generate_series(1, 6) a where id = ('e5000000-0000-4000-a000-00000000000' || a)::uuid;
set session_replication_role = origin;

-- Progress: ~50% completed (fires certificate issue), ~15% in progress.
update public.user_assignments ua set status = 'in_progress', started_at = now() - interval '3 days'
where ua.organization_id = :org and abs(hashtext(ua.id::text)) % 100 between 50 and 64;
update public.user_assignments ua set status = 'completed', started_at = now() - interval '5 days',
       completed_at = now() - (abs(hashtext(ua.id::text)) % 60) * interval '1 day'
where ua.organization_id = :org and abs(hashtext(ua.id::text)) % 100 < 50;
commit;

analyze;
select (select count(*) from public.organization_members where organization_id = :org) as members,
       (select count(*) from public.user_assignments where organization_id = :org) as learner_assignments,
       (select count(*) from public.certificates where organization_id = :org) as certificates,
       (select count(*) from public.notifications where organization_id = :org) as notifications;
