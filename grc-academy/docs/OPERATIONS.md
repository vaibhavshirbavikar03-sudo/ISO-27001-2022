# Operating GRC Academy

The day-to-day runbook for a production deployment. Setup is in [DEPLOYMENT.md](DEPLOYMENT.md).

## Monitoring

| What | How |
|---|---|
| Availability | Point an uptime monitor at `GET /api/health`. It returns 200 `{"status":"ok","database":"ok"}`, or 503 if the database or API is unreachable. It is unauthenticated and reveals no versions, hosts or errors. |
| Server errors | Hosting platform logs (Vercel → Logs, or container stdout). Request errors show a digest to users; search the logs for it. |
| Database | Supabase → Reports (CPU, connections, slow queries) and Advisors. Run the Security Advisor after every migration. One warning is expected: *function_search_path_mutable* on `public.effective_training_status`. It is a non-definer SQL expression left unpinned so Postgres can inline it into reports (see migration `20261221000011`). |
| Scheduled jobs | `select jobname, status, return_message, start_time from cron.job_run_details order by start_time desc limit 20;` |
| Security events | Super Admin → **Audit logs** (`/admin/audit-logs`). This records sign-ins and sign-outs, password changes, organization approvals and suspensions, member and role changes, content changes and reviews, report exports, certificate revocations and settings changes. Rate-limited sign-in attempts are refused, but not logged. Only Super Admins have an audit page. |
| Email delivery | The SMTP provider's dashboard (bounces, complaints). Auth → Logs in Supabase. |

## Backups

**Database.** Use Supabase's managed backups as the primary mechanism:
- daily backups on all paid plans;
- **Point-in-Time Recovery** (add-on) for a recovery point objective of minutes. Recommended for production.

In addition, take an independent logical backup that you control, for example nightly from a scheduled job and stored encrypted in a separate account or region:

```bash
DB_URL='postgresql://postgres.<ref>:<password>@<host>:5432/postgres' npm run db:backup -- /secure/backups
```

The command writes `grc-academy-<timestamp>.dump` (pg_dump custom format) and a `.sha256` file. Notes:
- Use the **direct or session** connection string, not the transaction pooler.
- Use pg_dump 17. If the local client is older, set `PG_DOCKER_IMAGE=postgres:17`.
- Backups contain personal data. Encrypt them at rest, restrict access, and apply the same retention policy as production data.

**Storage files.** Uploaded training files are *not* in database backups. Copy the `training-content` bucket on a schedule using the S3-compatible endpoint (Storage → Settings → S3 access keys), for example with `rclone sync` to a versioned bucket in another account. Training content changes rarely, so a weekly copy plus a copy after each publishing cycle is usually enough.

**Certificates** are generated on demand from database rows, so no PDF files need backing up.

## Restore runbook

1. **Decide the target time** and announce maintenance. Post a platform notice in Settings, then stop traffic by pausing the deployment, or by scaling the container to zero.
2. **Managed restore:** Supabase → Database → Backups → *Restore* (daily backup or PITR timestamp). This replaces the whole database, including Auth.
3. **From a logical dump:** restore into a new project, or into an empty database:

   ```bash
   pg_restore --no-owner --no-privileges --exit-on-error -d "$TARGET_DB_URL" grc-academy-<stamp>.dump
   ```

   Supabase-managed schemas (`auth`, `storage`, `cron`) already exist in a new project. To restore only the application data, restore `public` and `private` with `-n public -n private`, plus the `auth.users` rows. Practise this with `npm run test:backup` (below) before you need it.
4. **Verify** before reopening:
   - run `npm run test:db` against a *copy* (the pgTAP suite expects development seed data, so run it on a restored development dump, not on production);
   - on production, check `select count(*)` of key tables against the last known figures;
   - check `select jobname from cron.job` lists both jobs;
   - check `/api/health`;
   - sign in as a test user in each role.
5. **Storage:** if objects were lost, copy them back from the bucket backup. The paths are recorded in `training_assets.storage_path`.
6. Record the incident and restore in the audit trail of your ISMS. The application's audit log is part of the restored data, so events after the restore point are gone; keep the platform's own logs.

### Tested recovery

`npm run test:backup` (`scripts/backup-restore-test.sh`) proves locally that a dump restores into an empty database with everything intact:
- every table's row count;
- RLS flags, policies and functions;
- a content checksum.

It then runs the full pgTAP suite (RLS, tenant isolation and business rules) against the restored copy. CI runs it on every change. Last run: 67 tables, 311 rows, 53 policies and 78 functions identical; all nine pgTAP files (427 assertions) pass on the copy.

## Storage maintenance

An upload that is started but never completed, for example when the browser is closed mid-upload, leaves a file in private storage that no lesson references. Such files are never served, because no signed URL is issued without an asset record, but they use space.

- **Automatic:** with `CRON_SECRET` set, `/api/cron/cleanup-uploads` runs daily (Vercel Cron, `vercel.json`) and removes such files older than 24 hours.
- **Manual:** Super Admin → Settings → *Storage maintenance* shows the count and size, and removes them on request.

