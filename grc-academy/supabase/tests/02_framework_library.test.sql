-- Framework library: visibility, publishing rules and management rights.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set iso27001 '''f1000000-0000-4000-8000-000000000001'''
\set iso27701 '''f1000000-0000-4000-8000-000000000010'''
\set cat_infosec '''f0000000-0000-4000-8000-000000000001'''
\set org_a '''a0000000-0000-4000-a000-000000000000'''
\set org_b '''b0000000-0000-4000-a000-000000000000'''
\set mod_draft '''d1000000-0000-4000-a000-000000000003'''
\set mod_pub '''d1000000-0000-4000-a000-000000000001'''
\set mod_contoso '''d2000000-0000-4000-a000-000000000001'''

-- ============================================================ reference data
select is((select count(*)::int from public.frameworks where status = 'published'), 10, 'ten frameworks are published');
select is((select count(*)::int from public.frameworks f where not exists (
  select 1 from public.framework_versions v where v.framework_id = f.id and v.is_current)), 0, 'every framework has a current version');

-- ===================================================================== anon
set local role anon;
select throws_ok('select count(*) from public.frameworks', '42501', null, 'anon cannot read frameworks');
reset role;

-- ========================================================= Org A employee ===
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.frameworks), 10, 'employee sees published frameworks');
select is((select count(*)::int from public.framework_versions where status <> 'published'), 0, 'employee sees no draft versions');
select is((select count(*)::int from public.training_modules where id = :mod_draft), 0, 'employee cannot see draft platform modules');
select is((select count(*)::int from public.training_modules where id = :mod_pub), 1, 'employee sees published platform modules');
select is((select count(*)::int from public.training_modules where id = :mod_contoso), 0, 'employee cannot see another org''s modules');
select is((select count(*)::int from public.organization_frameworks), 2, 'employee sees own org framework selection');
select throws_ok(format('insert into public.frameworks (code, name, short_name, category_id) values (%L,%L,%L,%L)', 'HACK', 'Hack', 'Hack', :cat_infosec),
  '42501', null, 'employee cannot create frameworks');
select throws_ok(format('insert into public.organization_frameworks (organization_id, framework_id, framework_version_id) select %L, framework_id, id from public.framework_versions where framework_id = %L', :org_a, :iso27701),
  '42501', null, 'employee cannot select frameworks for the organization');
select results_eq($$ with u as (update public.training_modules set title = 'Hacked title' returning 1) select count(*)::int from u $$,
  array[0], 'employee cannot edit modules');
reset role;

-- ====================================================== pending org admin ===
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000c-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.frameworks), 0, 'members of a pending organization see no library content');
reset role;

-- ============================================================ Org A admin ===
set local role authenticated;
set local request.jwt.claims = '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}';
select lives_ok(format('insert into public.organization_frameworks (organization_id, framework_id, framework_version_id, selected_by) select %L, framework_id, id, auth.uid() from public.framework_versions where framework_id = %L and is_current', :org_a, :iso27701),
  'org admin can select a published framework');
select throws_ok(format('insert into public.organization_frameworks (organization_id, framework_id, framework_version_id) select %L, framework_id, id from public.framework_versions where framework_id = %L and is_current', :org_b, :iso27701),
  '42501', null, 'org admin cannot select frameworks for another org');
select lives_ok(format('delete from public.organization_frameworks where organization_id = %L and framework_id = %L', :org_a, :iso27701),
  'org admin can remove a framework selection');
select throws_ok(format('insert into public.training_modules (framework_version_id, title) select id, %L from public.framework_versions where framework_id = %L and is_current', 'Platform injection', :iso27001),
  '42501', null, 'org admin cannot create platform modules');
select lives_ok(format('insert into public.training_modules (organization_id, title) values (%L, %L)', :org_a, 'Northwind policy module'),
  'org admin can create an organization module');
select throws_ok(format('insert into public.training_modules (organization_id, title) values (%L, %L)', :org_b, 'Injected'),
  '42501', null, 'org admin cannot create modules for another org');
select results_eq(format($$ with u as (update public.training_modules set title = 'Owned module' where id = %L returning 1) select count(*)::int from u $$, :mod_contoso),
  array[0], 'org admin cannot edit another org''s modules');
select throws_ok(format('update public.training_modules set organization_id = %L where organization_id = %L', :org_b, :org_a),
  '42501', null, 'module ownership cannot be reassigned');
select throws_ok(format('select public.move_training_module(%L, %L)', :mod_pub, 'down'),
  '42501', null, 'org admin cannot reorder platform modules');
reset role;

-- ============================================================ super admin ===
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.framework_versions where status = 'draft'), 1, 'super admin sees draft versions');
select is((select count(*)::int from public.training_modules where id = :mod_contoso), 1, 'super admin can see organization modules');

-- New framework: cannot publish without a current version.
select lives_ok(format($$ insert into public.frameworks (id, code, name, short_name, category_id) values ('f9000000-0000-4000-8000-000000000001', 'TESTFW', 'Test framework', 'Test', %L) $$, :cat_infosec),
  'super admin can create a draft framework');
select throws_ok($$ update public.frameworks set status = 'published' where code = 'TESTFW' $$,
  '23514', null, 'a framework cannot be published without a current version');
select throws_ok(format($$ insert into public.frameworks (code, name, short_name, category_id, status) values ('TESTFW2', 'Test 2', 'Test 2', %L, 'published') $$, :cat_infosec),
  '23514', null, 'a framework cannot be created as published');
select throws_ok($$ insert into public.framework_versions (framework_id, version_label, is_current) values ('f9000000-0000-4000-8000-000000000001', 'v1', true) $$,
  '23514', null, 'a draft version cannot be current');
