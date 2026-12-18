-- =============================================================================
-- GRC Academy — Phase 3: framework library reference data
--
-- Platform reference data (NOT sample data): the initial framework catalogue.
-- Descriptions are original summaries written for this platform; they do not
-- reproduce text from the standards or regulations. The Super Admin should
-- review them and can edit, archive or add frameworks/versions in the app.
-- Training modules are authored in Phase 4.
-- =============================================================================

insert into public.framework_categories (id, name, description, sort_order) values
  ('f0000000-0000-4000-8000-000000000001', 'Information Security', 'Management systems and controls for protecting information.', 10),
  ('f0000000-0000-4000-8000-000000000002', 'Cybersecurity', 'Frameworks for managing cybersecurity risk.', 20),
  ('f0000000-0000-4000-8000-000000000003', 'Data Privacy & Protection', 'Laws and standards governing personal data.', 30),
  ('f0000000-0000-4000-8000-000000000004', 'AI Governance', 'Responsible development and use of artificial intelligence.', 40),
  ('f0000000-0000-4000-8000-000000000005', 'Business Continuity & Resilience', 'Preparing for, responding to and recovering from disruption.', 50),
  ('f0000000-0000-4000-8000-000000000006', 'Payment Security', 'Protection of payment card data.', 60),
  ('f0000000-0000-4000-8000-000000000007', 'Healthcare Compliance', 'Protection of health information.', 70),
  ('f0000000-0000-4000-8000-000000000008', 'Assurance & Attestation', 'Independent reporting on controls at service organizations.', 80);

-- Frameworks are inserted as draft, then published once their current version exists.
insert into public.frameworks (id, code, name, short_name, category_id, issuing_body, description) values
  ('f1000000-0000-4000-8000-000000000001', 'ISO27001', 'ISO/IEC 27001 Information Security Management Systems', 'ISO/IEC 27001',
   'f0000000-0000-4000-8000-000000000001', 'ISO/IEC',
   'International standard specifying requirements for establishing, implementing, maintaining and continually improving an information security management system (ISMS). Awareness training covers why information security matters, employee responsibilities, and everyday practices that support the organization''s ISMS.'),
  ('f1000000-0000-4000-8000-000000000002', 'ISO42001', 'ISO/IEC 42001 Artificial Intelligence Management Systems', 'ISO/IEC 42001',
   'f0000000-0000-4000-8000-000000000004', 'ISO/IEC',
   'International standard for an artificial intelligence management system (AIMS), helping organizations develop, provide or use AI systems responsibly. Awareness training covers responsible AI use, risks such as bias and data leakage, and employee obligations when working with AI tools.'),
  ('f1000000-0000-4000-8000-000000000003', 'DPDP2023', 'Digital Personal Data Protection Act, 2023 (India)', 'DPDP Act',
   'f0000000-0000-4000-8000-000000000003', 'Government of India',
   'Indian law governing the processing of digital personal data. Awareness training covers the rights of individuals (Data Principals), duties of organizations (Data Fiduciaries), consent, and how employees should handle personal data in day-to-day work.'),
  ('f1000000-0000-4000-8000-000000000004', 'GDPR', 'General Data Protection Regulation (EU)', 'GDPR',
   'f0000000-0000-4000-8000-000000000003', 'European Union',
   'European Union regulation on the protection of personal data. Awareness training covers data protection principles, lawful processing, individuals'' rights, personal data breaches, and practical data handling for employees.'),
  ('f1000000-0000-4000-8000-000000000005', 'HIPAA', 'Health Insurance Portability and Accountability Act (US)', 'HIPAA',
   'f0000000-0000-4000-8000-000000000007', 'U.S. Department of Health and Human Services',
   'United States law whose rules set standards for protecting individually identifiable health information. Awareness training covers protected health information (PHI), privacy and security safeguards, and reporting of incidents.'),
  ('f1000000-0000-4000-8000-000000000006', 'NISTCSF', 'NIST Cybersecurity Framework', 'NIST CSF',
   'f0000000-0000-4000-8000-000000000002', 'National Institute of Standards and Technology (NIST)',
   'Voluntary framework of outcomes for managing cybersecurity risk, organized around the functions Govern, Identify, Protect, Detect, Respond and Recover. Awareness training explains how everyday employee behaviour contributes to each function.'),
  ('f1000000-0000-4000-8000-000000000007', 'PCIDSS', 'Payment Card Industry Data Security Standard', 'PCI DSS',
   'f0000000-0000-4000-8000-000000000006', 'PCI Security Standards Council',
   'Security standard for organizations that store, process or transmit payment card data. Awareness training covers what cardholder data is, how it must be handled, and how to recognise and report suspicious activity.'),
  ('f1000000-0000-4000-8000-000000000008', 'SOC2', 'SOC 2 (Trust Services Criteria)', 'SOC 2',
   'f0000000-0000-4000-8000-000000000008', 'AICPA',
   'Attestation reporting framework for service organizations based on the Trust Services Criteria: security, availability, processing integrity, confidentiality and privacy. Awareness training covers how employees support the controls that auditors evaluate.'),
  ('f1000000-0000-4000-8000-000000000009', 'ISO22301', 'ISO 22301 Business Continuity Management Systems', 'ISO 22301',
   'f0000000-0000-4000-8000-000000000005', 'ISO',
   'International standard specifying requirements for a business continuity management system (BCMS). Awareness training covers continuity planning, employee roles during disruption, and incident communication.'),
  ('f1000000-0000-4000-8000-000000000010', 'ISO27701', 'ISO/IEC 27701 Privacy Information Management Systems', 'ISO/IEC 27701',
   'f0000000-0000-4000-8000-000000000003', 'ISO/IEC',
   'International standard for a privacy information management system (PIMS) covering the processing of personally identifiable information (PII). Awareness training covers PII handling, privacy by design and the responsibilities of PII controllers and processors.');

