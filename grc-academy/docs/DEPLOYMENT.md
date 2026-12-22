# Deploying GRC Academy

GRC Academy is a Next.js application backed by Supabase. Supabase provides Postgres with Row-Level Security, Auth, private Storage and pg_cron.
Supported hosting:

- **Vercel**, the recommended option: zero-config Next.js hosting, preview deployments and fluid compute.
- **Any container platform**, using the `Dockerfile` (standalone output): Cloud Run, ECS/Fargate, Azure Container Apps, Fly.io, Kubernetes and others.

Every security control lives in the database and on the server, so both options are equally secure. The browser holds only the publishable key and the user's session cookie.

> Do **not** run `supabase/seed.sql` or `scripts/perf/*` against a production project.
> They create sample organizations and accounts with a shared, publicly documented password.
> `scripts/perf/seed.sql` refuses to run unless the database already holds the development sample data.

## 1. Create the Supabase project

1. Create a project in the region closest to your users, and in line with your data-residency obligations. For DPDP/GDPR-sensitive tenants, choose the region deliberately (e.g. Mumbai `ap-south-1` or Frankfurt `eu-central-1`).
2. Use a paid plan for production. The free plan has no point-in-time recovery, pauses inactive projects and caps uploads at 50 MB.
3. Enable **Point-in-Time Recovery** (Database → Backups) and decide the retention (see [OPERATIONS.md](OPERATIONS.md)).
4. Link and apply the migrations from this directory:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

   The migrations create every table, RLS policy, function and the private `training-content` storage bucket. They also schedule two pg_cron jobs:
   - `grc-assignment-notifications`: hourly due-date and overdue notifications;
   - `grc-expire-attempts`: every 10 minutes, closes timed-out assessments.

   Check with `select jobname, schedule from cron.job;`.
5. **API settings → Max rows:** leave at 1000 or higher. The application reads larger sets in 1000-row pages (`src/lib/supabase/paginate.ts`). It must never be lower than 1000.

## 2. Configure Auth

Mirror `supabase/config.jsonc` in the dashboard:

| Setting | Value |
|---|---|
| Auth → URL configuration → Site URL | `https://<your-app-domain>` |
| Auth → URL configuration → Redirect URLs | `https://<your-app-domain>/**` |
| Auth → Providers → Email | Enable, **Confirm email** on |
| Auth → Passwords | Minimum length 12; require lower case, upper case and digits; leaked-password protection on (Pro plan) |
| Auth → Email templates | Paste `supabase/templates/confirmation.html`, `invite.html` and `recovery.html`. Their links go to `/auth/confirm` with `token_hash`. |
| Auth → SMTP | A real provider (SES, Postmark, SendGrid, Resend, …) with SPF/DKIM on the sending domain. The built-in sender is limited to a few emails per hour. |
| Auth → Rate limits | Defaults are fine. The application adds its own per-account and per-IP limits (`private.rate_limits`). |

## 3. Storage

The `training-content` bucket is created **private** by migration: 200 MB per file, with allow-listed MIME types. Files are reachable only through short-lived signed URLs, issued after an access check.

Set the project-wide upload limit (Storage → Settings) to at least 200 MB. Storage objects are **not** covered by database backups; see [OPERATIONS.md](OPERATIONS.md).

## 4. Environment variables

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | build + runtime | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | build + runtime | The **publishable** key (`sb_publishable_…`), or the legacy `anon` key. |
| `NEXT_PUBLIC_APP_URL` | build + runtime | Public https URL, without a trailing slash. Printed on certificates, encoded in their QR codes, and used in the CSP and email links. |
| `SUPABASE_SECRET_KEY` | runtime only, **secret** | The **secret** key (`sb_secret_…`), or the legacy `service_role` key. It bypasses RLS. Store it in the platform's secret manager and never in a `NEXT_PUBLIC_` variable. |
| `CRON_SECRET` | runtime only, **secret**, optional | At least 32 random characters. It enables `/api/cron/cleanup-uploads`, the daily removal of abandoned uploads. Vercel Cron sends it automatically (`vercel.json` schedules the job daily at 03:23 UTC). Other platforms call the endpoint with `Authorization: Bearer <CRON_SECRET>`. Without it, the endpoint returns 404 and a Super Admin removes abandoned uploads from Settings instead. |