select lives_ok($$ insert into public.framework_versions (id, framework_id, version_label, status, is_current) values ('f9100000-0000-4000-8000-000000000001', 'f9000000-0000-4000-8000-000000000001', 'v1', 'published', true) $$,
  'a published version can be current');
select lives_ok($$ update public.frameworks set status = 'published' where code = 'TESTFW' $$, 'framework publishes once it has a current version');
select isnt((select published_at from public.frameworks where code = 'TESTFW'), null, 'published_at is stamped');
select throws_ok($$ insert into public.framework_versions (framework_id, version_label, status) values ('f9000000-0000-4000-8000-000000000001', 'V1', 'draft') $$,
  '23505', null, 'version labels are unique per framework (case-insensitive)');

-- Switching the current version.
select lives_ok($$ insert into public.framework_versions (id, framework_id, version_label, status) values ('f9100000-0000-4000-8000-000000000002', 'f9000000-0000-4000-8000-000000000001', 'v2', 'published') $$,
  'second version added');
select throws_ok($$ update public.framework_versions set status = 'archived' where id = 'f9100000-0000-4000-8000-000000000001' $$,
  '23514', null, 'the current version of a published framework cannot be archived');
select lives_ok($$ update public.framework_versions set is_current = true where id = 'f9100000-0000-4000-8000-000000000002' $$,
  'another version can be made current');
select results_eq($$ select version_label from public.framework_versions where framework_id = 'f9000000-0000-4000-8000-000000000001' and is_current $$,
  array['v2'], 'exactly one current version remains');
select lives_ok($$ update public.framework_versions set status = 'archived' where id = 'f9100000-0000-4000-8000-000000000001' $$,
  'the former current version can now be archived');
select lives_ok($$ insert into public.training_modules (id, framework_version_id, title) values ('f9200000-0000-4000-8000-000000000001', 'f9100000-0000-4000-8000-000000000001', 'Late module') $$,
  'a draft module can be added');
select lives_ok($$ insert into public.training_lessons (module_id, title) values ('f9200000-0000-4000-8000-000000000001', 'Late lesson') $$,
  'a lesson can be added to a draft module');
select lives_ok($$ select public.review_module('f9200000-0000-4000-8000-000000000001', 'submitted') $$, 'a module can be submitted for review');
select throws_ok($$ select public.review_module('f9200000-0000-4000-8000-000000000001', 'approved') $$,
  '23514', 'Modules of an archived version cannot be published', 'modules cannot be published under an archived version');

-- Review gate (status changes only through review_module).
select throws_ok($$ insert into public.training_modules (framework_version_id, title, status) values ('f9100000-0000-4000-8000-000000000002', 'Unreviewed', 'published') $$,
  '23514', 'Submit the module for review before publishing it', 'modules cannot be inserted as published');
select throws_ok(format($$ update public.training_modules set status = 'published' where id = %L $$, :mod_draft),
  '42501', null, 'module status cannot be changed directly');
select throws_ok(format($$ select public.review_module(%L, 'approved') $$, :mod_draft),
  '23514', null, 'a draft module cannot skip review');
select throws_ok(format($$ update public.training_modules set title = 'Edited live' where id = %L $$, :mod_pub),
  '23514', null, 'published modules cannot be edited in place');
select lives_ok(format($$ update public.training_modules set sort_order = sort_order where id = %L $$, :mod_pub),
  'non-content fields of published modules can change (reordering)');
select lives_ok(format($$ insert into public.training_lessons (module_id, title) values (%L, 'Lesson one') $$, :mod_draft), 'lesson added');
select lives_ok(format($$ select public.review_module(%L, 'submitted') $$, :mod_draft), 'a draft can be submitted for review');
select lives_ok(format($$ select public.review_module(%L, 'approved') $$, :mod_draft), 'a reviewed module can be published');
select isnt((select published_by from public.training_modules where id = :mod_draft), null, 'the publisher is recorded');
select lives_ok(format($$ select public.review_module(%L, 'archived') $$, :mod_draft), 'a published module can be archived');
select lives_ok(format($$ select public.review_module(%L, 'restored') $$, :mod_draft), 'an archived module can be restored to draft');

-- Module ordering.
select lives_ok(format('select public.move_training_module(%L, %L)', :mod_pub, 'down'), 'super admin can reorder modules');
select results_eq($$ select title from public.training_modules where framework_version_id = (select id from public.framework_versions where framework_id = 'f1000000-0000-4000-8000-000000000001' and is_current) order by sort_order, id $$,
  array['Information security essentials (ISO/IEC 27001)', '(Sample) Handling information safely', '(Sample) Why information security matters', '(Sample) Reporting security incidents'], 'module moved down one place (starter module stays first)');
select results_eq(format($$ with d as (delete from public.training_modules where id = %L returning 1) select count(*)::int from d $$, :mod_pub),
  array[0], 'published modules cannot be deleted');
select results_eq(format($$ with d as (delete from public.training_modules where id = %L returning 1) select count(*)::int from d $$, :mod_draft),
  array[1], 'draft modules can be deleted');
reset role;

-- ============================================ selection integrity (owner) ===
select throws_ok(format($$ insert into public.organization_frameworks (organization_id, framework_id, framework_version_id) select %L, framework_id, id from public.framework_versions where framework_id = %L and status = 'draft' $$, :org_b, :iso27701),
  '23514', null, 'a draft version cannot be selected');
select throws_ok(format($$ insert into public.organization_frameworks (organization_id, framework_id, framework_version_id) select %L, %L, id from public.framework_versions where framework_id = %L and is_current $$, :org_b, :iso27701, :iso27001),
  '23514', null, 'the selected version must belong to the selected framework (trigger; composite FK is the backstop)');

select * from finish();
rollback;
