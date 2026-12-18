# GRC Academy

Multi-tenant SaaS platform for Governance, Risk and Compliance (GRC) awareness training:
organizations register, manage employees and departments, assign framework-based training,
run assessments, issue verifiable certificates and report on completion.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for architecture, ER diagram, security design and the phase plan.

## Status

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, theme, navigation, auth screens, role dashboard layouts | Done |
| 2–9 | Auth & orgs, framework library, content, assignments, learning portal, assessments, certificates & reports, hardening & deploy | Planned |

Phase 1 is a UI shell: sign-in/registration forms validate input but are **not yet connected** to an
authentication service, and role areas are reachable without signing in (clearly marked "Preview mode").

## Getting started

Requires Node.js 20.9+.

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Unit and component tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route type generation + TypeScript |

## Routes

| Path | Area |
|---|---|
| `/login`, `/register`, `/forgot-password` | Authentication |
| `/admin/*` | Super Admin |
| `/org/*` | Organization Admin |
| `/coordinator/*` | Department Coordinator |
| `/learn/*` | Employee learning portal |
| `/verify` | Public certificate verification |

## Content notice

Training content on this platform is original awareness material. It does not reproduce the text of
copyrighted standards, and it is not legal advice or an official interpretation of any standard or regulation.
