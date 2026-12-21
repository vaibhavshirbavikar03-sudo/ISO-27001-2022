-- Phase 9: guard against stranding learners.
--
-- Learners can open a module only while the module, its framework version and
-- its framework are published (see the training_modules_select policy). Any of
-- them leaving "published" while an active assignment still has unfinished
-- learners would leave those learners unable to complete their training (known
-- limitation in Phase 6). This trigger refuses that change. Cancel the assignment
-- first, or wait until its learners finish. Raised as 23514 with a plain-language
-- message, which the application shows as-is.

create function private.open_assignment_count(p_module_ids uuid[])
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(distinct a.id)::integer
  from public.assignment_modules am
  join public.training_assignments a on a.id = am.assignment_id and a.status = 'active'
  where am.module_id = any (p_module_ids)
    and exists (
      select 1 from public.user_assignments ua
      where ua.assignment_id = a.id and ua.status in ('not_started', 'in_progress')
    );
$$;

create function private.guard_assigned_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_modules uuid[];
  v_count integer;
  v_what text;
begin
  if old.status <> 'published' or new.status = 'published' then
    return new;
  end if;

  if tg_table_name = 'training_modules' then
    v_modules := array[old.id];
    v_what := 'This module';
  elsif tg_table_name = 'framework_versions' then
    select coalesce(array_agg(m.id), '{}') into v_modules
    from public.training_modules m where m.framework_version_id = old.id;
    v_what := 'This framework version';
  else -- frameworks
    select coalesce(array_agg(m.id), '{}') into v_modules
    from public.training_modules m
    join public.framework_versions v on v.id = m.framework_version_id
    where v.framework_id = old.id;
    v_what := 'This framework';
  end if;

  v_count := private.open_assignment_count(v_modules);
  if v_count > 0 then
    raise exception '% is used by % active training assignment(s) that employees have not finished. Wait until they finish, or cancel those assignments, before unpublishing or archiving it.', v_what, v_count
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger training_modules_guard_assigned
  before update of status on public.training_modules
  for each row execute function private.guard_assigned_content();

create trigger framework_versions_guard_assigned
  before update of status on public.framework_versions
  for each row execute function private.guard_assigned_content();

create trigger frameworks_guard_assigned
  before update of status on public.frameworks
  for each row execute function private.guard_assigned_content();

revoke all on function private.open_assignment_count(uuid[]), private.guard_assigned_content() from public;
