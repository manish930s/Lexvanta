# Lexvanta Simulations Implementation Guide + Current Issues (April 2026)

## 1. Why this document exists
This file explains:
- How the Simulations feature is currently implemented in this repository.
- The system design and data flow from dashboard request to final report.
- What errors we have faced in live verification (timeouts, startup problems, schema mismatches), what is fixed, and what is still a risk.

### 1.1 Plain-English answer to "why it keeps loading"
If you see the simulations page stuck on loading, it is usually one of these 3 reasons:

1. The simulation is still in `running`, but MiroFish round progress is moving very slowly.
  - Example from current live state: one run is at about `75%` and repeatedly reporting around `15/20` rounds.
  - This means it is not completed yet, so UI keeps showing progress.

2. One active run is occupying the simulation worker, so new simulations remain `queued`.
  - Example from current live state: a newer simulation is still `queued` with `prepare` job unclaimed because another simulation `run` job is still `processing`.

3. Frontend progress requests are unauthorized (`401`), so UI cannot fetch fresh status and appears stuck.
  - Current API logs show repeated `401 Unauthorized` for:
    - `GET /api/v1/simulations/{id}`
    - `GET /api/v1/simulations/{id}/progress/stream`

So in short: the system is not fully dead. It is a mix of long-running engine work + queue blocking + intermittent auth fetch failures in the dashboard.

### 1.2 Fast symptom-to-cause map

| What you see | What it usually means | What to check first |
|---|---|---|
| Spinner/"loading" for a long time on one simulation | Active run has not reached terminal state yet (`completed`/`failed`) | `simulations.status`, latest `simulation_events` |
| New simulation stays queued forever | Worker is busy/stuck on older run | `simulation_jobs` (`run=processing`, newer `prepare=queued`) |
| Progress panel never updates | Browser calls not authenticated | API logs for `401` on simulation endpoints |
| Random pauses/reconnects in UI | API restarted by `--reload` while files changed | Uvicorn log: `WatchFiles detected changes... Reloading...` |

### 1.3 What to do right now (practical order)

1. Fix auth first (to remove fake-loading due `401`):
  - Sign out and sign in again in dashboard.
  - Reopen simulation page and confirm API calls are not `401`.

2. Let only one simulation run at a time until stability improves:
  - If one run is `processing`, newer runs will wait in `queued`.

3. If current round does not change for 10-15 minutes:
  - Treat it as stalled run.
  - Stop that simulation in MiroFish/API, mark the job failed/retry, then start a fresh run.

4. Keep workers single-instance:
  - exactly one `simulation_worker`
  - exactly one `report_worker`

5. Avoid editing files while running API in `--reload` during E2E checks:
  - reload interrupts active requests and can look like hanging.

---

## 2. Current implementation map in this codebase

### 2.1 Main modules
- API router: `apps/api/modules/simulations/router.py`
- Simulation worker (prepare + run): `apps/api/workers/simulation_worker.py`
- Report worker (report + artifact persist): `apps/api/workers/report_worker.py`
- Engine adapter (MiroFish HTTP integration): `apps/api/modules/simulations/engine_adapter.py`
- State transitions/events: `apps/api/modules/simulations/state_machine.py`
- Queue helpers: `apps/api/core/queue.py`
- Core settings/env defaults: `apps/api/core/config.py`

### 2.2 Runtime components
- Frontend dashboard (Next.js) calls API.
- FastAPI receives request, writes DB records, enqueues jobs.
- Simulation worker processes `prepare` and `run` jobs.
- Report worker processes `report` jobs.
- MiroFish backend handles graph/simulation/report generation.
- Supabase stores simulation rows, jobs, events, reports, artifacts.

---

## 3. System design (actual flow)

