# Lexvanta Current Build Status (Full Platform)
*Last updated: April 3, 2026*
*Scope: What we are building, what is already shipped, and what is still pending across web, API, data, and security.*

---

## 1. Product We Are Building

Lexvanta is a **secure legal AI workspace for litigation teams** with a focus on:
- Structured case workspaces (matters, documents, progress signals).
- Legal research and precedent workflows.
- Document intelligence pipeline (upload -> extract -> analyze -> retrieve).
- Team and firm-level access isolation.
- Enterprise trust posture (auth, access controls, auditability, and key hygiene).

---

## 2. Detailed Completion Scorecard (How Much Is Done)

Completion is estimated by shipped route/functionality depth, persistence quality, and production readiness.

| Area | Current Status | Completion |
|---|---|---|
| Public website routes and navigation architecture | Substantially complete | **95%** |
| Authentication and protected-access flow | Strong foundation complete | **90%** |
| Dashboard shell and route framework | Complete UI shell | **85%** |
| Cases/Documents/Profile real persistence | Partially integrated | **60%** |
| Research/Precedents/Usage real data layer | Mostly mocked | **25%** |
| FastAPI domain endpoints and contracts | Core endpoints implemented | **70%** |
| Database baseline and RLS rollout consistency | Available but env drift exists | **65%** |
| Security hardening and compliance operations | In progress | **55%** |

**Weighted overall platform completion: ~68%**

Interpretation:
- UX, route architecture, and top-level product narrative are mostly done.
- Main remaining work is backend depth, true data pipelines, and production hardening.

---

## 3. Platform Snapshot

### A. Web App (`apps/web`)
- Framework: Next.js `16.2.1` (App Router)
- UI stack: React `19.2.4`, Tailwind v4, TypeScript
- Auth/session: Supabase SSR (`@supabase/ssr`) + Supabase JS v2
- Validation state: `npm run lint` is passing on latest route updates

### B. API Service (`apps/api`)
- Framework: FastAPI + Uvicorn
- Validation: Pydantic
- Auth: Supabase JWT verification (`Bearer`) + firm resolution from `public.users`
- API docs: `/docs` enabled

---

## 4. Frontend Progress (`apps/web`)

### A. Public Product Experience (Implemented)
- `/` landing page is live and auth-aware.
- `/product` dedicated standalone product route is complete.
- `/features` dedicated standalone features route is complete.
- `/pricing` dedicated standalone pricing route is complete.
- `/security` dedicated standalone security route is complete.
- Header navigation and footer links are aligned with dedicated routes.

### B. Route Quality and Interaction Polish (Implemented)
- Shared reveal/hover card animation system is live across Product, Features, Pricing, Security.
- Responsive sections and card layouts are implemented for desktop and mobile.
- FAQ components and CTA sections are now route-specific and non-placeholder.

### C. Authentication (Implemented)
- `/signin`, `/signup`, `/create-password`, `/forgot-password` are live.
- Google OAuth via server actions and `/auth/callback` is live.
- Redirect sanitization for `next` paths is implemented.
- Middleware + server guards protect `/dashboard/*`.

### D. Dashboard Shell + Routes (Implemented)
- Protected dashboard layout with header/sidebar/workspace shell.
- Implemented routes:
  - `/dashboard` (cases)
  - `/dashboard/documents`
  - `/dashboard/documents/[docId]`
  - `/dashboard/research`
  - `/dashboard/precedents`
  - `/dashboard/settings`
  - `/dashboard/usage`

### E. Data Integration State (Current Reality)

#### Cases
- **Live with Supabase writes/reads**:
  - Server-side list query on dashboard page.
  - Create action inserts into `public.cases`.
- Guardrail messaging exists when `public.cases` is unavailable.

#### Documents
- **Partially live**:
  - Upload -> Supabase Storage + metadata insert into `public.documents`.
  - Documents page reads from `public.documents`.
  - `increment_case_document_count` RPC invoked when case linkage exists.
- **Still simulated**:
  - Post-upload processing progress is staged client-side (not worker/job-driven).

