-- =============================================================================
-- Phase 8 — Certificates and reports
--
-- * certificates: issued automatically when a learner completes an assignment
--   that has certificates enabled. Each holds a snapshot of what it certifies
--   (holder, training, framework, organization, score, dates) so later renames
--   do not change an issued certificate, and an unguessable verification
--   reference (GRC-YYYY-XXXXX-XXXXX, 50 random bits).
-- * verify_certificate: the public check behind /verify. It returns only what
--   is needed to confirm authenticity — never the email, score or employee id.
-- * revoke_certificate: Org Admins can revoke with a reason; verification then
--   shows the certificate as revoked.
-- * report_training_rows: one row per learner assignment with the facts every
--   report needs. security_invoker, so RLS limits it exactly like the tables:
--   Org Admins see their organization, coordinators their departments.
-- =============================================================================

alter type public.notification_type add value if not exists 'certificate_issued';

create type public.certificate_status as enum ('valid', 'revoked');

create table public.certificates (
  id                   uuid primary key default gen_random_uuid(),
  organization_id      uuid not null references public.organizations (id) on delete cascade,
  user_assignment_id   uuid not null unique references public.user_assignments (id) on delete cascade,
  assignment_id        uuid not null references public.training_assignments (id) on delete cascade,
  member_id            uuid not null,
  user_id              uuid not null references public.users (id) on delete cascade,
  certificate_no       text not null unique check (certificate_no ~ '^GRC-[0-9]{4}-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$'),
  -- Snapshot of what the certificate states.
  holder_name          text not null check (length(holder_name) between 1 and 200),
  organization_name    text not null,
  training_title       text not null,
  framework_name       text,
  framework_version    text,
  module_titles        text[] not null default '{}',
  score_percent        numeric(5,2),
  pass_percentage      integer,
  completed_at         timestamptz not null,
  issued_at            timestamptz not null default now(),
  status               public.certificate_status not null default 'valid',
  revoked_at           timestamptz,
  revoked_by           uuid references public.users (id) on delete set null,
  revoke_reason        text check (revoke_reason is null or length(revoke_reason) between 5 and 500),
  constraint certificates_member_fkey foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade,
  constraint certificates_revocation check ((status = 'revoked') = (revoked_at is not null and revoke_reason is not null))
);
create index certificates_org_idx on public.certificates (organization_id, issued_at desc);
create index certificates_user_idx on public.certificates (user_id);
create index certificates_member_idx on public.certificates (member_id);

comment on table public.certificates is
  'Completion certificates. Issued only by private.issue_certificate; the stated facts are a snapshot taken at issue time.';

alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated;
grant select on public.certificates to authenticated;

create policy certificates_select on public.certificates for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    or member_id in (select private.coordinated_member_ids())
  );

-- -----------------------------------------------------------------------------
-- Issuing
-- -----------------------------------------------------------------------------

-- Random reference from a 32-symbol alphabet without 0/O/1/I (bytes mod 32: no bias).
create function private.new_certificate_no()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea;
  v_code text;
  v_no text;
begin
  loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for i in 0..9 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;
    v_no := 'GRC-' || to_char(now() at time zone 'utc', 'YYYY') || '-' || substr(v_code, 1, 5) || '-' || substr(v_code, 6, 5);
    exit when not exists (select 1 from public.certificates where certificate_no = v_no);
  end loop;
  return v_no;
end;
$$;

-- Issue the certificate for a completed learner assignment (idempotent).
create function private.issue_certificate(p_user_assignment uuid, p_notify boolean default true)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ua public.user_assignments;
  v_a public.training_assignments;
  v_id uuid;
  v_no text;
begin
  select * into v_ua from public.user_assignments where id = p_user_assignment;
  if v_ua.id is null or v_ua.status <> 'completed' then
    return null;
  end if;
  select * into v_a from public.training_assignments where id = v_ua.assignment_id;
  if not v_a.certificate_enabled then
    return null;
  end if;
  select id into v_id from public.certificates where user_assignment_id = v_ua.id;
  if v_id is not null then
    return v_id;
  end if;

  v_no := private.new_certificate_no();
  insert into public.certificates (
    organization_id, user_assignment_id, assignment_id, member_id, user_id, certificate_no,
    holder_name, organization_name, training_title, framework_name, framework_version, module_titles,
    score_percent, pass_percentage, completed_at)
  select
    v_ua.organization_id, v_ua.id, v_a.id, v_ua.member_id, v_ua.user_id, v_no,
    left(coalesce(nullif(btrim(u.full_name), ''), u.email), 200),
    o.name,
    v_a.title,
    f.name,
    (select string_agg(distinct fv.version_label, ', ')
       from public.assignment_modules am
       join public.training_modules tm on tm.id = am.module_id
       join public.framework_versions fv on fv.id = tm.framework_version_id
      where am.assignment_id = v_a.id and fv.framework_id = v_a.framework_id),
    coalesce((select array_agg(tm.title order by am.sort_order, tm.title)
                from public.assignment_modules am
                join public.training_modules tm on tm.id = am.module_id
               where am.assignment_id = v_a.id), '{}'),
    (select max(t.score_percent) from public.assessment_attempts t where t.user_assignment_id = v_ua.id and t.passed),
    case when private.assignment_has_assessment(v_a.id) then v_a.pass_percentage end,
    coalesce(v_ua.completed_at, now())
  from public.users u
  join public.organizations o on o.id = v_ua.organization_id
  left join public.frameworks f on f.id = v_a.framework_id
  where u.id = v_ua.user_id
  returning id into v_id;

  if p_notify then
    insert into public.notifications (organization_id, user_id, type, title, body, link)
    values (v_ua.organization_id, v_ua.user_id, 'certificate_issued',
            'Certificate issued: ' || left(v_a.title, 150),
            'Your certificate ' || v_no || ' is ready to download.',
            '/learn/certificates');
  end if;
  return v_id;