Both paths are audited (`storage.abandoned_removed`). Files attached to lessons are never touched: the database lists only objects with no `training_assets` row (`public.abandoned_uploads`, service role only).

Uploaded files are checked for type, size and file signature, but **not scanned for malware** (see the open items in ARCHITECTURE.md §15). They are stored privately and delivered as downloads to signed-in learners only.

## Secrets and key rotation

- `SUPABASE_SECRET_KEY` bypasses RLS. Only the server holds it.
- To rotate it: create a new secret key in Supabase (API Keys), update the hosting secret, redeploy, then revoke the old key.
- Rotate immediately if the key may have been exposed.
- The application refuses to start if a secret key is placed in a `NEXT_PUBLIC_` variable.
- Rotating the publishable key needs a rebuild, because it is compiled into the bundle.
- Never store SMTP passwords or keys in the repository. `.env*` files are git- and docker-ignored.

## Platform settings

Super Admins manage these at `/admin/settings` without a deployment:
- whether self-service registration is open;
- the support email shown to users;
- defaults for new assignments (passing percentage, attempts, days to complete);
- a platform-wide notice banner.

Every change is audited with the list of changed fields. Frameworks, versions, training modules and question banks are also managed in the application, not in code.

## Tenant data requests (DPDP / GDPR)

- **Access / export:** an Org Admin can export an employee's training records (Reports → Excel, filtered by department or framework), and the certificate register.
- **Erasure of an employee:** an Org Admin first deactivates the member, which removes access immediately. Deleting the Auth user (Supabase → Authentication → Users, or `auth.admin.deleteUser`) removes their profile and memberships. This cascades to their assignments, progress, assessment attempts **and certificates**: their certificates then no longer verify at `/verify`. If certificates must stay verifiable after erasure, export the certificate register first, and decide the approach in your retention policy before go-live.
- **Organization off-boarding:** `delete from public.organizations where id = '…';` cascades to departments, members, assignments, progress, results and certificates. Then remove the organization's files under `training-content/<organization_id>/`, and its users from Auth if they belong to no other organization.

## Performance and capacity

Measured locally with `npm run perf:seed`. The test organization had 3,002 members, 10 departments and 6 organization-wide assignments, giving 18,012 learner assignments and 9,091 certificates. The numbers below are on a production build.

| Operation | Time |
|---|---|
| Full-organization report query under RLS (Org Admin, 18k rows) | 129 ms |
| Department / assignment summaries | 35 ms |
| Employee list page query | 8 ms |
| Coordinator report query (one department) | 21 ms |
| Create an organization-wide assignment (3,002 learners) | 0.3 s |
| Send 3,002 reminders | 0.2 s |
| Dashboard, employees, assignments and certificates pages | 1.0–1.7 s* |
| Reports page with 18k rows | 2.3 s* |
| Excel export, 18k rows | 2.6 s |
| PDF export, 18k rows (702 pages) | 10.6 s |

\* Measured to network idle, which includes a 500 ms idle window.

Before Phase 9 tuning, the full report query took 3.2 s; per-row RLS helper calls were replaced by set-based checks in migration `20261221000011`. The 18k-row PDF took about 60 s; text measurement and encoding are now cached.

Exports are capped at 20,000 rows per request; narrow the filters above that. To repeat the test:

```bash
npm run db:reset && npm run perf:seed
npm run build && npm run start &
npm run perf:queries | grep -E "^==|Execution Time"
npm run perf:measure
npm run perf:cleanup
```

For organizations much larger than this, consider:
- a larger compute add-on;
- moving the Reports page to database-side aggregation (the summary views already exist);
- a read replica for reporting.

## Upgrades and migrations

1. Add a migration in `supabase/migrations/` and test it locally: `npm run db:reset && npm run test:db`.
2. Merge after CI passes.
3. Apply with `npx supabase db push` **before** deploying application code that depends on it. Migrations are written to be additive.
4. Deploy the application, check `/api/health`, then run the Security Advisor.

## Incident: suspected cross-tenant exposure

1. Preserve evidence: export the audit logs and platform logs for the period.
2. Revoke sessions if needed (Supabase → Auth → sign out users, or rotate keys).
3. Reproduce against a restored copy with the pgTAP suite. `supabase/tests/08_security.test.sql` checks, for every table, that each role sees only its own organization's rows.
4. Notify affected organizations and regulators within the applicable deadlines: GDPR 72 hours, DPDP Act as prescribed, HIPAA where PHI is involved.

## Network and proxies

Rate limits (sign-in, registration, password reset, invitations, uploads, certificate verification) key on the account and on the client IP. The IP is taken from the first `X-Forwarded-For` value:
- **Vercel** sets this header itself.
- **Behind your own load balancer**, configure it to **overwrite** (not append to) `X-Forwarded-For` with the real client address. Otherwise a client could choose its own IP for the per-IP limits.
