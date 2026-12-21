# GRC Academy

Multi-tenant SaaS platform for Governance, Risk and Compliance (GRC) awareness training:
organizations register, manage employees and departments, assign framework-based training,
run assessments, issue verifiable certificates and report on completion.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for architecture, ER diagram, security design and the phase plan,
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production deployment and [docs/OPERATIONS.md](docs/OPERATIONS.md) for
monitoring, backups, restore and maintenance.

## Status

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, theme, navigation, auth screens, role dashboard layouts | Done |
| 2 | Authentication, organization registration & activation, departments, employees, RLS, audit log | Done |
| 3 | Framework library: categories, frameworks, versions, module outlines with review gate, organization framework selection | Done |
| 4 | Training content: lessons, document/video uploads to private storage, organization-specific modules and policies, review and publishing workflow | Done |
| 5 | Training assignments: framework/module selection, all/department/individual targets, deadlines, pass % and attempts, certificate toggle, status tracking, reminders and in-app notifications | Done |
| 6 | Employee learning portal: assigned training, in-order lesson viewer with server-measured reading time, policy acknowledgement, automatic status updates, training history | Done |
| 7 | Assessment engine: question bank with review, four question types, randomized questions and options, timed attempts, automatic scoring, pass/fail, retakes, attempt history and results | Done |
| 8 | Certificates with unique IDs, QR codes and public verification; revocation; certificate register; employee-, department- and framework-wise reports with date and framework filters; dashboards with charts; Excel and PDF exports | Done |
| 9 | Security testing and hardening (headers/CSP, cookies, RLS and role matrices, uploads, input validation, CSRF), Super Admin settings, backup/restore test, performance test and tuning, production configuration (env checks, health endpoint, Docker image, CI, deployment and operations runbooks) | Done |

## Local development

Requirements: Node.js 20.9+, Docker.

```bash
npm install
npm run db:start      # local Supabase (Postgres, Auth, REST, Mailpit) in Docker
npm run db:reset      # apply migrations + load sample data
cp .env.example .env.local   # then paste the keys printed by: npx supabase status
npm run dev           # http://localhost:3000
```

> If image pulls from `public.ecr.aws` are blocked on your network, set
> `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io` before `npm run db:start`.

Emails (confirmation, invitations, password reset) are captured by Mailpit at http://127.0.0.1:54324.

### Sample accounts (local seed data only)

All use the password `SamplePass123`. Organizations marked **(Sample)** are demo data and must never be loaded into production.

| Email | Role | Organization |
|---|---|---|
| `superadmin@example.test` | Super Admin | — |
| `admin@northwind.example.test` | Organization Admin | Northwind Health (Sample) — active |
| `coordinator@northwind.example.test` | Department Coordinator (Clinical Operations) | Northwind Health (Sample) |
| `employee@northwind.example.test` | Employee | Northwind Health (Sample) |
| `admin@contoso.example.test` | Organization Admin | Contoso Finance (Sample) — active |
| `admin@fabrikam.example.test` | Organization Admin | Fabrikam Retail (Sample) — **pending approval** |

Northwind has one sample assignment, **(Sample) Information security awareness**, assigned to all its employees.
Sample framework content is titled **(Sample) …** (three ISO/IEC 27001 module outlines and one Contoso-only module);
Northwind has ISO/IEC 27001 and the DPDP Act selected.

### Framework reference data

Migration `20261218000003_framework_reference_data.sql` installs the 8 categories and 10 frameworks with their
current versions (metadata and original overviews only — no standard text). This is platform reference data, not
sample data, and is applied in production too. **Have a compliance reviewer check the version labels, dates and
descriptions before go-live.** ISO/IEC 27701 also has a draft "2025" version to verify before publishing.
Everything can be changed afterwards in **Super Admin → Framework Library** without code changes.

### Starter training content

