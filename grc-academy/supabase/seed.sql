-- =============================================================================
-- LOCAL DEVELOPMENT SAMPLE DATA — never run against production.
-- All organizations are suffixed "(Sample)" and all users use the reserved
-- example.test domain. Password for every sample account: SamplePass123
-- =============================================================================

create or replace function pg_temp.sample_user(p_id uuid, p_email text, p_name text)
returns void
language plpgsql
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('SamplePass123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name), now(), now(),
    '', '', '', '', '', '', '', ''
  );
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), p_id::text, p_id,
          jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true),
          'email', now(), now(), now());
end;
$$;

-- Platform administrator
select pg_temp.sample_user('00000000-0000-4000-a000-000000000001', 'superadmin@example.test', 'Sample Super Admin');
update public.users set is_super_admin = true where id = '00000000-0000-4000-a000-000000000001';

-- Organization A: Northwind Health (Sample) — active
select pg_temp.sample_user('0000000a-0000-4000-a000-000000000001', 'admin@northwind.example.test', 'Asha Rao');
select pg_temp.sample_user('0000000a-0000-4000-a000-000000000002', 'coordinator@northwind.example.test', 'Daniel Mehta');
select pg_temp.sample_user('0000000a-0000-4000-a000-000000000003', 'employee@northwind.example.test', 'Priya Nair');
select pg_temp.sample_user('0000000a-0000-4000-a000-000000000004', 'employee2@northwind.example.test', 'Rahul Iyer');

insert into public.organizations (id, name, slug, industry, size_band, status, activated_at, activated_by)
values ('a0000000-0000-4000-a000-000000000000', 'Northwind Health (Sample)', 'northwind-health-sample',
        'Healthcare', '201-1000', 'active', now(), '00000000-0000-4000-a000-000000000001');

insert into public.departments (id, organization_id, name, description) values
  ('a0000000-0000-4000-a000-0000000000d1', 'a0000000-0000-4000-a000-000000000000', 'Clinical Operations', 'Hospital and clinic staff'),
  ('a0000000-0000-4000-a000-0000000000d2', 'a0000000-0000-4000-a000-000000000000', 'Information Technology', 'IT and security team');

insert into public.organization_members (id, organization_id, user_id, department_id, role, status, employee_code, job_title, joined_at) values
  ('a0000000-0000-4000-a000-0000000000a1', 'a0000000-0000-4000-a000-000000000000', '0000000a-0000-4000-a000-000000000001', null, 'org_admin', 'active', 'NW-001', 'Compliance Manager', now()),
  ('a0000000-0000-4000-a000-0000000000a2', 'a0000000-0000-4000-a000-000000000000', '0000000a-0000-4000-a000-000000000002', 'a0000000-0000-4000-a000-0000000000d1', 'coordinator', 'active', 'NW-002', 'Operations Lead', now()),
  ('a0000000-0000-4000-a000-0000000000a3', 'a0000000-0000-4000-a000-000000000000', '0000000a-0000-4000-a000-000000000003', 'a0000000-0000-4000-a000-0000000000d1', 'employee', 'active', 'NW-003', 'Nurse', now()),
  ('a0000000-0000-4000-a000-0000000000a4', 'a0000000-0000-4000-a000-000000000000', '0000000a-0000-4000-a000-000000000004', 'a0000000-0000-4000-a000-0000000000d2', 'employee', 'active', 'NW-004', 'Systems Engineer', now());

update public.departments set coordinator_member_id = 'a0000000-0000-4000-a000-0000000000a2'
where id = 'a0000000-0000-4000-a000-0000000000d1';

-- Organization B: Contoso Finance (Sample) — active (used for isolation testing)
select pg_temp.sample_user('0000000b-0000-4000-a000-000000000001', 'admin@contoso.example.test', 'Meera Kapoor');
select pg_temp.sample_user('0000000b-0000-4000-a000-000000000003', 'employee@contoso.example.test', 'Vikram Shah');

insert into public.organizations (id, name, slug, industry, size_band, status, activated_at, activated_by)
values ('b0000000-0000-4000-a000-000000000000', 'Contoso Finance (Sample)', 'contoso-finance-sample',
        'Banking & Financial Services', '51-200', 'active', now(), '00000000-0000-4000-a000-000000000001');

insert into public.departments (id, organization_id, name) values
  ('b0000000-0000-4000-a000-0000000000d1', 'b0000000-0000-4000-a000-000000000000', 'Retail Banking');

insert into public.organization_members (id, organization_id, user_id, department_id, role, status, employee_code, joined_at) values
  ('b0000000-0000-4000-a000-0000000000a1', 'b0000000-0000-4000-a000-000000000000', '0000000b-0000-4000-a000-000000000001', null, 'org_admin', 'active', 'CF-001', now()),
  ('b0000000-0000-4000-a000-0000000000a3', 'b0000000-0000-4000-a000-000000000000', '0000000b-0000-4000-a000-000000000003', 'b0000000-0000-4000-a000-0000000000d1', 'employee', 'active', 'CF-002', now());