`NEXT_PUBLIC_*` values are compiled into the browser bundle and the Content-Security-Policy at build time, so a change needs a rebuild.

The configuration is checked twice (`src/lib/env-check.ts`):

- **At build time** (`next.config.ts`), the build fails if a secret key is in any `NEXT_PUBLIC_` variable. This stops the secret before it is compiled into the browser bundle.
- **At start-up** (`src/instrumentation.ts`), a production server with a fatal problem **serves no requests**. Every request, including `/api/health`, returns 500, and the log names each problem. Fatal problems are:
  - a variable is missing;
  - a URL is not https (localhost excepted);
  - the secret key is not a secret key;
  - a secret key is in a `NEXT_PUBLIC_` variable.

The build downloads the interface fonts from Google Fonts (`next/font`, self-hosted afterwards, so browsers never contact Google). The build machine therefore needs access to `fonts.googleapis.com` and `fonts.gstatic.com`.

## 5a. Deploy on Vercel

1. Import the repository, and set **Root Directory** to `grc-academy`. The framework preset is Next.js and the build command is `npm run build`.
2. Add the four variables under Settings → Environment Variables:
   - mark `SUPABASE_SECRET_KEY` as **Sensitive**;
   - give Preview deployments their own Supabase project or branch, never production data.
3. Choose a function region next to the Supabase region (Settings → Functions).
4. Deploy, then add your domain. Vercel issues the TLS certificate.
5. Update the Supabase Site URL and redirect URLs if the domain changed. Then redeploy, because `NEXT_PUBLIC_APP_URL` is build-time.

## 5b. Deploy as a container

```bash
docker build -t grc-academy \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
  --build-arg NEXT_PUBLIC_APP_URL=https://academy.example.com .
docker run -p 3000:3000 -e SUPABASE_SECRET_KEY=sb_secret_... grc-academy
```

Notes on the image:
- It runs as a non-root user and listens on `PORT` (default 3000).
- It has a Docker `HEALTHCHECK` on `/api/health`.
- `.env*` files are excluded from the build context.
- Terminate TLS at the load balancer and forward `X-Forwarded-For` and `X-Forwarded-Proto`. Rate limits key on the client IP.
- Build one image per environment, because the public values are compiled in.

## 6. First Super Admin

Self-service registration always creates an organization, so create the platform administrator directly:

1. Supabase dashboard → Authentication → Users → **Add user**: enter the email and a strong password, and tick *Auto confirm*.
2. In the SQL editor:

   ```sql
   update public.users set is_super_admin = true where email = 'admin@your-company.example';
   ```

3. Sign in at `/login`, then open **Settings** (`/admin/settings`):
   - set the support email;
   - set the assignment defaults;
   - set whether self-service organization registration is open.

## 7. Post-deployment checks

```bash
curl -s https://<app>/api/health            # {"status":"ok","database":"ok",...}
curl -sI https://<app>/login | grep -iE 'content-security-policy|strict-transport|x-frame'
```

- Register a test organization. Confirm the email arrives, approve the organization as Super Admin, and invite an employee.
- Upload a training file, publish a module, assign it, complete it, and download the certificate. Verify the certificate at `/verify`.
- Check the pg_cron jobs ran: `select jobname, status, start_time from cron.job_run_details order by start_time desc limit 5;`.
- Delete the test organization afterwards. Deleting it cascades to its members, assignments, results and certificates. Remove its storage objects if any were uploaded.

## 8. Continuous integration

`.github/workflows/grc-academy-ci.yml` runs on every push and pull request that touches `grc-academy/`:
- lint, type check and unit tests;
- pgTAP database tests (RLS, tenant isolation and function privileges) on a disposable local Supabase;
- the backup-and-restore test;
- a production build, with a check that the server secret is absent from the browser bundle;
- the Playwright end-to-end suite.

It uses no cloud credentials.