end;
$$;

create function private.on_user_assignment_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.issue_certificate(new.id);
  return null;
end;
$$;

create trigger user_assignments_issue_certificate
  after update of status on public.user_assignments
  for each row
  when (new.status = 'completed' and old.status is distinct from 'completed')
  execute function private.on_user_assignment_completed();

-- Turning certificates on later issues them for everyone who already completed.
create function private.on_certificates_enabled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.issue_certificate(ua.id)
  from public.user_assignments ua
  where ua.assignment_id = new.id and ua.status = 'completed';
  return null;
end;
$$;

create trigger training_assignments_issue_certificates
  after update of certificate_enabled on public.training_assignments
  for each row
  when (new.certificate_enabled and not old.certificate_enabled)
  execute function private.on_certificates_enabled();

revoke all on function private.new_certificate_no(), private.issue_certificate(uuid, boolean),
  private.on_user_assignment_completed(), private.on_certificates_enabled() from public, anon, authenticated;

-- Completions that happened before this migration (no notifications for these).
select private.issue_certificate(ua.id, false)
from public.user_assignments ua
join public.training_assignments a on a.id = ua.assignment_id
where ua.status = 'completed' and a.certificate_enabled;

-- -----------------------------------------------------------------------------
-- Verification (public) and revocation
-- -----------------------------------------------------------------------------

-- Accepts the reference with or without dashes/spaces, in any case. Returns no
-- rows for unknown references. Rate limiting is applied by the server action.
create function public.verify_certificate(p_reference text)
returns table (
  certificate_no text,
  holder_name text,
  training_title text,
  framework_name text,
  framework_version text,
  organization_name text,
  completed_at timestamptz,
  issued_at timestamptz,
  status public.certificate_status,
  revoked_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.certificate_no, c.holder_name, c.training_title, c.framework_name, c.framework_version,
         c.organization_name, c.completed_at, c.issued_at, c.status, c.revoked_at
  from public.certificates c
  where length(coalesce(p_reference, '')) <= 64
    and replace(c.certificate_no, '-', '') = upper(regexp_replace(coalesce(p_reference, ''), '[^A-Za-z0-9]', '', 'g'));
$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

create index certificates_reference_idx on public.certificates ((replace(certificate_no, '-', '')));

create function public.revoke_certificate(p_certificate uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.certificates;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into v_c from public.certificates where id = p_certificate;
  if v_c.id is null or not private.has_org_role(v_c.organization_id, array['org_admin']::public.member_role[]) then
    raise exception 'Certificate not found' using errcode = 'insufficient_privilege';
  end if;
  if v_c.status = 'revoked' then
    raise exception 'This certificate is already revoked' using errcode = 'check_violation';
  end if;
  if length(v_reason) < 5 or length(v_reason) > 500 then
    raise exception 'Give a reason of 5 to 500 characters' using errcode = 'check_violation';
  end if;
  update public.certificates
     set status = 'revoked', revoked_at = now(), revoked_by = (select auth.uid()), revoke_reason = v_reason
   where id = v_c.id;
end;
$$;
revoke all on function public.revoke_certificate(uuid, text) from public, anon;
grant execute on function public.revoke_certificate(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Reporting
-- -----------------------------------------------------------------------------

create view public.report_training_rows with (security_invoker = true) as
select
  ua.id as user_assignment_id,
  ua.organization_id,
  ua.assignment_id,
  a.title as assignment_title,
  a.assigned_on,
  a.due_on,
  a.framework_id,
  f.name as framework_name,
  m.department_id,
  d.name as department_name,
  ua.member_id,
  ua.user_id,
  coalesce(nullif(btrim(u.full_name), ''), u.email) as employee_name,
  u.email as employee_email,
  m.employee_code,
  public.effective_training_status(ua.status, a.due_on) as effective_status,
  ua.started_at,
  ua.completed_at,
  coalesce(r.attempts, 0) as attempts,
  r.best_score,
  c.certificate_no,
  c.status as certificate_status
from public.user_assignments ua
join public.training_assignments a on a.id = ua.assignment_id and a.status = 'active'
join public.organization_members m on m.id = ua.member_id and m.status <> 'inactive'
left join public.users u on u.id = ua.user_id
left join public.departments d on d.id = m.department_id
left join public.frameworks f on f.id = a.framework_id
left join public.assessment_results r on r.user_assignment_id = ua.id
left join public.certificates c on c.user_assignment_id = ua.id;

revoke all on public.report_training_rows from anon, authenticated;
grant select on public.report_training_rows to authenticated;