#### Settings/Profile
- **Persistent now**:
  - Profile save action is wired and stored.
  - Avatar persists across logout/login via auth metadata key `lexvanta_avatar_url`.
  - Schema-tolerant fallback exists for drifted `users` columns.

#### Research / Precedents / Usage
- **UI mostly complete, data still mocked/simulated**.

---

## 5. Backend/API Progress (`apps/api`)

### A. Implemented
- App bootstrap + CORS + `GET /health`.
- Auth middleware pattern via `get_current_user`:
  - JWT decode (`HS256`, audience `authenticated`)
  - Firm resolution from `public.users`
- Mounted modules under `/api/v1`:
  - Cases: list/create/get/patch/delete
  - Documents: list/get/status/delete
  - Users: me/patch me/team list/team role patch

### B. Pending
- Real document processing pipeline (OCR/summarization/indexing).
- Async job orchestration and progress events.
- Broader API test coverage + stricter error contracts.
- Full migration from direct Supabase server actions to API client consumption.

---

## 6. Database & Schema Progress

### A. Available SQL Baseline
- Sprint 1 SQL pack exists in `apps/api/sql/sprint1`:
  - firms, users, cases, documents, saved research, usage logs
  - RLS policies
  - storage policies
  - auth user trigger
  - case document counter function

### B. Hotfix Added
- `11_hotfix_cases_bootstrap.sql` added for missing `public.cases` environments.
- Includes idempotent bootstrap + policies + function + schema cache reload.

### C. Current Risk
- Environment schema drift is still present in some setups (for example, `users` or `firms` differences).
- App has compatibility fallbacks, but canonical schema alignment is still required.

---

## 7. Security & Hardening Status

### A. Implemented
- Env-only Supabase config checks (fail-fast).
- Protected dashboard routes (middleware + server checks).
- OAuth callback validation and safe redirect handling.
- Firm membership provisioning to avoid orphaned users.
- Dependency policy checks in web (`security/dependency-policy.json` + script).

### B. Open Hardening Items
- Rotate any exposed keys from prior troubleshooting.
- Formalize secret management + key rotation SOP.
- Add robust audit logging and security-event monitoring coverage.

---

## 8. Integration Matrix (Current)

- Public routes and navigation architecture: **Implemented**
- Auth (email/password + Google OAuth): **Implemented**
- Dashboard shell and route scaffold: **Implemented**
- Cases CRUD in product flow: **Partially integrated (Supabase direct)**
- Documents upload + metadata persistence: **Partially integrated**
- Settings profile persistence + avatar durability: **Implemented**
- FastAPI domain endpoints (`/api/v1/*`): **Implemented**
- Frontend consumption of FastAPI client layer: **Mostly pending**
- Research/precedents intelligence pipeline: **Pending**
- End-to-end legal AI processing jobs: **Pending**

---

## 9. Latest Completed Scope (April 3, 2026)

Completed in this cycle:
- Product route completed as a full standalone screen.
- Features route completed as a full standalone screen.
- Security route completed as a full standalone screen.
- Pricing route refined with clear feature-by-price mapping.
- One-off/add-on pricing block removed from pricing page as requested.
- Footer placeholder links replaced with valid route/contact destinations.
- Shared motion and card interaction system expanded across key routes.

Practical impact:
- Public-facing product story and route architecture are no longer blockers.
- Remaining blockers are data depth, processing pipeline, and production readiness.

---

## 10. Immediate Next Milestones

1. **Complete real data for Research/Precedents/Usage**
   - Replace mocked datasets with persistent firm-scoped data.

2. **Stabilize canonical Supabase schema across environments**
   - Apply and verify Sprint 1 SQL baseline to remove drift.

3. **Move dashboard data flows to FastAPI contracts**
   - Start with cases/documents/profile paths already under `/api/v1`.

4. **Implement real document processing jobs**
   - Replace staged UI progress with backend job status.

5. **Production readiness pass**
   - Secret rotation, hardening checklist, tests, and deployment runbooks.
