# GRC Academy — Architecture & Development Plan

Status: **Phase 6 complete (employee learning portal)**. Phases 7–9 pending approval.

---

## 1. Requirements review — key decisions and assumptions

| # | Topic | Decision / assumption | Needs confirmation? |
|---|-------|----------------------|---------------------|
| 1 | Tenancy model | Single database, shared schema, every tenant-owned row carries `organization_id`; isolation enforced by PostgreSQL RLS **and** server-side checks. | No |
| 2 | Auth provider | Supabase Auth (email + password, password reset, email verification). SSO deferred (Phase 10+). | No |
| 3 | Hosting | Vercel (Next.js) + Supabase (Postgres, Auth, Storage) in a single region; a Docker image (standalone output) is provided for container platforms. See `docs/DEPLOYMENT.md`. | **Yes – region (e.g. Mumbai `ap-south-1` for DPDP data residency)** |
| 4 | Org onboarding | Self-service registration creates an organization in `pending` status and its first Org Admin; Super Admin activates it. Users of a pending org can sign in but see only an "awaiting approval" screen. | Yes |
| 5 | One user, many orgs? | Data model supports it (`organization_members`), UI initially assumes one active organization per user (consultant/multi-org switching later). | Yes |
| 6 | Employee accounts | Org Admin adds employees → invitation email (Supabase invite) → employee sets password. Bulk CSV import in Phase 2. | No |
| 7 | Framework content | Original, paraphrased **awareness** content written for the platform. Standards text (e.g. the ISO/IEC 27001 PDF in this repository) is **not** copied into training content; content references clause/control identifiers only. | **Yes – who reviews/approves seed content** |
| 8 | Video | Org video uploads stored in private storage, max size configurable (default 200 MB); no transcoding in v1. | Yes |
| 9 | PPT/Word | Served as secure downloads (signed URLs, short TTL). In-browser rendering of PDF only in v1. | No |
| 10 | Reports | Excel via `write-excel-file`, PDF via `pdf-lib` (with embedded Noto Sans), generated server-side. Changed in Phase 8 (see §14). | No |

## 2. Application architecture

```
             ┌──────────────────────────── Browser ────────────────────────────┐
             │ Next.js App Router (React Server Components + client islands)   │
             └───────────────┬─────────────────────────────────────────────────┘
                             │ HTTPS (cookies: Supabase session, HttpOnly, SameSite=Lax)
┌────────────────────────────▼──────────────────────────────────────────────────┐
│ Next.js server (Vercel)                                                       │
│  proxy.ts ── session refresh, route-group gate (unauthenticated → /login)     │
│  Server Components ── read via Supabase client bound to *user* JWT (RLS on)   │
│  Server Actions / Route Handlers ── zod validation → authz guard → service    │
│  lib/services/* ── domain logic (assignments, scoring, certificates, reports)│
│  lib/auth/guards ── requireRole(), requireOrgMember(), audit()               │
│  Service-role client ── server-only, used only for: invites, cert verify,    │
│                          cron jobs (overdue/reminders), audit writes          │
└───────────────┬──────────────────────────────┬───────────────────────────────┘
                │                              │
     ┌──────────▼──────────┐       ┌───────────▼───────────┐
     │ Supabase Postgres   │       │ Supabase Storage       │
     │  RLS on every table │       │  private buckets:      │
     │  SQL migrations     │       │  org-content/{org_id}/ │
     │  security-definer   │       │  platform-content/     │
     │  helper functions   │       │  certificates/{org_id}/│
     └─────────────────────┘       └────────────────────────┘
                │
     ┌──────────▼──────────┐
     │ Scheduled jobs      │  Vercel Cron → /api/cron/* (secret header):
     │                     │  mark overdue, deadline reminders, notification fan-out
     └─────────────────────┘
```

**Layering rule:** UI → server action/route handler → guard → service → data access. Components never call the service-role client; the service-role key is imported only in `src/lib/supabase/admin.ts`, which carries `import "server-only"`.

**Notifications:** `notifications` table + `NotificationChannel` interface (`InAppChannel` now, `EmailChannel` later) so email can be added without touching callers.

**Extensibility hooks (future):** `content_source` column (`manual | upload | ai_draft | scorm`) on lessons/questions with mandatory review state; `locale` column on content tables; `organization_branding` table; `subscriptions` table; API keys table for integrations.

## 3. Database ER diagram

