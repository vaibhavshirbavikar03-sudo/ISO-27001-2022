-- =============================================================================
-- GRC Academy — Phase 3: framework library
-- framework_categories, frameworks, framework_versions, training_modules,
-- organization_frameworks; publishing rules; RLS.
--
-- Content model
--   * Framework metadata and module outlines are DATA, managed by the Super
--     Admin — nothing about a framework is hard-coded in the application.
--   * Platform content has organization_id IS NULL. Organization-specific
--     modules (organization_id set) are authored by Org Admins (UI in Phase 4).
--   * Lifecycle: draft → (in_review) → published → archived. Only published
--     content is visible outside the platform administrators.
-- =============================================================================

create type public.content_status as enum ('draft', 'in_review', 'published', 'archived');

-- -----------------------------------------------------------------------------
-- framework_categories
-- -----------------------------------------------------------------------------
create table public.framework_categories (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 80 and name !~ '[<>[:cntrl:]]'),
  description  text check (char_length(description) <= 300 and description !~ '[<>[:cntrl:]]'),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index framework_categories_name_key on public.framework_categories (lower(name));
create trigger framework_categories_set_updated_at before update on public.framework_categories
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- frameworks
-- -----------------------------------------------------------------------------
create table public.frameworks (
  id            uuid primary key default gen_random_uuid(),
  code          text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  name          text not null check (char_length(name) between 2 and 150 and name !~ '[<>[:cntrl:]]'),
  short_name    text not null check (char_length(short_name) between 2 and 40 and short_name !~ '[<>[:cntrl:]]'),
  category_id   uuid not null references public.framework_categories (id) on delete restrict,
  issuing_body  text check (char_length(issuing_body) <= 150 and issuing_body !~ '[<>[:cntrl:]]'),
  description   text not null default '' check (char_length(description) <= 2000 and description !~ '[<>]'),
  status        public.content_status not null default 'draft',
  published_at  timestamptz,
  created_by    uuid references public.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint frameworks_status_check check (status <> 'in_review')
);
create unique index frameworks_code_key on public.frameworks (code);
create index frameworks_category_idx on public.frameworks (category_id);
create index frameworks_status_idx on public.frameworks (status);
create trigger frameworks_set_updated_at before update on public.frameworks
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- framework_versions
-- -----------------------------------------------------------------------------
create table public.framework_versions (
  id             uuid primary key default gen_random_uuid(),
  framework_id   uuid not null references public.frameworks (id) on delete cascade,
  version_label  text not null check (char_length(version_label) between 1 and 60 and version_label !~ '[<>[:cntrl:]]'),
  published_on   date,
  notes          text check (char_length(notes) <= 1000 and notes !~ '[<>]'),
  status         public.content_status not null default 'draft',
  is_current     boolean not null default false,
  published_at   timestamptz,
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint framework_versions_status_check check (status <> 'in_review'),
  constraint framework_versions_current_published check (not is_current or status = 'published'),
  constraint framework_versions_framework_id_key unique (framework_id, id)
);
create unique index framework_versions_label_key on public.framework_versions (framework_id, lower(version_label));
create unique index framework_versions_one_current on public.framework_versions (framework_id) where is_current;
create trigger framework_versions_set_updated_at before update on public.framework_versions
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- training_modules (lessons, assets and questions attach in Phases 4 and 7)
-- -----------------------------------------------------------------------------
create table public.training_modules (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid references public.organizations (id) on delete cascade,
  framework_version_id  uuid references public.framework_versions (id) on delete restrict,
  title                 text not null check (char_length(title) between 3 and 150 and title !~ '[<>[:cntrl:]]'),
  summary               text not null default '' check (char_length(summary) <= 1000 and summary !~ '[<>]'),
  learning_objectives   text[] not null default '{}'
                        check (cardinality(learning_objectives) <= 12),
  estimated_minutes     integer check (estimated_minutes between 1 and 600),
  sort_order            integer not null default 0,
  status                public.content_status not null default 'draft',
  published_at          timestamptz,
  published_by          uuid references public.users (id) on delete set null,
  created_by            uuid references public.users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  -- Platform modules always belong to a framework version.
  constraint training_modules_platform_needs_version check (organization_id is not null or framework_version_id is not null)
);
create index training_modules_version_idx on public.training_modules (framework_version_id, sort_order);
create index training_modules_org_idx on public.training_modules (organization_id);
create trigger training_modules_set_updated_at before update on public.training_modules
  for each row execute function private.set_updated_at();

