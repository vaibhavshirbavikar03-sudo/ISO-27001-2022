-- Phase 9 security invariants: checked over the whole catalogue, so tables and
-- functions added later are covered automatically.
--   * RLS on every table; privileges for anon and authenticated are least-privilege
--   * SECURITY DEFINER functions pin search_path; anon can call only the public verifier
--   * generic tenant isolation: another organization's rows are invisible in every table and view
--   * generic personal-data isolation: an employee sees only their own learner records
--   * platform settings: readable, writable only by Super Admins; closed registration is enforced
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set admin_a '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}'
\set emp_a   '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}'
\set admin_b '{"sub":"0000000b-0000-4000-a000-000000000001","role":"authenticated"}'
\set super   '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}'
\set org_a   '''a0000000-0000-4000-a000-000000000000'''
\set org_b   '''b0000000-0000-4000-a000-000000000000'''

-- ============================================================ Catalogue checks
select is(
  (select coalesce(string_agg(c.relname, ', '), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '', 'every public table has row-level security enabled');

select is(
  (select coalesce(string_agg(c.relname, ', '), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
      and (has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select'))),
  '', 'every table readable by app roles has at least one RLS policy');

select is(
  (select coalesce(string_agg(c.relname, ', '), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v' and not coalesce('security_invoker=true' = any (c.reloptions), false)),
  '', 'every public view runs with the caller''s rights (security_invoker)');

select is(
  (select coalesce(string_agg(table_name || ':' || privilege_type, ', '), '') from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'),
  '', 'anon holds no table-level privileges');

select is(
  (select coalesce(string_agg(distinct table_name || '.' || column_name, ', ' order by table_name || '.' || column_name), '')
     from information_schema.column_privileges where table_schema = 'public' and grantee = 'anon'),
  'platform_settings.registration_open, platform_settings.support_email',
  'anon can read only the two public settings columns');

select is(
  (select coalesce(string_agg(distinct table_name || ':' || privilege_type, ', '), '') from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')),
  '', 'no TRUNCATE, REFERENCES or TRIGGER privileges for app roles');

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'update')
      and c.relname not in ('notifications', 'users', 'organizations', 'organization_members', 'departments', 'framework_categories',
                            'framework_versions', 'frameworks', 'organization_frameworks', 'training_assignments', 'training_lessons', 'training_modules')),
  '', 'authenticated can update only the reviewed set of tables (column-limited, RLS-checked)');

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname in ('audit_logs', 'certificates', 'assessment_attempts', 'attempt_questions', 'assessment_options', 'user_assignments',
                        'lesson_progress', 'platform_settings', 'content_reviews', 'module_acknowledgements')
      and (has_table_privilege('authenticated', c.oid, 'insert') or has_table_privilege('authenticated', c.oid, 'update')
           or has_table_privilege('authenticated', c.oid, 'delete'))),
  '', 'audit, certificates, attempts, progress, reviews and settings are written only through functions');

select is(
  (select coalesce(string_agg(n.nspname || '.' || p.proname, ', '), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  '', 'every SECURITY DEFINER function pins search_path');

select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')),
  'effective_training_status, verify_certificate', 'anon can execute only the certificate verifier and a pure status helper');

select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('register_organization', 'record_audit', 'rate_limit_hit')
      and has_function_privilege('authenticated', p.oid, 'execute')),
  '', 'server-only functions are not callable by signed-in users');

select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute')
      and p.provolatile = 'v' and p.prorettype <> 'trigger'::regtype),
  '', 'signed-in users can call only read-only private helpers (and trigger functions, which cannot be called directly)');

select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon cannot use the private schema');
select is((select public from storage.buckets where id = 'training-content'), false, 'the training-content bucket is private');

-- ============================================================ Generic tenant isolation
-- Counts, as the current user, rows that belong to a given organization in every
-- public table and view with an organization_id column.
create function pg_temp.foreign_rows(p_org uuid) returns text language plpgsql as $$
declare r record; n bigint; out text := '';
begin
  for r in select c.table_name from information_schema.columns c
           where c.table_schema = 'public' and c.column_name = 'organization_id' order by 1 loop
    begin
      execute format('select count(*) from public.%I where organization_id = $1', r.table_name) into n using p_org;
    exception when insufficient_privilege then n := 0;
    end;
    if n > 0 then out := out || r.table_name || '=' || n || ' '; end if;
  end loop;
  return trim(out);
end;
$$;
-- Same for personal learner records: rows of other users.
create function pg_temp.others_rows(p_user uuid) returns text language plpgsql as $$
declare r record; n bigint; out text := '';
begin
  for r in select c.table_name from information_schema.columns c
           where c.table_schema = 'public' and c.column_name = 'user_id'
             and c.table_name not in ('organization_members') order by 1 loop
    begin
      execute format('select count(*) from public.%I where user_id is distinct from $1', r.table_name) into n using p_user;
    exception when insufficient_privilege then n := 0;
    end;
    if n > 0 then out := out || r.table_name || '=' || n || ' '; end if;
  end loop;
  return trim(out);
end;
$$;
grant execute on function pg_temp.foreign_rows(uuid), pg_temp.others_rows(uuid) to anon, authenticated;

-- Make sure there is data to hide: Northwind's sample assignment is completed by Rahul.
update public.user_assignments set status = 'completed', started_at = now(), completed_at = now()
 where assignment_id = 'd5000000-0000-4000-a000-000000000001' and member_id = 'a0000000-0000-4000-a000-0000000000a4';
select isnt((select count(*) from public.certificates where organization_id = :org_a), 0::bigint, 'fixture: Northwind has a certificate');

set local role authenticated;
select set_config('request.jwt.claims', :'admin_b', true);
select is(pg_temp.foreign_rows(:org_a), '', 'Contoso''s admin sees no Northwind row in any table or view');
select set_config('request.jwt.claims', :'admin_a', true);
select is(pg_temp.foreign_rows(:org_b), '', 'Northwind''s admin sees no Contoso row in any table or view');
select isnt(pg_temp.foreign_rows(:org_a), '', 'sanity: Northwind''s admin does see Northwind rows');
select set_config('request.jwt.claims', :'emp_a', true);
select is(pg_temp.foreign_rows(:org_b), '', 'a Northwind employee sees no Contoso row');
select is(pg_temp.others_rows('0000000a-0000-4000-a000-000000000003'), '',
  'an employee sees only their own learner records (progress, attempts, results, certificates, notifications, reports)');
select is((select count(*) from public.users where id not in (select user_id from public.organization_members where organization_id = :org_a)), 0::bigint,
  'an employee sees no user profiles outside their organization');
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(pg_temp.foreign_rows(:org_a), '', 'anonymous callers see no Northwind row');
select is(pg_temp.foreign_rows(:org_b), '', 'anonymous callers see no Contoso row');
reset role;

-- ============================================================ Platform settings
set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);
select is((select default_pass_percentage from public.platform_settings), 70, 'signed-in users read the settings');
select throws_ok($$ select public.update_platform_settings(false, null, 50, 2, 10, 'x') $$, '42501', null, 'an org admin cannot change settings');
select throws_ok($$ update public.platform_settings set platform_notice = 'x' $$, '42501', null, 'settings cannot be updated directly');
select set_config('request.jwt.claims', :'super', true);
select lives_ok($$ select public.update_platform_settings(false, 'help@example.test', 80, 2, 14, 'Maintenance tonight') $$, 'the super admin changes settings');
select is((select platform_notice from public.platform_settings), 'Maintenance tonight', 'the notice is saved');
select throws_ok($$ select public.update_platform_settings(true, null, 0, 2, 14, null) $$, '23514', null, 'out-of-range defaults are refused');
select throws_ok($$ select public.update_platform_settings(true, null, 70, 2, 14, '<script>') $$, '23514', null, 'markup in the notice is refused');
select throws_ok($$ select public.update_platform_settings(true, 'not an email', 70, 2, 14, null) $$, '23514', null, 'an invalid support email is refused');
reset role;
select throws_ok($$ select public.register_organization(gen_random_uuid(), 'Closed Inc', 'Other', '1-50') $$, '42501', null,
  'organization registration is refused while registration is closed');

select * from finish();
rollback;