```mermaid
erDiagram
    organizations ||--o{ organization_members : has
    users ||--o{ organization_members : "belongs via"
    organizations ||--o{ departments : has
    departments ||--o{ organization_members : groups
    organizations ||--o{ organization_frameworks : selects
    frameworks ||--o{ organization_frameworks : "selected by"
    frameworks ||--o{ framework_versions : versions
    framework_versions ||--o{ training_modules : contains
    organizations |o--o{ training_modules : "owns (custom; null = platform)"
    training_modules ||--o{ training_lessons : contains
    training_lessons ||--o{ training_assets : attaches
    training_modules ||--o{ assessments : "assessed by"
    assessments ||--o{ assessment_questions : includes
    questions ||--o{ assessment_questions : "used in"
    questions ||--o{ question_options : has
    organizations ||--o{ training_assignments : creates
    training_assignments ||--o{ assignment_targets : "targets (org/dept/user)"
    training_assignments ||--o{ assignment_modules : covers
    training_modules ||--o{ assignment_modules : "assigned as"
    training_assignments ||--o{ user_assignments : "materialises to"
    users ||--o{ user_assignments : receives
    user_assignments ||--o{ lesson_progress : tracks
    training_lessons ||--o{ lesson_progress : "progress on"
    user_assignments ||--o{ assessment_attempts : attempts
    assessments ||--o{ assessment_attempts : "attempted as"
    assessment_attempts ||--o{ assessment_answers : records
    user_assignments ||--o| certificates : earns
    users ||--o{ notifications : receives
    organizations ||--o{ audit_logs : "logged for"

    organizations {
      uuid id PK
      text name
      text slug UK
      text status "pending|active|suspended"
      text industry
      timestamptz created_at
      timestamptz updated_at
    }
    users {
      uuid id PK "= auth.users.id"
      text email UK
      text full_name
      boolean is_super_admin
      timestamptz created_at
    }
    organization_members {
      uuid id PK
      uuid organization_id FK
      uuid user_id FK
      uuid department_id FK "nullable"
      text role "org_admin|coordinator|employee"
      text employee_code
      text status "invited|active|inactive"
      UK "organization_id,user_id"
    }
    departments {
      uuid id PK
      uuid organization_id FK
      text name
      uuid coordinator_member_id FK "nullable"
      UK "organization_id,name"
    }
    frameworks {
      uuid id PK
      text code UK "ISO27001"
      text name
      text category
      text description
      text status "draft|published|archived"
    }
    framework_versions {
      uuid id PK
      uuid framework_id FK
      text version_label "2022"
      date published_on
      text status
      UK "framework_id,version_label"
    }
    training_modules {
      uuid id PK
      uuid framework_version_id FK "nullable for custom"
      uuid organization_id FK "null = platform content"
      text title
      text[] learning_objectives
      int sort_order
      text status "draft|in_review|published|archived"
    }
    training_lessons {
      uuid id PK
      uuid module_id FK
      uuid organization_id FK "denormalised for RLS"
      text title
      jsonb body "sanitised rich text"
      int min_seconds "completion rule"
      boolean requires_knowledge_check
      int sort_order
    }
    training_assets {
      uuid id PK
      uuid lesson_id FK
      uuid organization_id FK
      text kind "pdf|pptx|docx|video|image"
      text storage_path
      text mime_type
      bigint size_bytes
      text sha256
    }
    questions {
      uuid id PK
      uuid organization_id FK "null = platform"
      uuid module_id FK
      text type "mcq|true_false|scenario|multi_select"
      text prompt
      text explanation
      text status
    }
    question_options {
      uuid id PK
      uuid question_id FK
      text label
      boolean is_correct "never exposed pre-submit"
    }
    assessments {
      uuid id PK
      uuid module_id FK
      uuid organization_id FK
      int question_count
      int duration_minutes
      boolean randomize_questions
      boolean randomize_options
    }
    training_assignments {
      uuid id PK
      uuid organization_id FK
      text title
      date assigned_on
      date due_on
      int pass_percentage
      int max_attempts
      boolean certificate_enabled
      uuid created_by FK
    }
    user_assignments {
      uuid id PK
      uuid organization_id FK
      uuid assignment_id FK
      uuid user_id FK
      text status "not_started|in_progress|completed|overdue|failed"
      timestamptz completed_at
      UK "assignment_id,user_id"
    }
    lesson_progress {
      uuid id PK
      uuid organization_id FK
      uuid user_assignment_id FK
      uuid lesson_id FK
      int seconds_spent
      boolean knowledge_check_passed
      timestamptz completed_at
      UK "user_assignment_id,lesson_id"
    }
    assessment_attempts {
      uuid id PK
      uuid organization_id FK
      uuid user_assignment_id FK
      uuid assessment_id FK
      int attempt_no
      jsonb question_order "server-chosen"
      timestamptz started_at
      timestamptz submitted_at
      int correct_count
      numeric score_pct
      boolean passed
      UK "user_assignment_id,attempt_no"
    }
    assessment_answers {
      uuid id PK
      uuid organization_id FK
      uuid attempt_id FK
      uuid question_id FK
      uuid[] selected_option_ids
      boolean is_correct
    }
    certificates {
      uuid id PK
      uuid organization_id FK
      uuid user_assignment_id FK UK
      text certificate_no UK "GRC-2026-XXXXXX"
      text verification_code UK "random, unguessable"
      numeric score_pct
      timestamptz issued_at
      text storage_path
      text status "valid|revoked"
    }
    notifications {
      uuid id PK
      uuid organization_id FK
      uuid user_id FK
      text type
      text title
      jsonb payload
      timestamptz read_at
    }
    audit_logs {
      bigint id PK
      uuid organization_id FK "nullable for platform"
      uuid actor_user_id FK
      text action
      text entity_type
      uuid entity_id
      jsonb metadata
      inet ip
      timestamptz created_at
    }
```

Notes
- `user_assignments` is the per-employee materialisation of an assignment (targets can be the whole org, departments or individuals). It gives one row per employee for status, reporting and certificates, avoiding recomputation.
- `organization_id` is denormalised onto child tables (lessons, progress, answers) so RLS policies are a simple indexed equality check instead of multi-join subqueries.
- Platform content = rows with `organization_id IS NULL`; readable by all authenticated users when `status = 'published'`; writable only by Super Admin.
- Answer keys (`question_options.is_correct`) are **not** selectable by employees: RLS denies the table to the `employee` role, and questions are served through a security-definer function that strips correctness.

## 4. Folder structure

```
grc-academy/
├── docs/                         Architecture, security, runbooks
├── supabase/                     (Phase 2) migrations/, seed.sql, tests/ (pgTAP RLS tests)
├── src/
│   ├── app/
│   │   ├── (auth)/               login, register, forgot-password (public)
│   │   ├── (platform)/           authenticated area, one sub-tree per role
│   │   │   ├── admin/            Super Admin
│   │   │   ├── org/              Organization Admin
│   │   │   ├── coordinator/      Department Coordinator
│   │   │   └── learn/            Employee portal
│   │   ├── verify/               Public certificate verification
│   │   └── api/                  Route handlers (cron, downloads, reports)
│   ├── components/
│   │   ├── ui/                   Design-system primitives (Button, Card, Input, Badge…)
│   │   ├── layout/               AppShell, Sidebar, Topbar, MobileNav
│   │   └── auth/                 Login/Register forms
│   ├── lib/
│   │   ├── navigation.ts         Role → sidebar configuration (single source of truth)
│   │   ├── roles.ts              Role definitions and permissions map
│   │   ├── validation/           zod schemas shared by client and server
│   │   ├── supabase/             (Phase 2) server/browser/admin clients
│   │   ├── auth/                 (Phase 2) session, guards
│   │   └── services/             (Phase 3+) domain services
│   ├── types/                    Shared TypeScript types (+ generated DB types)
│   └── proxy.ts                  (Phase 2) session refresh + route gating
└── tests/                        Vitest unit tests (+ Playwright e2e from Phase 2)
```

## 5. Security requirements (mapped)

| Requirement | Implementation |
|---|---|
| Tenant isolation | RLS on every table: `organization_id = any(auth_user_org_ids())`; security-definer helpers with fixed `search_path`; pgTAP tests asserting cross-org reads return 0 rows. |
| RBAC | Role on `organization_members`; `is_super_admin` on `users`; server guards `requireRole()` on every action/route; UI hides but never relies on hiding. |
| AuthN / sessions | Supabase Auth, HttpOnly cookies via `@supabase/ssr`, session refreshed in `proxy.ts`; `getUser()` (server-verified) — never trust `getSession()` alone. |
| Input validation | zod schemas on every server action/route; parameterised queries only (Supabase client / SQL functions). |
| XSS | React escaping; rich-text lesson bodies stored as structured JSON and rendered via an allow-list renderer; no `dangerouslySetInnerHTML` on user content; strict CSP header. |
| CSRF | Server Actions (Origin check built in) + SameSite=Lax cookies; route handlers that mutate verify `Origin`. |
| Rate limiting | Postgres fixed-window limiter (`rate_limit_hit`, service-role only) on login, registration, password reset and invitations; keys are SHA-256 of IP + discriminator. Supabase Auth limits apply as a second layer. |
| File uploads | Allow-list MIME + magic-byte sniffing, size caps, random object names under `{org_id}/`, private buckets, short-lived signed URLs, storage RLS by path prefix. |
| Secrets | `.env.local` only; service-role key server-only (`server-only` import); no `NEXT_PUBLIC_` secrets. |
| Audit | `audit_logs` written for org activation, member/role changes, assignment changes, content publish, certificate issue/revoke, report export. Append-only (no update/delete policy). |
| Error handling | Generic messages to clients, detailed logs server-side; `error.tsx` boundaries. |
| Headers | CSP, HSTS, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy (configured in `next.config.ts`). |

