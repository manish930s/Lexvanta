# LexSim Simulations Production Rollout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a fully functional, multi-tenant, production-ready Simulations section in Lexvanta by integrating MiroFish capabilities behind secure FastAPI contracts and a queue-driven execution pipeline.

**Architecture:** Keep Lexvanta as the product shell (auth, tenancy, dashboard, billing boundaries) and add a simulations orchestration layer in `apps/api`. Wrap MiroFish simulation/report runtime behind an adapter service and worker jobs, then expose firm-safe endpoints to the Next.js dashboard. Use asynchronous job processing, durable status persistence, and real-time progress updates for user-facing simulation lifecycle states.

**Tech Stack:** Next.js 16, React 19, TypeScript, FastAPI, Supabase/PostgreSQL (RLS), Redis + Celery (or equivalent worker), Supabase Storage, MiroFish runtime adapter, SSE/WebSocket progress transport.

---

## 1. Current Baseline and Gap

### Baseline confirmed
- Lexvanta dashboard route exists for simulations but is placeholder-only.
- Lexvanta API currently serves cases/documents/users only.
- MiroFish already has working simulation preparation, run status, timeline, report generation, and agent interview APIs.

### Gap to close
- No production simulation domain models in Lexvanta DB.
- No simulation orchestration endpoints in Lexvanta FastAPI.
- No worker-backed execution pipeline in Lexvanta.
- No end-to-end simulation wizard, progress screen, report, agent interaction in Next.js dashboard.
- No production reliability envelope (idempotency, retry, audit, SLA metrics, cost controls).

---

## 2. Delivery Strategy

### Principles
- Build thin vertical slices from UI -> API -> worker -> persistence.
- Keep each milestone shippable behind feature flags.
- Do not expose MiroFish internal routes to end users.
- Enforce firm-level access at every read/write boundary.
- Add observability before scale features.

### Rollout mode
- Internal alpha first (one firm, controlled data).
- Staged rollout by plan tier.
- Progressive hardening after first real usage telemetry.

---

## 3. Milestone Plan

## Milestone A: Simulation Domain Foundation

### Objective
Create simulation data contracts and storage model in Lexvanta so simulation state is durable, queryable, and tenant-safe.

### Files
- Modify: `apps/api/sql/sprint1/*` (or add sprint2 migration pack)
- Create: `apps/api/sql/sprint2/01_simulations.sql`
- Create: `apps/api/sql/sprint2/02_simulation_events.sql`
- Create: `apps/api/sql/sprint2/03_simulation_reports.sql`
- Create: `apps/api/sql/sprint2/04_simulation_artifacts.sql`
- Create: `apps/api/sql/sprint2/05_simulation_policies.sql`

### Tasks
- [ ] Define tables: simulations, simulation_jobs, simulation_events, simulation_reports, simulation_injections, simulation_artifacts, agent_chats.
- [ ] Add indexes for status, created_at, firm_id, case_id, and job lookup by simulation_id.
- [ ] Add RLS policies mirroring existing firm isolation model.
- [ ] Add idempotency key column for simulation create endpoint.
- [ ] Add migration verification queries and rollback scripts.

### Acceptance criteria
- New simulation entities exist and pass firm isolation checks.
- RLS blocks cross-firm read/write attempts.
- DB supports list/detail/report/progress queries without table scans.

### Risks
- Risk: schema drift across environments.
- Mitigation: idempotent migration scripts + validation script in CI.

---

## Milestone B: Simulation API Contracts (FastAPI)

### Objective
Expose a clean simulation lifecycle API in Lexvanta with strict auth, request validation, and consistent response envelopes.

### Files
- Modify: `apps/api/main.py`
- Create: `apps/api/modules/simulations/__init__.py`
- Create: `apps/api/modules/simulations/schemas.py`
- Create: `apps/api/modules/simulations/router.py`
- Create: `apps/api/modules/simulations/service.py`
- Create: `apps/api/modules/simulations/repository.py`

### Tasks
- [ ] Add endpoints: create, list, get, cancel, progress, inject, report-get, report-download, agents, agent-chat.
- [ ] Enforce JWT + firm ownership checks with existing `get_current_user` pattern.
- [ ] Add Pydantic schemas for request/response payloads.
- [ ] Add idempotent create semantics using idempotency key.
- [ ] Add API error mapping and request IDs for traceability.

### Acceptance criteria
- API docs show full simulations contract under `/api/v1/simulations`.
- Unauthorized and cross-firm requests are denied correctly.
- Create/list/get/cancel/report endpoints return stable envelope format.

### Risks
- Risk: contract mismatch with Next.js data layer.
- Mitigation: contract-first schemas + frontend client generated/typed from API shapes.

