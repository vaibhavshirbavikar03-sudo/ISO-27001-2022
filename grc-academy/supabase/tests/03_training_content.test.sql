-- Training content: lessons, assets, organization modules and the review workflow.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

\set org_a '''a0000000-0000-4000-a000-000000000000'''
\set org_b '''b0000000-0000-4000-a000-000000000000'''
\set admin_a '{"sub":"0000000a-0000-4000-a000-000000000001","role":"authenticated"}'
\set coord_a '{"sub":"0000000a-0000-4000-a000-000000000002","role":"authenticated"}'
\set emp_a   '{"sub":"0000000a-0000-4000-a000-000000000003","role":"authenticated"}'
\set admin_b '{"sub":"0000000b-0000-4000-a000-000000000001","role":"authenticated"}'
\set emp_b   '{"sub":"0000000b-0000-4000-a000-000000000003","role":"authenticated"}'
\set super   '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}'
\set mod_a   '''e1000000-0000-4000-8000-000000000001'''
\set les_a   '''e2000000-0000-4000-8000-000000000001'''
\set mod_pub '''d1000000-0000-4000-a000-000000000001'''
select id as draft_version from public.framework_versions where framework_id = 'f1000000-0000-4000-8000-000000000010' and status = 'draft' \gset

-- ======================================================= Org A admin authors
set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);

select lives_ok(format($$ insert into public.training_modules (id, organization_id, title, module_type) values (%L, %L, 'Acceptable use policy', 'policy') $$, :mod_a, :org_a),
  'org admin creates an organization module');
select throws_ok($$ insert into public.training_modules (framework_version_id, title) select id, 'Platform hijack' from public.framework_versions where is_current limit 1 $$,
  '42501', null, 'org admin cannot create platform modules');
select throws_ok(format($$ insert into public.training_modules (organization_id, title) values (%L, 'Injected') $$, :org_b),
  '42501', null, 'org admin cannot create modules for another organization');
select throws_ok(format($$ insert into public.training_modules (organization_id, title, framework_version_id) values (%L, 'Draft link', %L) $$, :org_a, :'draft_version'),
  '23514', null, 'org modules cannot link to an unpublished framework version');
select throws_ok(format($$ insert into public.training_modules (organization_id, title, status) values (%L, 'Pre-approved', 'in_review') $$, :org_a),
  '23514', 'New modules start as drafts', 'modules start as drafts');

select throws_ok(format($$ select public.review_module(%L, 'submitted') $$, :mod_a),
  '23514', 'Add at least one lesson before submitting the module for review', 'an empty module cannot be submitted');
select lives_ok(format($$ insert into public.training_lessons (id, module_id, title, body) values (%L, %L, 'Our policy', '[{"type":"paragraph","text":"Use company devices responsibly."}]') $$, :les_a, :mod_a),
  'org admin adds a lesson');
select is((select organization_id from public.training_lessons where id = :les_a), :org_a::uuid, 'lesson inherits the module organization');
select throws_ok(format($$ insert into public.training_lessons (module_id, title, body) values (%L, 'Bad body', '[{"type":"html","text":"x"}]') $$, :mod_a),
  '23514', null, 'unknown lesson block types are rejected');
select throws_ok($$ insert into public.training_lessons (module_id, title) values ('d1000000-0000-4000-a000-000000000003', 'Into platform') $$,
  '42501', null, 'org admin cannot add lessons to platform modules (even drafts)');

-- Assets: path must sit under the module's own folder.
select throws_ok(format($$ insert into public.training_assets (lesson_id, kind, file_name, storage_path, mime_type, size_bytes)
  values (%L, 'pdf', 'x.pdf', %L, 'application/pdf', 10) $$, :les_a,
  'b0000000-0000-4000-a000-000000000000/e1000000-0000-4000-8000-000000000001/e2000000-0000-4000-8000-000000000001/e3000000-0000-4000-8000-000000000001.pdf'),
  '23514', 'Invalid storage path', 'assets cannot point into another organization''s folder');
select lives_ok(format($$ insert into public.training_assets (lesson_id, kind, file_name, storage_path, mime_type, size_bytes)
  values (%L, 'pdf', 'policy.pdf', %L, 'application/pdf', 10) $$, :les_a,
  'a0000000-0000-4000-a000-000000000000/e1000000-0000-4000-8000-000000000001/e2000000-0000-4000-8000-000000000001/e3000000-0000-4000-8000-000000000001.pdf'),
  'org admin attaches a file');