## 6. Dependencies & integrations

| Purpose | Package | Phase |
|---|---|---|
| Framework | next 16, react 19, typescript 5 | 1 |
| Styling | tailwindcss 4, clsx, tailwind-merge | 1 |
| Icons | lucide-react | 1 |
| Validation | zod 4 | 1 |
| Testing | vitest, @testing-library/react, jsdom; Playwright (e2e) | 1 / 2 |
| Auth + DB + Storage | @supabase/supabase-js, @supabase/ssr, Supabase CLI | 2 |
| Charts | recharts | 8 |
| PDF | pdf-lib, @pdf-lib/fontkit, qrcode; Noto Sans fonts (SIL OFL, `assets/fonts`) | 8 |
| Excel | write-excel-file | 8 |
| Rate limiting | Postgres function (no extra service) | 2 |
| File-type sniffing | file-type | 4 |

External accounts needed: **Supabase project** (URL, anon key, service-role key), **Vercel project**, optionally **Upstash Redis** and an **email provider (SMTP/Resend)** for invites/reminders.

## 7. Development plan

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, theme, sidebar, auth screens, role dashboard layouts, responsive shell | **Done** |
| 2 | Supabase schema (orgs, users, members, departments, audit), RLS, auth flows, org registration/activation, department & employee management, `proxy.ts` gating | **Done** |
| 3 | Framework library: frameworks, versions, categories, modules, publish/archive, seed for 10 frameworks (metadata) | **Done** |
| 4 | Training content: lessons, objectives, uploads (private storage), custom org content, review workflow | **Done** |
| 5 | Assignments: targets, deadlines, pass %, retakes, cert toggle, status engine, reminders | **Done** |
| 6 | Employee portal: dashboard, lesson viewer, progress rules, history | **Done** |
| 7 | Assessment engine: question bank, types, randomisation, timed attempts, scoring, retakes | **Done** |
| 8 | Certificates (PDF, verification), reports (Excel/PDF), management dashboards with charts | **Done** |
| 9 | Security testing (RLS, roles, uploads), performance, backups, production configuration and deployment artifacts | **Done** (cloud accounts and deployment are the operator's; see §15) |

## 8. Phase 2 implementation notes

### Authentication flows
| Flow | Path |
|---|---|
| Register organization | `/register` → `auth.signUp` → `register_organization()` (service role) creates a **pending** org + first `org_admin` → confirmation email → `/auth/confirm` → `/account/status` ("awaiting approval") |
| Approve | Super Admin → `/admin/organizations` → `set_organization_status()` (re-checks `is_super_admin` in the DB) |
| Sign in | `/login` server action → `signInWithPassword` → role home (`/admin`, `/org`, `/coordinator`, `/learn`) or `/account/status` |
| Invite employee | Org Admin → `auth.admin.inviteUserByEmail` → membership `invited` → email → `/auth/confirm` → `/account/set-password` → `accept_my_invitations()` → `active` |
| Password reset | `/forgot-password` → recovery email → `/auth/confirm` → `/account/set-password` |
| Deactivate | membership `inactive` → RLS drops all org data access **and** the Auth user is banned (unless still active elsewhere or a Super Admin) |

### Defence in depth (each layer enforces independently)
1. **Proxy** (`src/proxy.ts`): refreshes the session; unauthenticated requests to protected paths → `/login?next=…`.
2. **Layouts/pages**: `requireSuperAdmin()` / `requireOrgRole([...])` resolve access server-side; wrong role → own home.
3. **Server actions**: re-run the guard, validate with zod, take `organization_id` from the session (never from the form).
4. **Database**: RLS on every table; column-level grants (e.g. users can only update `full_name`; status changes only via RPC); integrity triggers (last org admin, coordinator role, immutable membership keys); append-only audit log.

### Database objects added
`organizations`, `users`, `departments`, `organization_members`, `audit_logs`, `private.rate_limits`;
helpers `private.is_super_admin / active_org_ids / member_org_ids / has_org_role / coordinated_department_ids / can_view_user`;
RPCs `register_organization`, `set_organization_status`, `accept_my_invitations`, `record_audit`, `rate_limit_hit`.

### Tests
- `supabase/tests/01_tenant_isolation.test.sql` — 55 pgTAP assertions across anon, employee, coordinator, org admin, pending org, deactivated member and super admin.
- `e2e/*.spec.ts` — Playwright: role routing, open-redirect, cross-tenant URL tampering, direct REST API attacks with real user tokens, full registration → approval → invitation → deactivation → reset → CSV import → audit lifecycle.
- `tests/*.test.ts(x)` — Vitest unit/component tests.

## 9. Phase 3 implementation notes

### Content model
- `framework_categories` → `frameworks` (code is permanent) → `framework_versions` (exactly one **current**, published
  version per framework) → `training_modules` (module outlines: title, summary, learning objectives, duration, order).
- `training_modules.organization_id` is `NULL` for platform content; organization-specific modules (authoring UI in Phase 4)
  are visible only inside their organization.
- `organization_frameworks` records which frameworks an organization uses and **at which version** (composite FK guarantees
  the version belongs to the framework). New selections use the current version; when the platform publishes a newer
  version, Org Admins see "Newer version available" and choose when to move.

### Lifecycle and review gate (enforced in the database)
| Object | States | Rules |
|---|---|---|
| Framework | draft → published → archived | Publishing requires a current version. Archiving hides it from organizations. |
| Version | draft → published → archived | Only a published version can be current; the current version of a published framework cannot be archived or unset (switch current first). |
| Module | draft → in_review → published → archived → draft | A signed-in user can publish **only from in_review**; published/archived modules are read-only (restore to draft to revise); only drafts can be deleted; modules under an archived version cannot be published. Publisher and time are recorded. |

AI-assisted or manually written content therefore cannot reach employees without an explicit approval step.
Phase 4 extends the same gate to lessons and files and adds reviewer roles/comments.

### Visibility (RLS)
- Super Admin: full read/write on the library (column-level grants — e.g. a framework's `code` is immutable).
- Users of an **active** organization: read **published** categories/frameworks/versions/platform modules only; drafts,
  in-review and archived items are invisible (UI pages return 404).
- Org Admin: select/remove frameworks for their own organization only; other members read their organization's selections.
- Anonymous and pending/suspended organizations: nothing.

### Screens
| Path | Role | Purpose |
|---|---|---|
| `/admin/frameworks` | Super Admin | Library with status and category filters |
| `/admin/frameworks/new`, `/admin/frameworks/categories` | Super Admin | Create frameworks; manage categories |
| `/admin/frameworks/[id]` | Super Admin | Details, publish/archive, versions (publish, make current, archive), modules (add, reorder, review, publish, archive, delete draft) |
| `/admin/frameworks/[id]/modules/[moduleId]` | Super Admin | Edit a draft/in-review module; read-only view when published/archived |
| `/org/frameworks`, `/org/frameworks/[id]` | Org Admin | Catalog grouped by category; select, remove, update to current version; published module outlines |

All library mutations are written to the audit log (`framework*.*`, `training_module.*`, `organization_framework.*`).

### Tests
- `supabase/tests/02_framework_library.test.sql` — 53 pgTAP assertions: visibility per role, publishing rules, current-version
  switching, review gate, read-only published modules, reordering, draft-only deletion, selection integrity.
- `e2e/frameworks.spec.ts` — create → version → review → publish → org selects → archive hides; role restrictions.
- `e2e/api.spec.ts` — direct REST attempts by an org admin/employee to write the library, read drafts or another tenant's modules.
- `tests/framework-validation.test.ts` — input validation.

## 10. Phase 4 implementation notes

### Content model
- `training_modules` gains `module_type` (`course` | `policy`) and `ai_assisted`. Organization modules (`organization_id` set)
  may link to one of the organization's selected frameworks.
- `training_lessons`: ordered lessons with a **block-structured body** (`heading`, `paragraph`, `list`, `example`, `scenario`,
  `takeaways`, `note`, `asset`) and `min_seconds` (completion rule used by the learner portal in Phase 6). Bodies are JSON,
  validated by zod and a database check; they are rendered by an allow-list renderer with React escaping — no HTML is stored.
- `training_assets`: files attached to a lesson, stored in the private `training-content` bucket at
  `{organization_id|platform}/{module}/{lesson}/{random-uuid}.{ext}`. A trigger rejects any path outside the module's own folder.
- `content_reviews`: append-only history of every review transition, with comment, actor and AI-review attestation.

### Review workflow (enforced in the database)
| From | Action | To | Rule |
|---|---|---|---|
| draft | submitted | in_review | At least one lesson required |
| in_review | approved | published | AI-assisted modules require an explicit human-review attestation |
| in_review | changes_requested | draft | Comment required |
| published | archived | archived | — |
| archived | restored | draft | — |

- `public.review_module()` is the **only** way to change a module's status (the `status` column privilege is revoked).
- Module details, lessons and files can be changed **only while the module is a draft**; in-review, published and archived
  content is frozen, so what learners see is exactly what was approved.
- Platform modules are reviewed by Super Admins; organization modules by that organization's Org Admins.
- Learners see an "AI-assisted, reviewed by a person" note and an "awareness only, not legal advice" notice on every module.

### File uploads
1. `prepareUpload` (server action): authorize, rate-limit (60/hour/user), allow-list the extension, check the size per type
   (PDF/Word 25 MB, PowerPoint 50 MB, MP4/WebM video 200 MB, PNG/JPEG/WebP 5 MB) and issue a single-use signed upload URL for a
   server-chosen random path.
2. The browser uploads directly to storage (the bucket itself also enforces the size cap and MIME allow-list).
3. `finalizeUpload`: re-checks the stored object's size and MIME type and reads its first 64 bytes to verify the file signature
   (`%PDF-`, ZIP for .pptx/.docx, `ftyp` for MP4, EBML for WebM, PNG/JPEG/WebP headers). Mismatches are deleted and audited.
- Not accepted: SVG, HTML, legacy .ppt/.doc, macro-enabled Office files, executables.
- Downloads go through `/api/assets/[id]`: the lookup runs **as the user under RLS**, then a short-lived signed URL is issued
  (5 minutes; 3 hours for video so players can seek). Users have **no** storage policies, so objects cannot be listed, read or
  written directly.

### Screens
| Path | Role | Purpose |
|---|---|---|
| `/admin/content` | Super Admin | Platform modules by status, review queue |
| `/org/content` | Org Admin | Organization modules and policies; create new |
| `…/content/[moduleId]` | both | Lessons (add, reorder, delete), details, review actions and history, delete draft |
| `…/content/[moduleId]/lessons/[lessonId]` | both | Block editor, file upload/delete; read-only when not a draft |
| `…/content/[moduleId]/preview` | both | Learner-style preview (Org Admins can also preview published platform modules) |

### Deferred to later phases
- Knowledge-check questions, custom quiz questions and final assessments → Phase 7 (question bank).
- Assigning custom content to employees/departments → Phase 5. Employee lesson viewer and progress → Phase 6.
- Policy acknowledgement by employees → Phase 6.
- Cleanup job for abandoned uploads (objects uploaded but never finalized) → done in Phase 9. Malware scanning → open (§15).
- Revising published content without unpublishing it (versioned revisions) → future enhancement.

### Tests
- `supabase/tests/03_training_content.test.sql` — 40 assertions: org module creation rights, lesson/asset inheritance and
  path checks, frozen content in review, review rules (lesson required, comment required, AI attestation), role and tenant
  isolation for modules, lessons, files and review history, forged history rejected.
- `e2e/content.spec.ts` — author policy → upload genuine PDF, reject spoofed PDF and .exe → build lesson from blocks → preview →
  submit (locked) → approve with attestation; file access for own employee (signed redirect), 404 for other tenants and anonymous.
- `e2e/api.spec.ts` — direct storage upload/list with a user token, direct status change, cross-tenant review, forged history and
  cross-tenant asset paths all rejected.
- `tests/content.test.ts` — file rules, signatures, name sanitising, block and review validation.

## 11. Phase 5 implementation notes

### Data model (migration `20261218000006_assignments.sql`)
- `training_assignments`: organization, title, instructions, optional framework, target type (`organization` | `departments` |
  `individuals`), `assigned_on`, `due_on`, `pass_percentage` (1–100), `max_attempts` (1–10), `certificate_enabled`, status
  (`active` | `cancelled`).
- `assignment_modules` (ordered), `assignment_targets` (departments or members; composite foreign keys keep them in the same
  organization).
- `user_assignments`: one row per assigned member with the stored status `not_started` | `in_progress` | `completed` | `failed`
  (Phases 6–7 advance it), timestamps, and the notification/reminder markers used for de-duplication and throttling.
- **Overdue is derived, not stored**: `public.effective_training_status()` returns `overdue` for pending training past
  `due_on`, so it can never be stale. Dates are compared in UTC (`current_date` of the database); a per-organization time zone
  is a possible later enhancement.
- Views (all `security_invoker`, so RLS applies to the caller): `assignment_progress` (rows + effective status),
  `training_status_rows`, `assignment_summary`, `department_training_summary`, `framework_training_summary` (status counts;
  deactivated members and cancelled assignments are excluded).
- `notifications`: per-user in-app messages (`assignment_new`, `assignment_due_soon`, `assignment_overdue`,
  `assignment_reminder`, `assignment_cancelled`). Links are app-relative paths checked by the database. `emailed_at` is reserved
  for an email channel: a later delivery worker can send rows where it is null without changing the producers.

### Rules (enforced in the database)
- All writes go through SECURITY DEFINER functions that re-check the caller's role: `create_training_assignment`,
  `add_assignment_targets`, `remove_assignee`, `cancel_training_assignment`, `send_assignment_reminders`,
  `mark_notifications_read`. Tables grant only `SELECT` (plus the editable settings columns to Org Admins under RLS), so
  statuses, targets and notifications cannot be forged through the API.
- Only **published** modules usable by the organization can be assigned: its own modules, or platform modules of a framework
  version it has selected. Targets must belong to the same organization; deactivated members are never assigned.
- Deadlines cannot be in the past or before the assignment date; moving a deadline later re-arms the due-soon/overdue notices.
- Cancelled assignments are read-only; pending assignees are notified. Only people who have not started can be removed.
- Reminders: Org Admins may remind anyone; coordinators only employees of departments they coordinate; at most one reminder per
  person per assignment every 24 hours.

### Scheduling
- `private.dispatch_assignment_notifications()` creates *new* (on the assignment date), *due within 3 days* and *overdue*
  notifications, each at most once per person. It runs right after an assignment is created and hourly via **pg_cron**
  (`grc-assignment-notifications`, minute 7). On hosted Supabase, enable the pg_cron extension before applying the migration.

### Visibility (RLS)
| Who | Assignments | Status rows | Targets | Notifications |
|---|---|---|---|---|
| Org Admin | own organization | own organization | own organization | own |
| Coordinator | those including their departments' employees | their departments' employees only | — | own |
| Employee | own, once the assignment date is reached | own | — | own |
| Other organizations / Super Admin | none | none | none | own |

### Screens
| Path | Role | Purpose |
|---|---|---|
| `/org/assignments` | Org Admin | Active (or all) assignments with assignee, pending, overdue and completion figures |
| `/org/assignments/new` | Org Admin | Framework filter, module checklist, all/departments/individuals (searchable picker), dates, pass %, attempts, certificate |
| `/org/assignments/[id]` | Org Admin | Statistics, assignee status table with filters, remind/remove, settings, add people, cancel, history from the audit log |
| `/coordinator/training`, `/coordinator/training/[id]` | Coordinator | Department-scoped status and reminders |
| `/{admin,org,coordinator,learn}/notifications` | all | Notification list; mark one or all read. The top-bar bell shows the unread count |
| Dashboards | Org Admin, Coordinator, Employee | Real completion, pending and overdue figures; framework-wise and department-wise completion |

### Deferred to later phases
- Lesson viewer and status changes to in progress / completed → Phase 6; failed assessment, use of pass % and attempts → Phase 7;
  certificates → Phase 8. Assessment-completion and certificate notifications are added with those phases.
- Email delivery of notifications (needs an email provider) → open; see §15.
- Members who join a targeted department after creation are added with "Add people" (not automatically), so that the
  assignee list only changes through a recorded action.

### Tests
- `supabase/tests/04_assignments.test.sql` — 74 assertions: module eligibility (draft, other tenant, wrong framework), date
  rules, target ownership, role checks, column-level edits, forged statuses/notifications, materialisation per target type,
  notification de-duplication, due-soon/overdue derivation, summaries, coordinator scoping and throttling, tenant isolation,
  cancellation.
- `e2e/assignments.spec.ts` — create with validation errors → assign one employee → reminders (throttled) → settings and history →
  employee notification and dashboard → coordinator department view → other tenant 404 → cancel and notify.
- `e2e/api.spec.ts` — forged status updates, notifications and reminders by an employee; cross-tenant reads and RPC calls.
- `tests/assignments.test.ts` — form validation, overdue derivation and completion rate.

## 12. Phase 6 implementation notes

### Data model (migration `20261218000007_learning_progress.sql`)
- `lesson_progress`: per member and lesson — `seconds_spent`, `started_at`, `last_seen_at`, `completed_at`. Progress belongs to
  the learner and module, so a module that appears in two assignments is taken once and counts for both.
- `module_acknowledgements`: the "I have read and understood this policy" record for policy modules (statement and time).
- Both are read-only to users (RLS: own rows; Org Admin: organization; coordinator: their departments). All writes go through
  `start_lesson`, `record_lesson_time`, `complete_lesson` and `acknowledge_policy`.

### Completion rules (enforced in the database)
- A learner may open a lesson only through an **active, released** assignment in an active organization that includes the
  module, while the module is published.
- Lessons open **in order**: a lesson unlocks when all earlier lessons of its module are complete.
- **Reading time is measured by the server.** The lesson page sends a heartbeat every 15 seconds while the tab is visible; the
  server adds the real time since the previous heartbeat, and a gap over 45 seconds (hidden tab, sleep) adds nothing. A lesson
  can be completed only when its `min_seconds` is reached; the page also asks the learner to scroll to the end.
- **Policy modules** additionally require the acknowledgement, which is accepted only after every section is read (and audited
  as `policy.acknowledged`).
- Status: the first opened lesson moves the assignment to **In Progress**; when every lesson of every module is complete and
  every policy acknowledged it becomes **Completed** (with `completed_at`). Overdue continues to be derived from the deadline;
  completing late still records Completed. (Phase 7 added "assessment passed" to the completion rule — see section 13.)

### Learner area
- `/learn` is open to Employees **and** to Coordinators and Org Admins who are assigned training (their sidebars gain
  "My Training", and the learner sidebar shows a link back to their own area).

| Path | Purpose |
|---|---|
| `/learn` | Progress, "Continue learning" to the next lesson, pending and completed training |
| `/learn/training` | All assigned training: to do and completed |
| `/learn/training/[id]` | One assignment: instructions, deadline, modules with progress and Start/Continue |
| `/learn/modules/[moduleId]` | Lessons (completed / unlocked / locked), objectives, policy acknowledgement |
| `/learn/modules/[moduleId]/lessons/[lessonId]` | Lesson viewer with timer and "Complete lesson" |
| `/learn/history` | Assignment history, policy acknowledgements, completed lessons |

### Known limitations
- If a module is archived or its framework version unpublished while assigned, learners can no longer open it and the
  assignment cannot complete. **Resolved in Phase 9:** the database refuses to archive or unpublish a module, framework version or
  framework while an active assignment that uses it has unfinished learners (§15).
- Time is measured per heartbeat, so a learner who keeps the page visible without reading still accrues time; the minimum is a
  floor, not proof of attention. Knowledge checks arrive with assessments in Phase 7.

### Tests
- `supabase/tests/05_learning_progress.test.sql` — 41 assertions: lesson order, unassigned/draft/other-tenant lessons, server
  time accounting (gaps earn nothing, no inflation), minimum time, forged progress and acknowledgements, status advancement,
  revisiting, visibility by role and tenant, policy read-before-acknowledge, cancelled and future assignments.
- `e2e/learning.spec.ts` — continue learning → timer-gated completion → next module → assignment completed → history; admin sees
  completion; unassigned and other-tenant modules 404; coordinator uses "My Training" and returns to their area.
- `e2e/api.spec.ts` — forged progress rows and immediate completion via the API are refused.
- `tests/learning.test.ts` — progress calculations, unlocking, policy rule, navigation links.


## 13. Phase 7 implementation notes

### Data model (migration `20261218000008_assessments.sql`)
- `assessment_questions` (per module; `organization_id` copied from the module, so platform questions are `NULL` and custom
  questions belong to one organization), `assessment_options` (text, `is_correct`, order) and `module_quiz_settings`
  (questions drawn per attempt, 0–50, default 10).
- `assessment_attempts`: one row per attempt with a snapshot of the pass mark, `expires_at`, and the result
  (`total_questions`, `correct_count`, `score_percent`, `passed`). At most one attempt per learner and assignment is in progress.
- `attempt_questions`: the questions drawn for an attempt, their shuffled option order and the learner's selections. No role
  has any grant on this table; it is reached only through the functions below.
- `training_assignments.time_limit_minutes` (5–180 or none), set on the assignment form and settings.
- View `assessment_results` (security invoker): attempts, best score and passed per learner assignment.

### Question bank and review
- Super Admins manage questions on platform modules; Org Admins add custom questions **only to their own organization's
  modules** (`/admin/content/[id]/questions`, `/org/content/[id]/questions`; overview at `/admin/questions`).
- Types: multiple choice (one answer), multiple select (several answers, at least one wrong), true/false, scenario-based
  (scenario text plus a one-answer question). The database checks the option rules for each type.
- Questions start as **drafts** and appear in assessments only once **approved**. Approved questions cannot be edited;
  retiring one removes it from new attempts while keeping past attempts intact. Questions flagged **AI-assisted** can be
  approved only with the reviewer's explicit attestation (audited), in line with the content review rule.

### Taking an assessment
- The final assessment belongs to the **assignment** and draws from all its modules: for each module up to its configured
  number of approved questions, chosen at random. Question order and answer options are shuffled per attempt (true/false
  keeps True/False order).
- It unlocks when every lesson (and policy acknowledgement) is done. `start_assessment` resumes an open attempt, enforces
  the attempt limit and sets the timer from the assignment's time limit.
- Answers are saved on each change (`save_attempt_answer`), so a reload or lost connection keeps them. When the timer
  ends the page submits; if the learner has gone, `private.expire_attempts` (pg_cron every 10 minutes, and on every read)
  scores the attempt with the saved answers after a 30-second grace period.
- **No answer keys reach the browser before submission**: `get_attempt` returns questions and options only. After
  submission, `get_attempt_result` shows which questions were right; the correct options and explanations are revealed only
  once the learner has passed or has no attempts left.
- Scoring is all-or-nothing per question (every chosen option correct and no correct option missed). Score = correct ÷ total;
  pass when score ≥ the pass mark.
- Status: passing completes the training; failing with attempts left keeps it In Progress (Retake is offered); using the last
  attempt without passing sets **Failed Assessment**. An assignment with no approved questions in its modules completes on
  lessons alone, as in Phase 6. The learner gets an "Assessment passed / not passed" notification.

### Pages

| Path | Purpose |
|---|---|
| `/learn/training/[id]` | Final assessment panel: questions, pass mark, time limit, attempts used, Take / Resume / Retake |
| `/learn/attempts/[attemptId]` | Taking the assessment: autosave, countdown, answered count, submit with confirmation |
| `/learn/attempts/[attemptId]/result` | Total, correct, incorrect, score, pass/fail, per-question review |
| `/learn/assessments` | Assessments per assignment and full attempt history |
| `/org/results` | Org Admin: all attempts with assignment and outcome filters, pass rate and average |
| `/org/assignments/[id]`, `/coordinator/training/[id]` | Assignee tables gain best score and attempts |

### Known limitations
- Attempts are limited per assignment; an administrator cannot yet grant an extra attempt to one person (re-issue the
  assignment or add them to a new one).
- The timer is enforced by the server (answers after expiry plus 15 seconds are refused), but the countdown uses the
  browser clock adjusted by the server time at page load.

### Tests
- `supabase/tests/06_assessments.test.sql` — 64 assertions: who may author and review, AI attestation, approved questions
  frozen, type rules, no learner access to the bank or keys, lessons-before-assessment, random draw sizes, resume, attempt
  limits, all-or-nothing scoring, pass/fail status changes, timer expiry, keys revealed only when allowed, tenant isolation.
- `e2e/assessments.spec.ts` — question authoring with AI attestation and retirement; an employee fails (no keys in the page or
  the result), retakes and passes; org results and filters; other tenants and other employees cannot open attempts.
- `e2e/learning.spec.ts` — the sample training now completes only after passing its six-question assessment.
- `e2e/api.spec.ts` — direct reads of the bank, options and attempt questions return nothing; forged attempts and question
  writes are refused.
- `tests/assessments.test.ts` — question rules, settings, score and countdown formatting, availability states.

## 14. Phase 8 implementation notes

### Data model (migration `20261218000009_certificates_reports.sql`)
- `certificates`: one per learner assignment (unique `user_assignment_id`), with a **snapshot** of what was certified —
  holder name, organization, training title, framework name and version, module titles, best passing score and pass mark,
  completion and issue dates — so later renames or edits never change an issued certificate. Status `valid` or `revoked`
  (with time, revoker and reason; a check constraint keeps them consistent). Foreign keys cascade with the organization,
  member and assignment, so deleting a tenant or member removes their certificates.
- Certificate IDs have the form `GRC-YYYY-XXXXX-XXXXX`: 50 random bits from `gen_random_bytes` over a 32-character
  alphabet without look-alike characters (no 0/O, 1/I/L). They are unguessable, not sequential.
- View `report_training_rows` (security invoker, so the caller's RLS applies): one row per learner assignment with
  department, framework, status, attempts, best score and certificate. Cancelled assignments and inactive members are left out.
- New notification type `certificate_issued`.

### Issuing (enforced in the database)
- A trigger on `user_assignments` issues the certificate when the status becomes **Completed** and the assignment has
  certificates enabled; turning certificates on later issues them for everyone already completed. Issuing is idempotent.
  Existing completions were backfilled by the migration (without notifications).
- Nobody can insert, edit or delete certificates directly: `anon` and `authenticated` have only `select`, and RLS limits that
  to the holder, the Org Admins of the organization and coordinators of the holder's department. Super Admins do not see them.
- `revoke_certificate(id, reason)`: Org Admins of the certificate's organization only; reason of 5–500 characters; cannot be
  revoked twice. The server action also writes the `certificate.revoked` audit event.

### Verification
- `/verify` is public. It accepts the ID in any case, with or without dashes or spaces (the QR code on the PDF links to
  `/verify?ref=…`). `verify_certificate` (callable by `anon`) returns only what confirms authenticity — holder, organization,
  training, framework, dates and status — never email, score or other records. Lookups are rate-limited to 30 per 15 minutes
  per IP, and malformed IDs are rejected before the database is queried.

### Documents
- **Certificate PDF** (`/api/certificates/[id]`): A4 landscape with holder, organization, training, framework and version,
  completion date, score (when the training had an assessment), certificate ID, verification URL and QR code, and a
  disclaimer that it confirms internal awareness training and is not a certification of conformity. Revoked certificates
  download with a REVOKED watermark. The file is looked up through RLS, so other users get 404.
- **Training report** (`/api/reports/export?format=xlsx|pdf`, Org Admin and coordinator): same filters and numbers as the
  Reports page. Excel has Summary, Departments, Frameworks, Employees and Training detail sheets; PDF has the summary and
  tables with repeated headers and page numbers. Limit 20,000 rows per export (413 beyond that: narrow the filters).
- **Certificate register** (`/api/certificates/export?format=xlsx|pdf`, Org Admin): the filtered register.
- Spreadsheet cells are typed values, never formulas, so names cannot inject formulas. Downloads are `no-store`.
  Every report and register export writes a `report.exported` audit event.
- Library change from the original plan: `exceljs` depends on `unzipper`, which has a high-severity advisory, so
  `write-excel-file` is used; `@react-pdf/renderer` was replaced by `pdf-lib`, which is smaller and needs no React renderer on the
  server. Noto Sans is embedded **in full** (about 280 KB per face) because fontkit's subsetting drops glyphs from this font.
  The fonts are listed in `outputFileTracingIncludes` so serverless deployments ship them.

### Pages

| Path | Purpose |
|---|---|
| `/learn/certificates` | Employee: own certificates, PDF download, link to the verification page |
| `/org/certificates` | Org Admin: certificate register with search, issue dates, framework and status filters, download, revoke with reason, Excel/PDF export |
| `/org/reports`, `/coordinator/reports` | Reports with date (assigned), framework and department filters: key figures, status by department chart, completion by framework chart, department-, framework- and employee-wise tables, Excel/PDF export. Coordinators see only their departments |
| `/org`, `/coordinator`, `/learn` | Dashboards gain a status chart, assessment performance figures and the learner's certificates |
| `/verify` | Public certificate verification |

Charts use one fixed status palette (Completed green, In Progress blue, Not Started grey, Overdue orange, Failed red) with a
text legend and tooltips; every chart has a table with the same figures, so colour is never the only way to read it.

### Known limitations
- pdf-lib does not shape complex scripts: names in Latin, Greek and Cyrillic (with accents) print correctly; Devanagari,
  Arabic and CJK names do not. A font with those scripts and a shaping engine would be needed.
- The Reports page shows up to 300 employees (exports have everyone); the register page shows the newest 500.
- A revoked certificate cannot be reinstated; the training would have to be reassigned and completed again.
- Report dates filter by the assignment date; filtering by completion date is not offered.

### Tests
- `supabase/tests/07_certificates_reports.test.sql` — 39 assertions: issued on completion with the right format and snapshot,
  idempotent, issued when certificates are enabled later, renames do not alter issued certificates, visibility by role and
  tenant, no direct writes or forging, anonymous verification (normalisation, unknown, invalid input) without listing,
  revocation rules, report scoping.
- `e2e/certificates.spec.ts` — the employee is notified and downloads the PDF; another employee's certificate is 404;
  public verification (valid, revoked, malformed, unknown); register search, status filters, revocation with a required
  reason and audit; reports filters and Excel/PDF exports; coordinator scope; employees and coordinators refused where
  they have no access; other tenants get 404; direct API reads, edits, forging and revocation refused.
- `e2e/learning.spec.ts` — passing the sample assessment issues a certificate with the score.
- `tests/reports.test.ts` — aggregates, filters, reference normalisation, file names, and PDF/Excel generation.

## 15. Phase 9 implementation notes

### Security hardening
- **Headers** (`src/lib/security/headers.ts`, applied to every route in `next.config.ts`): Content-Security-Policy
  (`default-src 'self'`, Supabase origin only for images/media/API, `object-src 'none'`, `frame-ancestors 'none'`,
  `form-action 'self'`, `upgrade-insecure-requests` on https), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS in production over https. `script-src` keeps `'unsafe-inline'`
  because per-request nonces are incompatible with Partial Prerendering; every page is checked for CSP violations in e2e.
- **Session cookies** are `HttpOnly`, `SameSite=Lax` and `Secure` on https (`src/lib/supabase/cookies.ts`). The browser
  Supabase client is used only for signed-token uploads, so scripts never need the session.
- **Configuration checks** (`src/lib/env-check.ts`):
  - at build time, a secret in any `NEXT_PUBLIC_` variable fails the build;
  - at start-up, a production server with missing or wrong keys, or a non-https URL, serves no requests and logs why.

### Super Admin settings (migration `20261221000010_platform_settings.sql`)
`platform_settings` is a single-row table, written only by `update_platform_settings()` (Super Admin; checked in the
database). It holds:
- self-service registration open or closed (enforced in `register_organization`);
- the support email;
- assignment defaults (passing %, attempts, days to complete);
- a platform notice.

Anonymous callers can read only `registration_open` and `support_email`. Every change is audited with the changed fields. The settings page also hosts storage maintenance.

### Reports completed
Reports gain a status filter (pending, not started, in progress, overdue, completed, failed). It yields the required
*Pending training* and *Overdue training* reports, titled accordingly in exports. Assessment results gain Excel/PDF
export (`/api/results/export`, Org Admin, audited).

### Performance (migration `20261221000011_rls_performance.sql`)
Tested with 3,000 employees and 18,012 learner assignments (`scripts/perf`). The results are in `docs/OPERATIONS.md`. Findings and fixes:
- SELECT policies called `has_org_role(organization_id, …)` / `can_view_user(id)` per row. They now test membership in sets
  computed once per statement (`private.admin_org_ids()`, `private.visible_user_ids()`), with identical rules; pgTAP checks
  the equivalence. The full-organization report query fell from 3.2 s to 0.13 s.
- `effective_training_status()` is no longer pinned to a `search_path`, so Postgres inlines it. It is a non-definer SQL
  expression over its arguments. The department summary fell from 0.5 s to 0.04 s.
- **Correctness fix:** PostgREST returns at most `max_rows` (1000) rows per request, so reports, exports, the dashboard,
  the member picker and the assignee list were silently truncated above 1,000 rows. Reads now go through
  `fetchRows()` (`src/lib/supabase/paginate.ts`): 1000-row pages with a total order; after a full first page, four pages are read at a time. Long `.in()` lists are chunked.
- The Org Admin dashboard reads database aggregates (`department_training_summary`, the new security-invoker view
  `assessment_score_summary`, and exact counts) instead of every row.
- PDF generation: `widthOfTextAtSize` ran a full layout per call. Widths are now summed from cached glyph advances, and string
  encodings are cached per font. Ligatures are off, so the two measures agree exactly. An 18k-row report went from about 60 s to 10 s.

### Content guard (migration `20261221000012_content_guards.sql`)
A trigger on `training_modules`, `framework_versions` and `frameworks` refuses a change away from `published` while an
active assignment that uses the content still has learners who have not started or finished. The message is shown in the UI. Cancel the assignment, or wait for the learners to finish, first. Super Admins have no override in the application; an emergency withdrawal is a database operation.

### Abandoned uploads (migration `20261221000013_storage_cleanup.sql`)
`public.abandoned_uploads()` (service role only) lists bucket objects older than 24 hours that no `training_assets` row
references. `src/lib/services/storage-cleanup.ts` removes them through the Storage API, and the removal is audited. It runs:
- from Settings, by a Super Admin;
- daily from `/api/cron/cleanup-uploads` when `CRON_SECRET` is set (Vercel Cron via `vercel.json`, or any scheduler). Without the secret the endpoint returns 404.

### Backup and recovery
- `scripts/backup-db.sh` (`npm run db:backup`) takes a pg_dump with a checksum.
- `scripts/backup-restore-test.sh` (`npm run test:backup`) restores into an empty database. It compares every table's row
  count, RLS flags, policies, functions and a content checksum, then runs the whole pgTAP suite on the restored copy.
- The restore runbook is in `docs/OPERATIONS.md`.

### Production configuration and deployment artifacts
- `/api/health` is unauthenticated and minimal (`status`, `database`, `responseMs`). It is excluded from the session proxy and never cached.
- The `Dockerfile` builds the standalone output on node 22-alpine. It runs as a non-root user and has a `HEALTHCHECK`. Public values are build arguments; the secret is runtime-only. `.dockerignore` keeps `.env*` out.
- `.github/workflows/grc-academy-ci.yml` runs lint, types, unit tests, pgTAP, the backup/restore test, the build, a secret-in-bundle check and e2e against a disposable local Supabase.
- `docs/DEPLOYMENT.md` covers:
  - the Supabase project, migrations, Auth/SMTP and storage settings;
  - Vercel or container deployment;
  - creating the first Super Admin;
  - post-deployment checks.
- `docs/OPERATIONS.md` covers monitoring, backups, the restore runbook, key rotation, tenant data requests, capacity and incident handling.

### Tests
- `supabase/tests/08_security.test.sql` (32 assertions) checks the whole catalogue:
  - RLS on every table, and a policy on every readable table;
  - views are security-invoker;
  - anonymous users hold no table privileges except two settings columns;
  - no TRUNCATE/REFERENCES/TRIGGER grants, and an allow-list of updatable tables;
  - definer functions pin `search_path`, and anonymous users may call only the verifier and the status helper;
  - every table and view with an `organization_id` is invisible across tenants, and an employee sees only their own learner rows;
  - settings behaviour.
- `supabase/tests/09_performance_guards.test.sql` (24) checks:
  - the set-based policies match the previous rules for every role;
  - suspended organizations lose access;
  - the new view is tenant-scoped;
  - the content guard (refused while unfinished; allowed once finished or cancelled; unassigned content unaffected);
  - `abandoned_uploads()` selection and privileges.
- `e2e/security.spec.ts` (16) covers:
  - headers and CSP, with no CSP violations;
  - cookie flags, and that a forged cookie is refused;
  - the sign-in rate limit and password-reset non-enumeration;
  - the role matrix for all four roles (pages and export endpoints);
  - markup refused and hostile lesson blocks dropped;
  - reflected and injection strings;
  - CSRF (a cross-origin server-action replay is refused);
  - upload type rejection, non-leaking errors and the health endpoint.
- `e2e/settings.spec.ts` (5) covers validation, saving, closed registration, the notice, assignment defaults, refusals for non-admins and anonymous users, and storage clean-up. `e2e/content-guard.spec.ts` (1) covers the archive refusal shown in the UI. `e2e/certificates.spec.ts` gains the status-filtered and results exports.
- `tests/paginate.test.ts` covers paging, truncation, chunking and exact PDF text measurement. `tests/env-check.test.ts` covers the configuration checks.

### Open items (need a decision or an account)
- **Cloud deployment** needs the operator's Supabase and Vercel (or container platform) accounts, a region choice and an SMTP provider.
- **Malware scanning** of uploads needs a scanning service (for example ClamAV in a container, or a cloud scanning API).
  Uploads are already restricted by an allow-list, size limits, MIME and magic-byte checks, private storage and signed download URLs.
- **Email delivery of in-app notifications** (assignment, due-date, certificate) needs an email provider. Auth emails already
  go through Supabase SMTP.
- The CSP allows inline scripts (a Partial Prerendering constraint, above).
- Complex-script names in PDFs (Devanagari, Arabic, CJK) are not shaped (Phase 8 limitation).