---

## Milestone C: Async Orchestration and Worker Pipeline

### Objective
Move simulation runtime off request path and into a durable worker queue with retries and status transitions.

### Files
- Create: `apps/api/core/queue.py`
- Create: `apps/api/modules/simulations/jobs.py`
- Create: `apps/api/modules/simulations/state_machine.py`
- Create: `apps/api/workers/simulation_worker.py`
- Create: `apps/api/workers/report_worker.py`
- Modify: `apps/api/requirements.txt` (if worker deps need pin updates)

### Tasks
- [ ] Introduce queue producer/consumer abstraction (Redis/Celery-backed).
- [ ] Implement simulation state machine: queued -> preparing -> running -> reporting -> completed|failed|cancelled.
- [ ] Persist state transitions and progress events to simulation_events table.
- [ ] Add retry policy with max attempts and exponential backoff.
- [ ] Add cancel support with cooperative stop signal.

### Acceptance criteria
- Creating a simulation enqueues a job and returns quickly.
- Worker transitions are persisted and recoverable after process restart.
- Failed jobs retry as configured and surface terminal error reason.

### Risks
- Risk: inconsistent state on worker crash.
- Mitigation: transactional updates + heartbeat + stale lock recovery job.

---

## Milestone D: MiroFish Adapter Integration

### Objective
Integrate MiroFish runtime as an internal engine adapter, not as public API surface.

### Files
- Create: `apps/api/modules/simulations/engine_adapter.py`
- Create: `apps/api/modules/simulations/engine_types.py`
- Create: `apps/api/modules/simulations/engine_mapping.py`
- Create: `apps/api/modules/simulations/artifacts.py`
- Optional Create: `apps/api/integrations/mirofish/*`

### Tasks
- [ ] Map Lexvanta simulation config -> MiroFish prepare/start inputs.
- [ ] Map MiroFish run progress/actions -> Lexvanta simulation_events.
- [ ] Map MiroFish report output -> Lexvanta simulation_reports schema.
- [ ] Store large logs and artifacts in storage bucket; keep metadata in Postgres.
- [ ] Normalize and sanitize engine errors into user-safe messages.

### Acceptance criteria
- End-to-end dry run from queued simulation to completed report via adapter.
- Artifacts are stored and retrievable by firm-scoped checks.
- Engine errors are surfaced with actionable operator diagnostics.

### Risks
- Risk: tight coupling to MiroFish filesystem/thread assumptions.
- Mitigation: adapter boundary + explicit serialization + background process guardrails.

---

## Milestone E: Dashboard Simulations Product UI

### Objective
Replace placeholder simulations screen with full product workflows in Next.js dashboard.

### Files
- Modify: `apps/web/src/app/dashboard/simulations/page.tsx`
- Create: `apps/web/src/app/dashboard/simulations/new/page.tsx`
- Create: `apps/web/src/app/dashboard/simulations/[id]/page.tsx`
- Create: `apps/web/src/app/dashboard/simulations/[id]/report/page.tsx`
- Create: `apps/web/src/app/dashboard/simulations/[id]/agents/page.tsx`
- Create: `apps/web/src/components/dashboard/simulations/*`
- Modify: `apps/web/src/lib/api/client.ts`

### Tasks
- [ ] Build simulation list with status chips, filters, and pagination.
- [ ] Build multi-step simulation wizard with plan-based constraints.
- [ ] Build run/progress screen with live status timeline.
- [ ] Build report screen (verdict probability, argument weakness, recommendations).
- [ ] Build agent interaction panel for post-simulation chat.

### Acceptance criteria
- User can create simulation from dashboard and monitor completion.
- Progress updates render live without manual refresh.
- Completed simulations show report data with downloadable artifact links.

### Risks
- Risk: UX drift from existing dashboard interaction patterns.
- Mitigation: reuse existing dashboard shells/components and style tokens.

---

## Milestone F: Real-Time Updates and Event Streaming

### Objective
Provide reliable live progress and event feeds for long-running simulations.

### Files
- Create: `apps/api/modules/simulations/stream.py`
- Create: `apps/web/src/lib/simulations/stream.ts`
- Modify: `apps/web/src/components/dashboard/simulations/*`

### Tasks
- [ ] Implement SSE endpoint for simulation progress stream.
- [ ] Implement frontend stream client with reconnect and backoff.
- [ ] Add event dedupe logic and sequence IDs.
- [ ] Add fallback polling if stream is unavailable.
- [ ] Add stream health metrics.

### Acceptance criteria
- Progress stream remains stable during long runs.
- Reconnect restores state after transient disconnect.
- No duplicate events shown in UI timeline.

### Risks
- Risk: stream fan-out pressure under load.
- Mitigation: lightweight payloads + event retention window + polling fallback.