```mermaid
flowchart TD
    A[User dashboard] --> B[POST /api/v1/simulations]
    B --> C[(simulations table)]
    B --> D[(simulation_configs table)]
    B --> E[(simulation_jobs: prepare queued)]

    E --> F[simulation_worker claims prepare]
    F --> G[MiroFish prepare pipeline]
    G --> H[(simulation_events + metadata)]
    H --> I[(simulation_jobs: run queued)]

    I --> J[simulation_worker claims run]
    J --> K[MiroFish run start+poll]
    K --> L[(simulation status -> reporting)]
    L --> M[(simulation_jobs: report queued)]

    M --> N[report_worker claims report]
    N --> O[MiroFish report generate+poll+download]
    O --> P[(simulation_reports upsert)]
    O --> Q[(simulation_artifacts: md/json)]
    P --> R[(simulation status -> completed)]

    O --> S{error/timeout?}
    S -->|yes| T[fallback report generated]
    T --> P
```

---

## 4. End-to-end request lifecycle (detailed)

### Step 1: Create simulation
When frontend sends create request:
1. API validates payload (`SimulationCreate`).
2. Inserts row into `simulations` with status `queued`.
3. Inserts row into `simulation_configs`.
4. Appends event `simulation_queued`.
5. Enqueues `prepare` job in `simulation_jobs`.

### Step 2: Prepare job
Simulation worker loop:
1. Claims oldest queued `prepare` job.
2. Transitions simulation `queued -> preparing`.
3. Loads case documents from storage.
4. If no supported source docs exist, generates synthetic markdown case-context doc.
5. Calls MiroFish adapter `prepare_simulation()`:
   - ontology generate
   - graph build
   - simulation create
   - simulation prepare
6. Stores MiroFish IDs in simulation metadata.
7. Marks prepare job complete.
8. Enqueues `run` job.

### Step 3: Run job
Simulation worker:
1. Claims queued `run` job.
2. Transitions simulation `preparing -> running`.
3. Calls adapter `start_and_wait()`.
4. Polls MiroFish run status; writes progress events.
5. Stores final run metadata.
6. Transitions simulation to `reporting`.
7. Marks run job complete.
8. Enqueues `report` job.

### Step 4: Report job
Report worker:
1. Claims queued `report` job.
2. Calls adapter `generate_report()`:
   - POST report generate
   - poll report task status
   - fetch report payload
   - download markdown report
3. Uploads markdown/json artifacts to Supabase storage.
4. Upserts `simulation_reports` row.
5. Updates simulation metadata (report id/status/source).
6. Transitions simulation `reporting -> completed`.

### Step 5: Fallback behavior
If report generation throws any exception (including timeout):
1. Worker builds fallback report payload.
2. Uploads fallback markdown/json artifacts.
3. Upserts report row with `source=fallback` and reason.
4. Still marks simulation completed (pipeline continuity).

---

## 5. Data model used by current implementation

### Core tables used in this flow
- `simulations`
  - status, progress stage, metadata, engine ids
- `simulation_configs`
  - per-simulation config payload
- `simulation_jobs`
  - queued/processing/retrying/completed/failed per job type (`prepare`, `run`, `report`)
- `simulation_events`
  - ordered progress and stage events
- `simulation_reports`
  - final structured report record
- `simulation_artifacts`
  - report markdown/json storage metadata

### Status transitions
Defined in state machine:
- `queued -> preparing -> running -> reporting -> completed`
- failure path: any stage -> `failed`
- cancel path: open stage -> `cancelled`

### Retry logic
For job failures:
- attempts increment on claim
- if attempts remain: status `retrying`, exponential backoff (`2^attempt_count` minutes)
- retry jobs are requeued when `next_retry_at <= now`
- if max attempts reached: job `failed`, simulation `failed`

---

## 6. Timeout and reliability controls

### Effective timeout controls
- `settings.mirofish_timeout_seconds`: HTTP request timeout for direct calls.
- `settings.mirofish_task_timeout_seconds`: polling task timeout default.
- `settings.mirofish_run_timeout_seconds`: run stage timeout default.

### Report worker timeout resolution (current code)
Report worker now resolves timeout in this order:
1. `REPORT_TASK_TIMEOUT_SECONDS`
2. `LEXVANTA_REPORT_TASK_TIMEOUT_SECONDS`
3. fallback to `settings.mirofish_task_timeout_seconds`

Current effective value after recent fix was verified as `7200` seconds.

---

## 7. Errors we faced in live validation (important)