Migration `20261218000005_starter_content.sql` adds one introductory module (two lessons with practical examples,
scenarios and key takeaways) for each of the 10 frameworks. The text is original awareness material **drafted with AI
assistance**, so every module is a **draft flagged "AI-assisted"**: organizations cannot see it until a Super Admin opens
it in **Training Content**, reviews and edits it, confirms the human review and approves it.

### Sample assessment questions

`supabase/seed.sql` adds six approved **sample** questions (prefixed "(Sample)") for the two published sample modules, so the
sample assignment ends with a six-question assessment in development. They are development data only and are not part of any
migration.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:db` | pgTAP tests for RLS, tenant isolation, content, assignments, learning, assessments, certificates and reports (local DB; run after `supabase db reset`) |
| `npm run test:e2e` | Playwright end-to-end tests (needs local Supabase + `npm run build`) |
| `npm run test:backup` | Backup and recovery test: dump, restore into a new database, compare, run the pgTAP suite on the copy (local; after `db:reset`) |
| `npm run db:backup` | Logical backup of the database at `DB_URL` (pg_dump custom format + checksum) |
| `npm run perf:seed` / `perf:queries` / `perf:measure` / `perf:cleanup` | Performance test with a 3,000-employee sample organization (local only) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:types` | Regenerate `src/types/database.ts` from the local schema |

## Routes

| Path | Area |
|---|---|
| `/login`, `/register`, `/forgot-password` | Authentication (public) |
| `/auth/confirm` | Email link verification (confirmation, invitation, recovery) |
| `/account/set-password`, `/account/status` | Password setup; pending/suspended organization notice |
| `/admin/*` | Super Admin |
| `/org/*` | Organization Admin |
| `/coordinator/*` | Department Coordinator |
| `/learn/*` | Employee learning portal |
| `/verify` | Public certificate verification (`/verify?ref=GRC-…`, linked from the certificate's QR code) |
| `/api/certificates/[id]` | Certificate PDF (holder, their Org Admins and coordinators) |
| `/api/reports/export`, `/api/certificates/export`, `/api/results/export` | Excel/PDF exports of reports, the certificate register and assessment results |
| `/admin/settings` | Super Admin application settings and storage maintenance |
| `/api/health` | Health check for load balancers and uptime monitors |
| `/api/cron/cleanup-uploads` | Scheduled removal of abandoned uploads (enabled by `CRON_SECRET`) |

## Production Supabase configuration

Full instructions: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). In short, the local settings live in `supabase/config.jsonc`; for a hosted project, mirror them in the dashboard:

- **Auth → URL configuration:** Site URL = your app URL; add `https://<app>/**` to redirect URLs.
- **Auth → Email:** enable *Confirm email*; minimum password length 12, require lower/upper/digits.
- **Auth → Email templates:** use the templates in `supabase/templates/` (their links go to `/auth/confirm` with `token_hash`).
- **Auth → SMTP:** configure a real email provider (the built-in sender is heavily rate-limited).
- **Storage:** the private `training-content` bucket (200 MB per file, allow-listed types) is created by migration. Set the
  project's global upload limit (Storage → Settings) to at least 200 MB; files over 50 MB need a paid Supabase plan.
- **App URL:** set `NEXT_PUBLIC_APP_URL` to the public URL; it is printed on certificates and encoded in their QR codes.
- Apply migrations with `supabase db push`. **Do not run `seed.sql` or `scripts/perf/*` in production.** Create the first
  Super Admin with Authentication → Users → *Add user*, then run `update public.users set is_super_admin = true where email = '…';`
  in the SQL editor (self-service registration always creates an organization).

## Fonts

PDFs embed Noto Sans (`assets/fonts`), licensed under the SIL Open Font License 1.1 (`assets/fonts/OFL.txt`).

## Content notice

Training content on this platform is original awareness material. It does not reproduce the text of
copyrighted standards, and it is not legal advice or an official interpretation of any standard or regulation.