-- Each learning objective: 3–300 characters, no markup.
create function private.valid_objectives(p text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(char_length(o) between 3 and 300 and o !~ '[<>[:cntrl:]]'), true)
  from unnest(p) as o;
$$;
alter table public.training_modules
  add constraint training_modules_objectives_valid check (private.valid_objectives(learning_objectives));

-- -----------------------------------------------------------------------------
-- organization_frameworks — frameworks an organization has selected
-- -----------------------------------------------------------------------------
create table public.organization_frameworks (
  organization_id       uuid not null references public.organizations (id) on delete cascade,
  framework_id          uuid not null references public.frameworks (id) on delete restrict,
  framework_version_id  uuid not null,
  selected_by           uuid references public.users (id) on delete set null,
  selected_at           timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  primary key (organization_id, framework_id),
  -- The selected version must belong to the selected framework.
  constraint organization_frameworks_version_fkey
    foreign key (framework_id, framework_version_id)
    references public.framework_versions (framework_id, id) on delete restrict
);
create index organization_frameworks_framework_idx on public.organization_frameworks (framework_id);
create trigger organization_frameworks_set_updated_at before update on public.organization_frameworks
  for each row execute function private.set_updated_at();

-- =============================================================================
-- Publishing rules (triggers)
-- =============================================================================

-- Frameworks: publishing requires a published current version; stamp published_at.
create function private.frameworks_publish_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if tg_op = 'INSERT' or not exists (
      select 1 from public.framework_versions v where v.framework_id = new.id and v.is_current
    ) then
      raise exception 'Publish a version and mark it current before publishing the framework'
        using errcode = 'check_violation';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end;
$$;
create trigger frameworks_publish_rules before insert or update of status on public.frameworks
  for each row execute function private.frameworks_publish_rules();

-- Versions: stamp published_at; a single current version per framework;
-- the current version of a published framework cannot be unpublished.
create function private.framework_versions_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := coalesce(new.published_at, now());
  end if;

  if tg_op = 'UPDATE' and old.is_current and (not new.is_current or new.status <> 'published')
     -- Skip when this row is being demoted because another version became current.
     and coalesce(current_setting('grc.switching_current', true), '') <> new.framework_id::text then
    if exists (select 1 from public.frameworks f where f.id = new.framework_id and f.status = 'published') then
      raise exception 'Mark another published version as current before changing the current version of a published framework'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.is_current and (tg_op = 'INSERT' or not old.is_current) then
    perform set_config('grc.switching_current', new.framework_id::text, true);
    update public.framework_versions
    set is_current = false
    where framework_id = new.framework_id and id <> new.id and is_current;
    perform set_config('grc.switching_current', '', true);
  end if;
  return new;
end;
$$;
create trigger framework_versions_rules before insert or update on public.framework_versions
  for each row execute function private.framework_versions_rules();

