-- =============================================================================
-- GRC Academy — Phase 4: training content
-- Lessons (structured blocks), assets in private storage, organization-specific
-- modules and policies, and a logged review → publish workflow.
--
-- Review model
--   * A module and everything in it (lessons, files) is one reviewable unit.
--   * Content is editable only while the module is a DRAFT. Submitting freezes
--     it; the reviewer approves (publish) or requests changes (back to draft,
--     comment required). Published/archived content is read-only.
--   * Status changes go only through public.review_module(), which writes an
--     append-only content_reviews record for every transition.
--   * AI-assisted modules can be approved only with an explicit attestation
--     that a person reviewed them.
-- =============================================================================

create type public.module_type as enum ('course', 'policy');
create type public.asset_kind as enum ('pdf', 'presentation', 'document', 'video', 'image');
create type public.review_action as enum ('submitted', 'approved', 'changes_requested', 'archived', 'restored');

alter table public.training_modules
  add column module_type public.module_type not null default 'course',
  add column ai_assisted boolean not null default false;

-- -----------------------------------------------------------------------------
-- training_lessons
-- -----------------------------------------------------------------------------
-- Lesson bodies are arrays of typed blocks rendered by an allow-list renderer
-- (no HTML is ever stored or rendered).
create function private.valid_lesson_body(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) <= 60
     and coalesce((
       select bool_and(
         jsonb_typeof(b) = 'object'
         and b ->> 'type' in ('heading', 'paragraph', 'list', 'example', 'scenario', 'takeaways', 'note', 'asset')
       )
       from jsonb_array_elements(p) as b
     ), true);
$$;

create table public.training_lessons (
  id               uuid primary key default gen_random_uuid(),
  module_id        uuid not null references public.training_modules (id) on delete cascade,
  organization_id  uuid references public.organizations (id) on delete cascade, -- copied from the module (RLS)
  title            text not null check (char_length(title) between 3 and 150 and title !~ '[<>[:cntrl:]]'),
  body             jsonb not null default '[]'::jsonb
                   check (private.valid_lesson_body(body) and pg_column_size(body) <= 200000),
  min_seconds      integer not null default 60 check (min_seconds between 0 and 3600),
  sort_order       integer not null default 0,
  created_by       uuid references public.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint training_lessons_module_id_key unique (module_id, id)
);
create index training_lessons_module_idx on public.training_lessons (module_id, sort_order);
create index training_lessons_org_idx on public.training_lessons (organization_id);
create trigger training_lessons_set_updated_at before update on public.training_lessons
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- training_assets — files in the private "training-content" bucket
-- -----------------------------------------------------------------------------
create table public.training_assets (
  id               uuid primary key default gen_random_uuid(),
  lesson_id        uuid not null,
  module_id        uuid not null,
  organization_id  uuid references public.organizations (id) on delete cascade,
  kind             public.asset_kind not null,
  file_name        text not null check (char_length(file_name) between 1 and 200 and file_name !~ '[<>/\\[:cntrl:]]'),
  storage_path     text not null unique check (storage_path ~ '^(platform|[0-9a-f-]{36})/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]{2,5}$'),
  mime_type        text not null check (char_length(mime_type) <= 100),
  size_bytes       bigint not null check (size_bytes > 0),
  uploaded_by      uuid references public.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint training_assets_lesson_fkey foreign key (module_id, lesson_id)
    references public.training_lessons (module_id, id) on delete cascade
);
create index training_assets_lesson_idx on public.training_assets (lesson_id);
create index training_assets_org_idx on public.training_assets (organization_id);