-- Organization C: Fabrikam Retail (Sample) — pending approval
select pg_temp.sample_user('0000000c-0000-4000-a000-000000000001', 'admin@fabrikam.example.test', 'Karan Singh');

insert into public.organizations (id, name, slug, industry, size_band, status)
values ('c0000000-0000-4000-a000-000000000000', 'Fabrikam Retail (Sample)', 'fabrikam-retail-sample',
        'Retail & E-commerce', '1-50', 'pending');

insert into public.organization_members (organization_id, user_id, role, status, joined_at) values
  ('c0000000-0000-4000-a000-000000000000', '0000000c-0000-4000-a000-000000000001', 'org_admin', 'active', now());

-- -----------------------------------------------------------------------------
-- Framework library samples (Phase 3). Module outlines are SAMPLE content.
-- -----------------------------------------------------------------------------
insert into public.training_modules (id, framework_version_id, title, summary, learning_objectives, estimated_minutes, sort_order, status)
select m.id, v.id, m.title, m.summary, m.objectives, m.minutes, m.sort_order, m.status::public.content_status
from public.framework_versions v
cross join (values
  ('d1000000-0000-4000-a000-000000000001'::uuid, '(Sample) Why information security matters',
   'Sample module outline for development.', array['Explain what information security protects', 'Describe your role in protecting information'], 15, 10, 'published'),
  ('d1000000-0000-4000-a000-000000000002'::uuid, '(Sample) Handling information safely',
   'Sample module outline for development.', array['Classify information correctly', 'Share information through approved channels'], 20, 20, 'published'),
  ('d1000000-0000-4000-a000-000000000003'::uuid, '(Sample) Reporting security incidents',
   'Sample draft module for development.', array['Recognise a security incident'], 10, 30, 'draft')
) as m(id, title, summary, objectives, minutes, sort_order, status)
where v.framework_id = 'f1000000-0000-4000-8000-000000000001' and v.is_current;

-- Organization-specific sample module (Contoso, draft) for isolation tests.
insert into public.training_modules (id, organization_id, title, summary, sort_order, status) values
  ('d2000000-0000-4000-a000-000000000001', 'b0000000-0000-4000-a000-000000000000', '(Sample) Contoso acceptable use policy', 'Organization-specific sample.', 10, 'published');

-- Northwind has selected ISO/IEC 27001 and the DPDP Act.
insert into public.organization_frameworks (organization_id, framework_id, framework_version_id, selected_by)
select 'a0000000-0000-4000-a000-000000000000', v.framework_id, v.id, '0000000a-0000-4000-a000-000000000001'
from public.framework_versions v
where v.is_current and v.framework_id in ('f1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000003');

-- -----------------------------------------------------------------------------
-- Phase 4 sample lessons (SAMPLE DATA — development only)
-- -----------------------------------------------------------------------------
insert into public.training_lessons (id, module_id, title, body, min_seconds, sort_order) values
  ('d3000000-0000-4000-a000-000000000001', 'd1000000-0000-4000-a000-000000000001', '(Sample) What information security means',
   '[{"type":"paragraph","text":"Sample lesson for development. Information security protects the confidentiality, integrity and availability of information."},
     {"type":"example","title":"Sample example","text":"Locking your screen when you leave your desk keeps information confidential."},
     {"type":"takeaways","items":["Sample takeaway one","Sample takeaway two"]}]', 30, 10),
  ('d3000000-0000-4000-a000-000000000002', 'd1000000-0000-4000-a000-000000000002', '(Sample) Sharing files safely',
   '[{"type":"paragraph","text":"Sample lesson for development. Share files only through approved tools and only with people who need them."},
     {"type":"scenario","text":"Sample scenario: a stranger asks you to email them a customer list."}]', 30, 10),
  ('d3000000-0000-4000-a000-000000000003', 'd1000000-0000-4000-a000-000000000003', '(Sample) How to report an incident',
   '[{"type":"paragraph","text":"Sample draft lesson for development."}]', 30, 10),
  ('d3000000-0000-4000-a000-000000000004', 'd2000000-0000-4000-a000-000000000001', '(Sample) Contoso acceptable use',
   '[{"type":"paragraph","text":"Sample Contoso-only lesson. Only Contoso users can see this."}]', 30, 10);

-- -----------------------------------------------------------------------------
-- Phase 5 sample assignment (SAMPLE DATA — development only)
-- Northwind: both published ISO/IEC 27001 sample modules, assigned to everyone.
-- -----------------------------------------------------------------------------
insert into public.training_assignments (id, organization_id, title, description, framework_id, target_type, assigned_on, due_on,
                                         pass_percentage, max_attempts, certificate_enabled, created_by)
values ('d5000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000000', '(Sample) Information security awareness',
        'Sample assignment for development and demonstrations.', 'f1000000-0000-4000-8000-000000000001', 'organization',
        current_date, current_date + 30, 70, 3, true, '0000000a-0000-4000-a000-000000000001');