-- Modules: stamp published metadata; cannot publish under an archived version.
create function private.training_modules_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.organization_id is distinct from old.organization_id) then
    raise exception 'organization_id cannot be changed' using errcode = 'check_violation';
  end if;
  -- Review gate: content goes live only through review. A signed-in user
  -- publishes only from in_review; published/archived content is read-only
  -- (restore it to draft to revise it). Seeds/migrations (no user) are exempt.
  if (select auth.uid()) is not null then
    if new.status = 'published' and (tg_op = 'INSERT' or old.status not in ('in_review', 'published')) then
      raise exception 'Submit the module for review before publishing it' using errcode = 'check_violation';
    end if;
    if tg_op = 'UPDATE' and old.status in ('published', 'archived') and (
         new.title is distinct from old.title or new.summary is distinct from old.summary
      or new.learning_objectives is distinct from old.learning_objectives
      or new.estimated_minutes is distinct from old.estimated_minutes
    ) then
      raise exception 'Published or archived modules cannot be edited. Restore the module to draft to revise it' using errcode = 'check_violation';
    end if;
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if new.framework_version_id is not null and exists (
      select 1 from public.framework_versions v where v.id = new.framework_version_id and v.status = 'archived'
    ) then
      raise exception 'Modules of an archived version cannot be published' using errcode = 'check_violation';
    end if;
    new.published_at := now();
    new.published_by := (select auth.uid());
  end if;
  return new;
end;
$$;
create trigger training_modules_rules before insert or update on public.training_modules
  for each row execute function private.training_modules_rules();

-- Organizations may only select published frameworks at a published version.
create function private.organization_frameworks_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.frameworks f
    join public.framework_versions v on v.framework_id = f.id
    where f.id = new.framework_id and v.id = new.framework_version_id
      and f.status = 'published' and v.status = 'published'
  ) then
    raise exception 'Only published frameworks and versions can be selected' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger organization_frameworks_rules before insert or update of framework_id, framework_version_id
  on public.organization_frameworks
  for each row execute function private.organization_frameworks_rules();

-- =============================================================================
-- Helper + RPC
-- =============================================================================

-- Can the caller manage this module? (platform → super admin; org → its org admin)
create function private.can_manage_module(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_org is null then private.is_super_admin()
    else private.has_org_role(p_org, array['org_admin']::public.member_role[])
  end;
$$;
revoke all on function private.can_manage_module(uuid) from public;
grant execute on function private.can_manage_module(uuid) to authenticated, service_role;

-- Move a module up or down within its version / organization list (atomic swap).
create function public.move_training_module(p_module uuid, p_direction text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mod   public.training_modules;
  v_other public.training_modules;
begin
  if p_direction not in ('up', 'down') then
    raise exception 'Invalid direction' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_mod from public.training_modules where id = p_module;
  if v_mod.id is null or not private.can_manage_module(v_mod.organization_id) then
    raise exception 'Module not found' using errcode = 'insufficient_privilege';
  end if;

  select * into v_other
  from public.training_modules m
  where m.organization_id is not distinct from v_mod.organization_id
    and m.framework_version_id is not distinct from v_mod.framework_version_id
    and m.id <> v_mod.id
    and case when p_direction = 'up'
             then (m.sort_order, m.id) < (v_mod.sort_order, v_mod.id)
             else (m.sort_order, m.id) > (v_mod.sort_order, v_mod.id) end
  order by
    case when p_direction = 'up' then m.sort_order end desc,
    case when p_direction = 'up' then m.id end desc,
    case when p_direction = 'down' then m.sort_order end asc,
    case when p_direction = 'down' then m.id end asc
  limit 1;

  if v_other.id is null then
    return; -- already first/last
  end if;

  -- Swap; if orders tie, separate them so the move is visible.
  update public.training_modules set sort_order = v_other.sort_order where id = v_mod.id;
  update public.training_modules
    set sort_order = case when v_other.sort_order = v_mod.sort_order
                          then v_mod.sort_order + case when p_direction = 'up' then 1 else -1 end
                          else v_mod.sort_order end
    where id = v_other.id;
end;
$$;
revoke all on function public.move_training_module(uuid, text) from public, anon;
grant execute on function public.move_training_module(uuid, text) to authenticated;

-- =============================================================================
-- Privileges
-- =============================================================================
revoke all on public.framework_categories, public.frameworks, public.framework_versions,
              public.training_modules, public.organization_frameworks
  from anon, authenticated;

grant select, insert, delete on public.framework_categories to authenticated;
grant update (name, description, sort_order) on public.framework_categories to authenticated;

grant select, insert on public.frameworks to authenticated;
grant update (name, short_name, category_id, issuing_body, description, status) on public.frameworks to authenticated;

grant select, insert on public.framework_versions to authenticated;
grant update (version_label, published_on, notes, status, is_current) on public.framework_versions to authenticated;

grant select, insert, delete on public.training_modules to authenticated;
grant update (title, summary, learning_objectives, estimated_minutes, sort_order, status) on public.training_modules to authenticated;

grant select, insert, delete on public.organization_frameworks to authenticated;
grant update (framework_version_id) on public.organization_frameworks to authenticated;

-- =============================================================================
-- Row-Level Security
-- =============================================================================
alter table public.framework_categories enable row level security;
alter table public.frameworks enable row level security;
alter table public.framework_versions enable row level security;
alter table public.training_modules enable row level security;
alter table public.organization_frameworks enable row level security;

-- Categories: readable by any signed-in user; managed by the Super Admin.
create policy framework_categories_select on public.framework_categories for select to authenticated using (true);
create policy framework_categories_insert on public.framework_categories for insert to authenticated
  with check ((select private.is_super_admin()));
create policy framework_categories_update on public.framework_categories for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy framework_categories_delete on public.framework_categories for delete to authenticated
  using ((select private.is_super_admin()));

-- Frameworks: published ones are visible to members of active organizations.
create policy frameworks_select on public.frameworks for select to authenticated
  using (
    (select private.is_super_admin())
    or (status = 'published' and exists (select 1 from private.active_org_ids()))
  );
create policy frameworks_insert on public.frameworks for insert to authenticated
  with check ((select private.is_super_admin()));
create policy frameworks_update on public.frameworks for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));