-- -----------------------------------------------------------------------------
-- content_reviews — append-only review history
-- -----------------------------------------------------------------------------
create table public.content_reviews (
  id               bigint generated always as identity primary key,
  module_id        uuid not null references public.training_modules (id) on delete cascade,
  organization_id  uuid references public.organizations (id) on delete cascade,
  action           public.review_action not null,
  from_status      public.content_status not null,
  to_status        public.content_status not null,
  comment          text check (char_length(comment) <= 1000 and comment !~ '[<>]'),
  ai_attested      boolean not null default false,
  actor_user_id    uuid references public.users (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index content_reviews_module_idx on public.content_reviews (module_id, created_at desc);

-- =============================================================================
-- Rules
-- =============================================================================

-- Modules: replace the Phase 3 rules. Content fields are editable only in draft;
-- org modules may link only to a published framework version.
create or replace function private.training_modules_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.organization_id is distinct from old.organization_id) then
    raise exception 'organization_id cannot be changed' using errcode = 'check_violation';
  end if;
  if (select auth.uid()) is not null then
    if new.status = 'published' and (tg_op = 'INSERT' or old.status not in ('in_review', 'published')) then
      raise exception 'Submit the module for review before publishing it' using errcode = 'check_violation';
    end if;
    if tg_op = 'INSERT' and new.status <> 'draft' then
      raise exception 'New modules start as drafts' using errcode = 'check_violation';
    end if;
    if tg_op = 'UPDATE' and old.status <> 'draft' and (
         new.title is distinct from old.title or new.summary is distinct from old.summary
      or new.learning_objectives is distinct from old.learning_objectives
      or new.estimated_minutes is distinct from old.estimated_minutes
      or new.module_type is distinct from old.module_type
      or new.ai_assisted is distinct from old.ai_assisted
      or new.framework_version_id is distinct from old.framework_version_id
    ) then
      raise exception 'Only draft modules can be edited. Return the module to draft to revise it' using errcode = 'check_violation';
    end if;
  end if;
  if new.organization_id is not null and new.framework_version_id is not null
     and (tg_op = 'INSERT' or new.framework_version_id is distinct from old.framework_version_id)
     and not exists (
       select 1 from public.framework_versions v join public.frameworks f on f.id = v.framework_id
       where v.id = new.framework_version_id and v.status = 'published' and f.status = 'published'
     ) then
    raise exception 'Organization modules can only link to a published framework version' using errcode = 'check_violation';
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

-- Lessons and assets: inherit the module's organization; editable only while
-- the module is a draft (signed-in users; seeds and migrations are exempt).
create function private.module_content_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module_id uuid;
  v_module    public.training_modules;
begin
  if tg_table_name = 'training_assets' and tg_op = 'INSERT' then
    -- module_id always follows the lesson
    select l.module_id into new.module_id from public.training_lessons l where l.id = new.lesson_id;
  end if;
  v_module_id := case when tg_op = 'DELETE' then old.module_id else new.module_id end;
  select * into v_module from public.training_modules where id = v_module_id;

  -- Cascade from a deleted module: nothing left to check.
  if v_module.id is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if (select auth.uid()) is not null and v_module.status <> 'draft' then
    raise exception 'Only draft modules can be edited. Return the module to draft to revise it' using errcode = 'check_violation';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.module_id is distinct from old.module_id then
    raise exception 'A lesson cannot be moved to another module' using errcode = 'check_violation';
  end if;
  new.organization_id := v_module.organization_id;

  -- Files must live under their own module's folder: {org|platform}/{module}/{lesson}/{uuid}.{ext}
  -- (nested: PL/pgSQL resolves every field of an expression, and lessons have no storage_path)
  if tg_table_name = 'training_assets' then
    if split_part(new.storage_path, '/', 1) <> coalesce(v_module.organization_id::text, 'platform')
       or split_part(new.storage_path, '/', 2) <> new.module_id::text
       or split_part(new.storage_path, '/', 3) <> new.lesson_id::text then
      raise exception 'Invalid storage path' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
create trigger training_lessons_rules before insert or update or delete on public.training_lessons
  for each row execute function private.module_content_rules();
create trigger training_assets_rules before insert or delete on public.training_assets
  for each row execute function private.module_content_rules();

-- =============================================================================
-- RPCs
-- =============================================================================

-- The only way to change a module's status. Logs every transition.
create function public.review_module(p_module uuid, p_action public.review_action, p_comment text default null, p_ai_attested boolean default false)
returns public.content_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mod  public.training_modules;
  v_to   public.content_status;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  select * into v_mod from public.training_modules where id = p_module for update;
  if v_mod.id is null or not private.can_manage_module(v_mod.organization_id) then
    raise exception 'Module not found' using errcode = 'insufficient_privilege';
  end if;

  v_to := case
    when p_action = 'submitted'         and v_mod.status = 'draft'     then 'in_review'
    when p_action = 'approved'          and v_mod.status = 'in_review' then 'published'
    when p_action = 'changes_requested' and v_mod.status = 'in_review' then 'draft'
    when p_action = 'archived'          and v_mod.status = 'published' then 'archived'
    when p_action = 'restored'          and v_mod.status = 'archived'  then 'draft'
  end::public.content_status;
  if v_to is null then
    raise exception 'This action is not available for a % module', replace(v_mod.status::text, '_', ' ') using errcode = 'check_violation';
  end if;

  if p_action = 'submitted' and not exists (select 1 from public.training_lessons where module_id = p_module) then
    raise exception 'Add at least one lesson before submitting the module for review' using errcode = 'check_violation';
  end if;
  if p_action = 'changes_requested' and v_comment is null then
    raise exception 'Explain the changes needed in a comment' using errcode = 'check_violation';
  end if;
  if p_action = 'approved' and v_mod.ai_assisted and not coalesce(p_ai_attested, false) then
    raise exception 'Confirm that the AI-assisted content was reviewed by a person before approving it' using errcode = 'check_violation';
  end if;
  if v_comment is not null and (char_length(v_comment) > 1000 or v_comment ~ '[<>]') then
    raise exception 'Comments must be at most 1000 characters and must not contain < or >' using errcode = 'check_violation';
  end if;

  update public.training_modules set status = v_to where id = p_module;
  insert into public.content_reviews (module_id, organization_id, action, from_status, to_status, comment, ai_attested, actor_user_id)
  values (p_module, v_mod.organization_id, p_action, v_mod.status, v_to, v_comment,
          p_action = 'approved' and coalesce(p_ai_attested, false), (select auth.uid()));
  return v_to;
end;
$$;
revoke all on function public.review_module(uuid, public.review_action, text, boolean) from public, anon;
grant execute on function public.review_module(uuid, public.review_action, text, boolean) to authenticated;

-- Move a lesson up or down within its module (draft modules only — enforced by the lesson trigger).
create function public.move_training_lesson(p_lesson uuid, p_direction text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_les   public.training_lessons;
  v_other public.training_lessons;
begin
  if p_direction not in ('up', 'down') then
    raise exception 'Invalid direction' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_les from public.training_lessons where id = p_lesson;
  if v_les.id is null or not private.can_manage_module(v_les.organization_id) then
    raise exception 'Lesson not found' using errcode = 'insufficient_privilege';
  end if;

  select * into v_other
  from public.training_lessons l
  where l.module_id = v_les.module_id and l.id <> v_les.id
    and case when p_direction = 'up'
             then (l.sort_order, l.id) < (v_les.sort_order, v_les.id)
             else (l.sort_order, l.id) > (v_les.sort_order, v_les.id) end
  order by
    case when p_direction = 'up' then l.sort_order end desc,
    case when p_direction = 'up' then l.id end desc,
    case when p_direction = 'down' then l.sort_order end asc,
    case when p_direction = 'down' then l.id end asc
  limit 1;
  if v_other.id is null then
    return;
  end if;

  update public.training_lessons set sort_order = v_other.sort_order where id = v_les.id;
  update public.training_lessons
    set sort_order = case when v_other.sort_order = v_les.sort_order
                          then v_les.sort_order + case when p_direction = 'up' then 1 else -1 end
                          else v_les.sort_order end
    where id = v_other.id;
end;
$$;
revoke all on function public.move_training_lesson(uuid, text) from public, anon;
grant execute on function public.move_training_lesson(uuid, text) to authenticated;

-- =============================================================================
-- Privileges
-- =============================================================================
-- Module status now changes only through review_module().
revoke update on public.training_modules from authenticated;
grant update (title, summary, learning_objectives, estimated_minutes, sort_order, module_type, ai_assisted, framework_version_id)
  on public.training_modules to authenticated;

revoke all on public.training_lessons, public.training_assets, public.content_reviews from anon, authenticated;
grant select, insert, delete on public.training_lessons to authenticated;
grant update (title, body, min_seconds, sort_order) on public.training_lessons to authenticated;
grant select, insert, delete on public.training_assets to authenticated;
grant select on public.content_reviews to authenticated;

-- =============================================================================
-- Row-Level Security
-- =============================================================================
alter table public.training_lessons enable row level security;
alter table public.training_assets enable row level security;
alter table public.content_reviews enable row level security;

-- A lesson is visible exactly when its module is visible to the caller
-- (the subquery runs under training_modules' own RLS).
create policy training_lessons_select on public.training_lessons for select to authenticated
  using (exists (select 1 from public.training_modules m where m.id = module_id));
create policy training_lessons_insert on public.training_lessons for insert to authenticated
  with check (
    exists (select 1 from public.training_modules m where m.id = module_id and private.can_manage_module(m.organization_id))
  );
create policy training_lessons_update on public.training_lessons for update to authenticated
  using (private.can_manage_module(organization_id))
  with check (private.can_manage_module(organization_id));
create policy training_lessons_delete on public.training_lessons for delete to authenticated
  using (private.can_manage_module(organization_id));

create policy training_assets_select on public.training_assets for select to authenticated
  using (exists (select 1 from public.training_lessons l where l.id = lesson_id));
create policy training_assets_insert on public.training_assets for insert to authenticated
  with check (
    exists (select 1 from public.training_modules m
            join public.training_lessons l on l.module_id = m.id
            where l.id = lesson_id and private.can_manage_module(m.organization_id))
  );
create policy training_assets_delete on public.training_assets for delete to authenticated
  using (private.can_manage_module(organization_id));

create policy content_reviews_select on public.content_reviews for select to authenticated
  using (private.can_manage_module(organization_id) or (select private.is_super_admin()));

-- =============================================================================
-- Storage: private bucket. No storage.objects policies are granted to users:
-- uploads use short-lived signed upload URLs and downloads short-lived signed
-- URLs, both issued by the server only after an authorization check.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'training-content', 'training-content', false, 209715200,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'video/mp4', 'video/webm',
    'image/png', 'image/jpeg', 'image/webp'
  ]
)
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