---

## Milestone G: Security, Compliance, and Cost Controls

### Objective
Meet production readiness requirements for legal-sensitive workloads.

### Files
- Create: `apps/api/modules/simulations/security.py`
- Create: `apps/api/modules/simulations/cost_guardrails.py`
- Modify: deployment/env docs
- Create: `apps/api/security/simulations-threat-model.md`

### Tasks
- [ ] Enforce per-plan limits (agent counts, runs/month, retention).
- [ ] Add content and artifact access controls by firm and role.
- [ ] Add audit logging for create/start/cancel/inject/report-download.
- [ ] Add PII-safe logging and redaction policy.
- [ ] Add per-simulation token/compute cost telemetry and budget caps.

### Acceptance criteria
- Plan limits are enforced in API and UI.
- Sensitive artifacts are inaccessible across firms.
- Audit trails are queryable for support/compliance checks.

### Risks
- Risk: hidden cost spikes from unbounded simulation configs.
- Mitigation: hard caps + adaptive defaults + cost pre-check before enqueue.

---

## Milestone H: Test, Load, and Launch Readiness

### Objective
Validate correctness, resiliency, and launch safety before enabling all customers.

### Files
- Create: `apps/api/tests/modules/simulations/*`
- Create: `apps/web/src/components/dashboard/simulations/__tests__/*`
- Create: `apps/api/tests/integration/simulations_e2e/*`
- Create: `docs/runbooks/simulations-incident-runbook.md`

### Tasks
- [ ] Unit tests: schema validation, service logic, state machine transitions.
- [ ] Integration tests: create -> run -> report happy path and failure paths.
- [ ] Multi-tenant tests: cross-firm access denied.
- [ ] Load tests: queue depth, run latency, stream reliability.
- [ ] Incident runbook and rollback strategy.

### Acceptance criteria
- Test suite passes for core simulation workflows.
- Load profile stays within target latency and failure thresholds.
- Operational runbooks are available and reviewed.

### Risks
- Risk: untested cancellation/retry edge cases.
- Mitigation: dedicated chaos scenarios in integration tests.

---

## 4. Success Metrics (Launch Gate)

### Functional
- Simulation completion success rate >= 95% for valid inputs.
- Median time from submit to report <= 12 minutes for target tier size.
- Report retrieval and artifact download success >= 99%.

### Reliability
- Worker crash recovery with no orphaned jobs.
- Stream reconnect recovers state within 5 seconds.
- Zero cross-tenant data leakage incidents.

### Cost
- Track per-simulation cost telemetry for 100% of runs.
- Stay within target simulation COGS bands defined in strategy docs.

### Security
- All simulation endpoints protected by JWT + firm checks.
- Audit logs generated for every high-risk action.

---

## 5. Risk Register (Top 10)

1. Engine coupling risk with MiroFish internals.
2. Queue backlog under burst load.
3. Incomplete cancellation semantics.
4. Cross-tenant artifact access bugs.
5. Schema drift between environments.
6. Frontend race conditions in stream rendering.
7. Hidden token cost spikes from large runs.
8. Slow report generation blocking completion SLA.
9. Inconsistent status transitions from retried jobs.
10. Operational blind spots without per-stage metrics.

Each risk must have an owner, detection signal, and mitigation check before GA.

---

## 6. Execution Order (Recommended)

1. Milestone A
2. Milestone B
3. Milestone C
4. Milestone D
5. Milestone E
6. Milestone F
7. Milestone G
8. Milestone H

Do not start frontend-heavy implementation before Milestones A-C are validated in staging.

---

## 7. Implementation Cadence

- Work in small vertical increments with mergeable PRs.
- Validate each milestone with demo-ready evidence before moving on.
- Keep feature flags for incomplete modules.

Recommended PR slicing:
- PR-1: DB + API contracts
- PR-2: Queue/workers + state machine
- PR-3: MiroFish adapter + artifacts
- PR-4: Simulations UI list/wizard
- PR-5: Progress + report + agents
- PR-6: Security/cost controls + tests + runbooks

---

## 8. Definition of Done (Product-Ready Simulations)

Simulations section is considered production-ready when all are true:
- End-to-end flow works from create to report in dashboard.
- Multi-tenant isolation validated by automated tests.
- Retry/cancel/recovery behavior proven in staging.
- Stream and polling fallback both verified.
- Cost, audit, and security controls active.
- Runbook available for on-call and incident response.

---

## 9. Immediate Next Action

Start Milestone A and Milestone B in parallel discovery mode:
- Finalize simulation schema and RLS
- Finalize API contracts and endpoint list

Then begin implementation with Milestone A first, followed by B.