-- Versions. Dates are publication / enactment dates; review before relying on them.
insert into public.framework_versions (framework_id, version_label, published_on, notes, status, is_current) values
  ('f1000000-0000-4000-8000-000000000001', '2022', '2022-10-25', 'Third edition.', 'published', true),
  ('f1000000-0000-4000-8000-000000000002', '2023', '2023-12-18', 'First edition.', 'published', true),
  ('f1000000-0000-4000-8000-000000000003', '2023', '2023-08-11', 'Act as enacted. Implementing rules are notified separately.', 'published', true),
  ('f1000000-0000-4000-8000-000000000004', 'Regulation (EU) 2016/679', '2016-04-27', 'Applies from 25 May 2018.', 'published', true),
  ('f1000000-0000-4000-8000-000000000005', '1996 (as amended)', '1996-08-21', 'Includes the Privacy, Security and Breach Notification Rules as amended.', 'published', true),
  ('f1000000-0000-4000-8000-000000000006', '2.0', '2024-02-26', null, 'published', true),
  ('f1000000-0000-4000-8000-000000000007', '4.0.1', '2024-06-11', 'Limited revision of version 4.0.', 'published', true),
  ('f1000000-0000-4000-8000-000000000008', '2017 TSC (revised points of focus 2022)', null, null, 'published', true),
  ('f1000000-0000-4000-8000-000000000009', '2019', '2019-10-30', 'Second edition.', 'published', true),
  ('f1000000-0000-4000-8000-000000000010', '2019', '2019-08-06', 'First edition, an extension to ISO/IEC 27001 and 27002.', 'published', true),
  ('f1000000-0000-4000-8000-000000000010', '2025', null, 'Newer edition. Verify publication details before publishing this version and making it current.', 'draft', false);

update public.frameworks set status = 'published' where id::text like 'f1000000-%';
