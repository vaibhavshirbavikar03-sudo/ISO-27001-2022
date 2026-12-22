-- Tenant isolation and RBAC tests for Phase 2 tables.
-- Runs against the seed data (supabase/seed.sql). Execute: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------- fixtures --
-- Org A (Northwind, active):  admin a..1, coordinator a..2 (dept D1), employee a..3 (D1), employee a..4 (D2)
-- Org B (Contoso, active):    admin b..1, employee b..3
-- Org C (Fabrikam, pending):  admin c..1
\set org_a '''a0000000-0000-4000-a000-000000000000'''
\set org_b '''b0000000-0000-4000-a000-000000000000'''
\set org_c '''c0000000-0000-4000-a000-000000000000'''
\set dept_a1 '''a0000000-0000-4000-a000-0000000000d1'''
\set dept_b1 '''b0000000-0000-4000-a000-0000000000d1'''
\set mem_a3 '''a0000000-0000-4000-a000-0000000000a3'''
\set mem_a1 '''a0000000-0000-4000-a000-0000000000a1'''
\set mem_b3 '''b0000000-0000-4000-a000-0000000000a3'''

-- =========================================================== anonymous ======
set local role anon;
select throws_ok('select count(*) from public.organizations', '42501', null, 'anon cannot read organizations');
select throws_ok('select count(*) from public.organization_members', '42501', null, 'anon cannot read members');
select throws_ok('select count(*) from public.users', '42501', null, 'anon cannot read users');
select throws_ok('select count(*) from public.audit_logs', '42501', null, 'anon cannot read audit logs');
reset role;

-- ====================================================== Org A employee ======
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}';

select results_eq('select id from public.organizations', array[:org_a::uuid], 'employee sees only own organization');
select is((select count(*)::int from public.organization_members), 1, 'employee sees only own membership');
select is((select count(*)::int from public.users), 1, 'employee sees only own profile');
select is((select count(*)::int from public.departments where organization_id = :org_a), 2, 'employee sees own org departments');
select is((select count(*)::int from public.departments where organization_id <> :org_a), 0, 'employee sees no other org departments');
select is((select count(*)::int from public.audit_logs), 0, 'employee sees no audit logs');

select results_eq($$ with u as (update public.organizations set name = 'Hacked' returning 1) select count(*)::int from u $$,
  array[0], 'employee cannot rename organization');
select results_eq($$ with u as (update public.organization_members set role = 'org_admin' returning 1) select count(*)::int from u $$,
  array[0], 'employee cannot escalate own role');
select throws_ok(format('insert into public.departments (organization_id, name) values (%L, %L)', :org_a, 'Rogue'),
  '42501', null, 'employee cannot create departments');
select throws_ok('update public.users set is_super_admin = true', '42501', null, 'employee cannot set super admin flag');
select throws_ok(format('select public.set_organization_status(%L, %L)', :org_b, 'suspended'),
  '42501', null, 'employee cannot change organization status');
select throws_ok(format('select public.register_organization(auth.uid(), %L, null, null)', 'X'),
  '42501', null, 'employee cannot call register_organization');
select throws_ok($$ select public.record_audit('auth.login','user',null,null,null) $$,
  '42501', null, 'employee cannot write audit records');
select throws_ok($$ select public.rate_limit_hit('k', 1, 60) $$, '42501', null, 'employee cannot call rate limiter');
select throws_ok('select count(*) from private.rate_limits', '42501', null, 'employee cannot read private schema tables');
select lives_ok($$ update public.users set full_name = 'Priya N.' where id = auth.uid() $$, 'employee can update own name');
reset role;

-- =================================================== Org A coordinator ======
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000a-0000-4000-a000-000000000002","role":"authenticated"}';

select is((select count(*)::int from public.organization_members), 2, 'coordinator sees self + department members');
select is((select count(*)::int from public.organization_members where department_id <> :dept_a1), 0,
  'coordinator sees no members of other departments');
select is((select count(*)::int from public.users), 2, 'coordinator sees profiles of own department only');
select results_eq($$ with u as (update public.organization_members set department_id = null returning 1) select count(*)::int from u $$,
  array[0], 'coordinator cannot modify memberships');
reset role;

-- ========================================================= Org A admin ======
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.organization_members), 4, 'org admin sees all own org members');
select is((select count(*)::int from public.organization_members where organization_id <> :org_a), 0, 'org admin sees no other org members');
select is((select count(*)::int from public.users), 4, 'org admin sees own org user profiles only');
select is((select count(*)::int from public.departments where organization_id = :org_b), 0, 'org admin cannot read Org B departments');