-- Versions: published versions of published frameworks.
create policy framework_versions_select on public.framework_versions for select to authenticated
  using (
    (select private.is_super_admin())
    or (
      status = 'published'
      and exists (select 1 from private.active_org_ids())
      and exists (select 1 from public.frameworks f where f.id = framework_id and f.status = 'published')
    )
  );
create policy framework_versions_insert on public.framework_versions for insert to authenticated
  with check ((select private.is_super_admin()));
create policy framework_versions_update on public.framework_versions for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));

-- Modules.
create policy training_modules_select on public.training_modules for select to authenticated
  using (
    -- platform content
    (organization_id is null and (
      (select private.is_super_admin())
      or (
        status = 'published'
        and exists (select 1 from private.active_org_ids())
        and exists (
          select 1 from public.framework_versions v
          join public.frameworks f on f.id = v.framework_id
          where v.id = framework_version_id and v.status = 'published' and f.status = 'published'
        )
      )
    ))
    -- organization content
    or (organization_id is not null and (
      private.has_org_role(organization_id, array['org_admin']::public.member_role[])
      or (status = 'published' and organization_id in (select private.active_org_ids()))
      or (select private.is_super_admin())
    ))
  );
create policy training_modules_insert on public.training_modules for insert to authenticated
  with check (private.can_manage_module(organization_id));
create policy training_modules_update on public.training_modules for update to authenticated
  using (private.can_manage_module(organization_id))
  with check (private.can_manage_module(organization_id));
create policy training_modules_delete on public.training_modules for delete to authenticated
  using (status = 'draft' and private.can_manage_module(organization_id));

-- Organization framework selection.
create policy organization_frameworks_select on public.organization_frameworks for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id in (select private.active_org_ids())
  );
create policy organization_frameworks_insert on public.organization_frameworks for insert to authenticated
  with check (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));
create policy organization_frameworks_update on public.organization_frameworks for update to authenticated
  using (private.has_org_role(organization_id, array['org_admin']::public.member_role[]))
  with check (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));
create policy organization_frameworks_delete on public.organization_frameworks for delete to authenticated
  using (private.has_org_role(organization_id, array['org_admin']::public.member_role[]));