insert into public.assignment_modules (assignment_id, organization_id, module_id, sort_order) values
  ('d5000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000000', 'd1000000-0000-4000-a000-000000000001', 10),
  ('d5000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000000', 'd1000000-0000-4000-a000-000000000002', 20);
select private.sync_assignment_members('d5000000-0000-4000-a000-000000000001');
select private.dispatch_assignment_notifications('d5000000-0000-4000-a000-000000000001');

-- -----------------------------------------------------------------------------
-- Phase 7 sample questions (SAMPLE DATA — development only), approved, for the two
-- published sample modules. Each module contributes all three to the assessment.
-- -----------------------------------------------------------------------------
insert into public.assessment_questions (id, module_id, organization_id, type, scenario, prompt, explanation, status, approved_at) values
  ('e5000000-0000-4000-a000-000000000001', 'd1000000-0000-4000-a000-000000000001', null, 'single_choice', null,
   '(Sample) Which property means information is available only to people authorised to see it?',
   'Confidentiality is about keeping information away from people who should not see it.', 'approved', now()),
  ('e5000000-0000-4000-a000-000000000002', 'd1000000-0000-4000-a000-000000000001', null, 'true_false', null,
   '(Sample) Locking your screen when you leave your desk helps protect confidentiality.',
   'A locked screen stops passers-by from reading or using your session.', 'approved', now()),
  ('e5000000-0000-4000-a000-000000000003', 'd1000000-0000-4000-a000-000000000001', null, 'scenario',
   '(Sample) A caller says they are from IT support and asks for your password to fix your account.',
   '(Sample) What should you do?',
   'Legitimate support staff never need your password. Report the call.', 'approved', now()),
  ('e5000000-0000-4000-a000-000000000004', 'd1000000-0000-4000-a000-000000000002', null, 'multi_select', null,
   '(Sample) Which of these are safe ways to share a work file? Select all that apply.',
   'Use approved tools and share only with people who need the file.', 'approved', now()),
  ('e5000000-0000-4000-a000-000000000005', 'd1000000-0000-4000-a000-000000000002', null, 'single_choice', null,
   '(Sample) A stranger emails asking for a customer list. What is the best response?',
   'Do not send it. Report the request through the agreed channel.', 'approved', now()),
  ('e5000000-0000-4000-a000-000000000006', 'd1000000-0000-4000-a000-000000000002', null, 'true_false', null,
   '(Sample) It is fine to forward confidential files to your personal email to work from home.',
   'Personal accounts are outside the organization''s protection.', 'approved', now());

insert into public.assessment_options (id, question_id, text, is_correct, sort_order) values
  ('e6000000-0000-4000-a000-000000000011', 'e5000000-0000-4000-a000-000000000001', 'Confidentiality', true, 10),
  ('e6000000-0000-4000-a000-000000000012', 'e5000000-0000-4000-a000-000000000001', 'Integrity', false, 20),
  ('e6000000-0000-4000-a000-000000000013', 'e5000000-0000-4000-a000-000000000001', 'Availability', false, 30),
  ('e6000000-0000-4000-a000-000000000021', 'e5000000-0000-4000-a000-000000000002', 'True', true, 10),
  ('e6000000-0000-4000-a000-000000000022', 'e5000000-0000-4000-a000-000000000002', 'False', false, 20),
  ('e6000000-0000-4000-a000-000000000031', 'e5000000-0000-4000-a000-000000000003', 'Refuse and report the call', true, 10),
  ('e6000000-0000-4000-a000-000000000032', 'e5000000-0000-4000-a000-000000000003', 'Give the password if they know your name', false, 20),
  ('e6000000-0000-4000-a000-000000000033', 'e5000000-0000-4000-a000-000000000003', 'Email the password instead', false, 30),
  ('e6000000-0000-4000-a000-000000000041', 'e5000000-0000-4000-a000-000000000004', 'The approved file-sharing tool', true, 10),
  ('e6000000-0000-4000-a000-000000000042', 'e5000000-0000-4000-a000-000000000004', 'A link restricted to named colleagues', true, 20),
  ('e6000000-0000-4000-a000-000000000043', 'e5000000-0000-4000-a000-000000000004', 'A public link posted in a chat group', false, 30),
  ('e6000000-0000-4000-a000-000000000044', 'e5000000-0000-4000-a000-000000000004', 'A personal USB drive', false, 40),
  ('e6000000-0000-4000-a000-000000000051', 'e5000000-0000-4000-a000-000000000005', 'Do not send it and report the request', true, 10),
  ('e6000000-0000-4000-a000-000000000052', 'e5000000-0000-4000-a000-000000000005', 'Send it if the email looks professional', false, 20),
  ('e6000000-0000-4000-a000-000000000053', 'e5000000-0000-4000-a000-000000000005', 'Send only the first page', false, 30),
  ('e6000000-0000-4000-a000-000000000061', 'e5000000-0000-4000-a000-000000000006', 'True', false, 10),
  ('e6000000-0000-4000-a000-000000000062', 'e5000000-0000-4000-a000-000000000006', 'False', true, 20);