select lives_ok(format('insert into public.departments (organization_id, name) values (%L, %L)', :org_a, 'Finance'),
  'org admin can create a department in own org');
select throws_ok(format('insert into public.departments (organization_id, name) values (%L, %L)', :org_b, 'Injected'),
  '42501', null, 'org admin cannot create a department in another org');
select results_eq(format($$ with u as (update public.departments set name = 'Owned' where id = %L returning 1) select count(*)::int from u $$, :dept_b1),
  array[0], 'org admin cannot rename another org''s department');
select results_eq(format($$ with u as (update public.organization_members set status = 'inactive' where id = %L returning 1) select count(*)::int from u $$, :mem_b3),
  array[0], 'org admin cannot deactivate another org''s employee');
select results_eq($$ with u as (update public.users set full_name = 'X' where email = 'employee@contoso.example.test' returning 1) select count(*)::int from u $$,
  array[0], 'org admin cannot rename another org''s user');
select throws_ok(format($$ update public.departments set coordinator_member_id = %L where id = %L $$, :mem_a3, :dept_a1),
  '23514', null, 'only coordinator-role members can coordinate a department');
select throws_ok(format($$ update public.organization_members set role = 'employee' where id = %L $$, :mem_a1),
  '23514', null, 'the last active org admin cannot be demoted');
select throws_ok(format($$ update public.organization_members set organization_id = %L where id = %L $$, :org_b, :mem_a3),
  '42501', null, 'membership cannot be moved to another organization');
select throws_ok(format($$ update public.organizations set status = 'active' where id = %L $$, :org_a),
  '42501', null, 'org admin cannot change own organization status directly');
select results_eq(format($$ with u as (update public.organizations set name = 'Northwind Health (Sample)' where id = %L returning 1) select count(*)::int from u $$, :org_a),
  array[1], 'org admin can update own organization profile');
select results_eq(format($$ with u as (update public.organizations set name = 'Owned' where id = %L returning 1) select count(*)::int from u $$, :org_b),
  array[0], 'org admin cannot update another organization');

-- Deactivate an employee (verified below from the employee's perspective).
select lives_ok(format($$ update public.organization_members set status = 'inactive' where id = %L $$, :mem_a3),
  'org admin can deactivate own employee');
select isnt((select deactivated_at from public.organization_members where id = :mem_a3), null, 'deactivated_at is stamped');
reset role;

-- ============================================= deactivated Org A employee ===
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.departments), 0, 'deactivated member loses access to organization data');
select is((select count(*)::int from public.organizations), 0, 'deactivated member no longer sees the organization');
reset role;

-- ==================================================== pending Org C admin ===
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000c-0000-4000-a000-000000000001","role":"authenticated"}';
select results_eq('select status::text from public.organizations', array['pending'], 'pending org admin sees own org status');
select throws_ok(format('insert into public.departments (organization_id, name) values (%L, %L)', :org_c, 'Early'),
  '42501', null, 'pending organization cannot be configured before activation');
reset role;

-- ========================================================== super admin =====
select count(*) as total_orgs from public.organizations \gset
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.organizations), :total_orgs::int, 'super admin sees all organizations');
select is((select status::text from public.set_organization_status(:org_c, 'active')), 'active', 'super admin can activate an organization');
select isnt((select activated_at from public.organizations where id = :org_c), null, 'activation is timestamped');
reset role;

-- ================================================ service-only functions ====
select ok(public.rate_limit_hit('test:key', 2, 60), 'rate limit allows first hit');
select ok(public.rate_limit_hit('test:key', 2, 60), 'rate limit allows second hit');
select ok(not public.rate_limit_hit('test:key', 2, 60), 'rate limit blocks third hit');

select isnt(public.record_audit('organization.activated', 'organization', :org_c::uuid, :org_c::uuid,
  '00000000-0000-4000-a000-000000000001'::uuid), null, 'service role can append audit records');
select throws_ok('update public.audit_logs set action = ''x.y''', '42501', null, 'audit logs cannot be updated');
select throws_ok('delete from public.audit_logs', '42501', null, 'audit logs cannot be deleted');

select throws_ok(format($$ select public.register_organization('0000000a-0000-4000-a000-000000000001', 'Second Org', null, null) $$),
  '23505', null, 'a user who already has a membership cannot register another organization');

select * from finish();
rollback;