-- Review workflow.
select lives_ok(format($$ update public.training_modules set ai_assisted = true where id = %L $$, :mod_a), 'module marked AI-assisted');
select lives_ok(format($$ select public.review_module(%L, 'submitted', 'Ready') $$, :mod_a), 'module submitted');
select throws_ok(format($$ update public.training_lessons set title = 'Sneaky edit' where id = %L $$, :les_a),
  '23514', null, 'lessons are frozen while in review');
select throws_ok(format($$ update public.training_modules set summary = 'Sneaky' where id = %L $$, :mod_a),
  '23514', null, 'module details are frozen while in review');
select throws_ok(format($$ delete from public.training_assets where lesson_id = %L $$, :les_a),
  '23514', null, 'files are frozen while in review');
select throws_ok(format($$ select public.review_module(%L, 'changes_requested') $$, :mod_a),
  '23514', 'Explain the changes needed in a comment', 'requesting changes needs a comment');
select throws_ok(format($$ select public.review_module(%L, 'approved') $$, :mod_a),
  '23514', null, 'AI-assisted content needs a human-review attestation');
reset role;

-- ================================================ Others before publication
set local role authenticated;
select set_config('request.jwt.claims', :'emp_a', true);
select is((select count(*)::int from public.training_modules where id = :mod_a), 0, 'employee cannot see an unpublished org module');
select is((select count(*)::int from public.training_lessons where id = :les_a), 0, 'employee cannot see its lessons');
select is((select count(*)::int from public.training_assets where lesson_id = :les_a), 0, 'employee cannot see its files');
select is((select count(*)::int from public.content_reviews), 0, 'employees cannot read review history');
select throws_ok(format($$ select public.review_module(%L, 'approved', null, true) $$, :mod_a),
  '42501', null, 'employees cannot approve content');
-- (rejected by the draft-only rule before RLS is even evaluated; either way it fails)
select throws_ok(format($$ insert into public.training_lessons (module_id, title) values (%L, 'Employee lesson') $$, :mod_a),
  null, null, 'employees cannot add lessons');
select set_config('request.jwt.claims', :'coord_a', true);
select throws_ok(format($$ insert into public.training_modules (organization_id, title) values (%L, 'Coordinator module') $$, :org_a),
  '42501', null, 'coordinators cannot create modules');
select set_config('request.jwt.claims', :'admin_b', true);
select is((select count(*)::int from public.training_modules where id = :mod_a), 0, 'another org admin cannot see the module');
select is((select count(*)::int from public.content_reviews where module_id = :mod_a), 0, 'another org admin cannot see its review history');
select throws_ok(format($$ select public.review_module(%L, 'approved', null, true) $$, :mod_a),
  '42501', null, 'another org admin cannot approve it');
select throws_ok($$ insert into public.content_reviews (module_id, action, from_status, to_status) values ('e1000000-0000-4000-8000-000000000001', 'approved', 'in_review', 'published') $$,
  '42501', null, 'review history cannot be forged');
reset role;

-- ============================================================== Publication
set local role authenticated;
select set_config('request.jwt.claims', :'admin_a', true);
select lives_ok(format($$ select public.review_module(%L, 'approved', 'Checked against our policy', true) $$, :mod_a), 'org admin approves with attestation');
select results_eq(format($$ select action::text, to_status::text, ai_attested from public.content_reviews where module_id = %L order by id $$, :mod_a),
  $$ values ('submitted', 'in_review', false), ('approved', 'published', true) $$, 'every transition is logged');
select isnt((select actor_user_id from public.content_reviews where module_id = :mod_a and action = 'approved'), null, 'the approver is recorded');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', :'emp_a', true);
select is((select count(*)::int from public.training_lessons where id = :les_a), 1, 'employee sees lessons of the published org module');
select is((select count(*)::int from public.training_assets where lesson_id = :les_a), 1, 'employee sees its files');
select set_config('request.jwt.claims', :'emp_b', true);
select is((select count(*)::int from public.training_lessons where id = :les_a), 0, 'other organizations never see it');
select is((select count(*)::int from public.training_assets where lesson_id = :les_a), 0, 'nor its files');
reset role;

set local role anon;
select throws_ok('select count(*) from public.training_lessons', '42501', null, 'anon cannot read lessons');
reset role;

-- ============================================================ Super admin
set local role authenticated;
select set_config('request.jwt.claims', :'super', true);
select throws_ok(format($$ select public.review_module(%L, 'archived') $$, :mod_a),
  '42501', null, 'organization content is managed only by the organization');
select ok((select count(*) from public.content_reviews where module_id = :mod_a) = 2, 'super admin can audit review history');
reset role;

select * from finish();
rollback;
