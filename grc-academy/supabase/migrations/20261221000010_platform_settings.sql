-- =============================================================================
-- Phase 9 — Application settings (Super Admin)
--
-- One row of platform-wide configuration, read by the app on each request and
-- changed only by Super Admins through update_platform_settings():
--   * registration_open       — self-service organization registration on/off
--                               (also enforced in register_organization)
--   * support_email           — contact shown on account-status and sign-in help
--   * default_pass_percentage, default_max_attempts, default_due_days
--                             — defaults pre-filled on new training assignments
--   * platform_notice         — short banner shown to every signed-in user
-- =============================================================================

create table public.platform_settings (
  id                       boolean primary key default true check (id),
  registration_open        boolean not null default true,
  support_email            text check (support_email is null or (char_length(support_email) <= 254 and support_email ~* '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$')),
  default_pass_percentage  integer not null default 70 check (default_pass_percentage between 1 and 100),
  default_max_attempts     integer not null default 3 check (default_max_attempts between 1 and 10),
  default_due_days         integer not null default 30 check (default_due_days between 1 and 365),
  platform_notice          text check (platform_notice is null or (char_length(platform_notice) between 1 and 300 and platform_notice !~ '[<>]')),
  updated_at               timestamptz not null default now(),
  updated_by               uuid references public.users (id) on delete set null
);
comment on table public.platform_settings is 'Single row of application configuration, edited by Super Admins.';

insert into public.platform_settings (id) values (true);

create trigger platform_settings_updated_at
  before update on public.platform_settings
  for each row execute function private.set_updated_at();

alter table public.platform_settings enable row level security;

-- Readable by everyone who uses the app; the public fields are also needed on
-- the registration and sign-in screens before a session exists.
create policy platform_settings_select on public.platform_settings
  for select to anon, authenticated using (true);

revoke all on public.platform_settings from anon, authenticated;
grant select (registration_open, support_email) on public.platform_settings to anon;
grant select on public.platform_settings to authenticated;

-- -----------------------------------------------------------------------------
-- Super Admin update
-- -----------------------------------------------------------------------------
create function public.update_platform_settings(
  p_registration_open boolean,
  p_support_email text,
  p_default_pass_percentage integer,
  p_default_max_attempts integer,
  p_default_due_days integer,
  p_platform_notice text
)
returns public.platform_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.platform_settings;
begin
  if not private.is_super_admin() then
    raise exception 'Only platform administrators can change settings' using errcode = '42501';
  end if;

  update public.platform_settings
     set registration_open = coalesce(p_registration_open, true),
         support_email = nullif(trim(p_support_email), ''),
         default_pass_percentage = p_default_pass_percentage,
         default_max_attempts = p_default_max_attempts,
         default_due_days = p_default_due_days,
         platform_notice = nullif(trim(p_platform_notice), ''),
         updated_by = (select auth.uid())
   where id
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.update_platform_settings(boolean, text, integer, integer, integer, text) from public, anon;
grant execute on function public.update_platform_settings(boolean, text, integer, integer, integer, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Registration respects the switch (the server action checks it too).
-- -----------------------------------------------------------------------------
create or replace function public.register_organization(
  p_user_id uuid,
  p_name text,
  p_industry text,
  p_size_band text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_slug text;
  v_org  uuid;
begin
  if not (select s.registration_open from public.platform_settings s where s.id) then
    raise exception 'Organization registration is closed' using errcode = '42501';
  end if;

  if exists (select 1 from public.organization_members where user_id = p_user_id) then
    raise exception 'User already belongs to an organization' using errcode = 'unique_violation';
  end if;

  v_base := trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g'));
  if v_base = '' then v_base := 'org'; end if;
  v_base := left(v_base, 60);
  v_slug := v_base;
  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 6);
  end loop;

  insert into public.organizations (name, slug, industry, size_band)
  values (trim(p_name), v_slug, p_industry, p_size_band)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role, status, joined_at)
  values (v_org, p_user_id, 'org_admin', 'active', now());

  return v_org;
end;
$$;