## 7.1 Report timeout causing fallback (main issue)
What happened:
- MiroFish report generation stayed in progress too long.
- Adapter polling exceeded timeout and raised: `report task timed out after N seconds`.
- Report worker caught exception and generated fallback report.

Impact:
- Simulation completed, but report source was fallback (not full MiroFish narrative).

Current mitigation:
- Increased effective report timeout to 7200s.
- Added support for both timeout env var names to avoid config mismatch.

Remaining risk:
- If upstream model latency is very high, fallback can still happen.

## 7.2 Storage bucket not found (resolved)
What happened:
- Artifact upload failed with `Bucket not found`.

Fix applied:
- Created missing `documents` bucket.
- Report markdown/json uploads now succeed.

## 7.3 Startup and process path errors (operational)
What happened:
- `run.py` executed from wrong directory caused file-not-found.
- Workers executed as scripts (`workers/simulation_worker.py`) caused import/runtime issues.
- Multiple stale MiroFish/worker processes caused unpredictable behavior.

Fix applied:
- Start MiroFish from backend directory.
- Start workers with module mode (`python -m ...`).
- Kill stale duplicates before clean restart.

## 7.4 Payload/auth mismatches in ad-hoc test scripts
Observed during manual validation scripts:
- JWT without `email` claim -> unauthorized.
- invalid `simulation_type` value (`strategy`) -> 422 validation error.
- ad-hoc scripts querying non-existent columns in this DB variant (`cases.user_id`, `simulations.stage`, `simulation_artifacts.file_path`).

Notes:
- These were script compatibility issues, not core worker pipeline bugs.

---

## 8. Correct local runbook (known-good commands)

From repository root:

### API
```powershell
Set-Location apps/api
c:/python314/python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### MiroFish backend
```powershell
Set-Location MiroFish/backend
../.venv311/Scripts/python.exe run.py
```

### Simulation worker
```powershell
Set-Location apps/api
c:/python314/python.exe -m workers.simulation_worker
```

### Report worker
```powershell
Set-Location apps/api
$env:REPORT_TASK_TIMEOUT_SECONDS='7200'
c:/python314/python.exe -m workers.report_worker
```

---

## 9. What to build next for production-grade stability

1. Distinguish status `completed_with_fallback` from `completed` for transparency.
2. Add stage duration telemetry (`prepare_seconds`, `run_seconds`, `report_seconds`) in simulation metadata.
3. Add MiroFish task heartbeat and timeout reason classification (network timeout vs provider timeout vs bad payload).
4. Add worker health endpoint/process watchdog to prevent duplicate/stale workers.
5. Add report regeneration endpoint: rerun full report for simulations completed with fallback.
6. Add alerting when fallback rate exceeds threshold (example: >10% daily).

---

## 10. Simple summary for non-technical understanding
- The simulation feature is already end-to-end functional.
- It is built as an async pipeline: API -> queue -> workers -> MiroFish -> report/artifacts.
- Biggest practical issue has been long report generation timeouts.
- System now avoids hard failure by generating fallback reports, and timeout defaults are improved.
- The "only loading" complaint usually means one run is still busy (or stalled) while newer jobs queue behind it, and/or frontend polling is failing with `401`.
- Next work is quality hardening so full MiroFish report completes more consistently, fallback is rare, and loading states are clearly explained in UI.

---

## 11. Current live status snapshot (for this repository right now)

At the time of this update:
- Core services are up (`MiroFish`, `API`, `Frontend`).
- One simulation is actively `running` and reporting progress around `15/20` rounds.
- A newer simulation is still `queued` because the worker is occupied by the active run.
- API logs show repeated `401` for simulation progress endpoints from browser requests.

This is why the product can look like it is "not analyzing anything" even though backend work is partially active.

---

## 12. Minimal verification checklist when loading happens

- [ ] `http://localhost:5001/health` returns 200
- [ ] `http://localhost:8000/health` returns 200
- [ ] Exactly one simulation worker process is running
- [ ] Exactly one report worker process is running
- [ ] Active simulation has recent `simulation_run_progress` events with changing `current_round`
- [ ] Browser simulation API calls are not returning `401`
- [ ] If active round is unchanged for >15 min, stop and restart that run
