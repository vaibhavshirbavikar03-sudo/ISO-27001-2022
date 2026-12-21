-- Phase 9: clean-up of abandoned uploads.
--
-- An upload is a signed upload into private storage, then finalizeUpload(),
-- which checks the bytes and records a training_assets row. Objects whose
-- upload was never finalized (browser closed, network failure), or whose
-- record was removed by a failed clean-up, stay in the bucket. They are not
-- reachable (no asset row, so no signed URL is ever issued), but they use space.
--
-- This lists bucket objects older than a grace period that no training_assets
-- row references. The application removes them through the Storage API
-- (src/lib/services/storage-cleanup.ts), which deletes the bytes as well as the
-- metadata row. Callable only with the service role.

create function public.abandoned_uploads(p_min_age_hours integer default 24, p_limit integer default 1000)
returns table (path text, size_bytes bigint, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, coalesce((o.metadata ->> 'size')::bigint, 0), o.created_at
  from storage.objects o
  where o.bucket_id = 'training-content'
    and o.created_at < now() - make_interval(hours => greatest(p_min_age_hours, 1))
    and not exists (select 1 from public.training_assets a where a.storage_path = o.name)
  order by o.created_at
  limit least(greatest(p_limit, 1), 10000);
$$;

revoke all on function public.abandoned_uploads(integer, integer) from public, anon, authenticated;
grant execute on function public.abandoned_uploads(integer, integer) to service_role;
