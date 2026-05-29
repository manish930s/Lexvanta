# Lexvanta Simulations — Production Fix + Superpower Implementation Guide
## Complete Instructions for GPT Codex (April 2026)

---

> **What this document is:** A complete, no-gap implementation guide for making the Simulations feature production-grade and genuinely powerful. Every problem is diagnosed, every fix is specified with exact code, and every superpower feature is described in enough detail that an AI coding assistant can implement it without asking questions.

> **Current state summary:** The end-to-end pipeline is already built and functional (API → queue → simulation_worker → MiroFish → report_worker → Supabase). The main problems are: (1) report generation timeouts causing silent fallbacks, (2) no real-time progress visible to users, (3) no frontend routes for the simulation feature, (4) missing production hardening. This document fixes all of that and adds powerful features on top.

---

## Table of Contents

1. [Plain English Explanation — What You Have and What's Broken](#1-plain-english-explanation)
2. [Critical Bug Fixes — Do These First](#2-critical-bug-fixes)
3. [Backend Superpower: Report Quality Enhancement](#3-backend-superpower-report-quality)
4. [Backend Superpower: Real-Time SSE Progress Streaming](#4-sse-progress-streaming)
5. [Backend Superpower: God's Eye Variable Injection](#5-gods-eye-variable-injection)
6. [Backend Superpower: Agent Chat Interface](#6-agent-chat-interface)
7. [Backend Superpower: PDF Report Export](#7-pdf-report-export)
8. [Backend Superpower: Simulation Comparison (Version Control)](#8-simulation-comparison)
9. [Frontend: /dashboard/simulations Route](#9-frontend-simulations-route)
10. [Frontend: Simulation Wizard](#10-frontend-simulation-wizard)
11. [Frontend: Live Progress View](#11-frontend-live-progress-view)
12. [Frontend: Report Dashboard](#12-frontend-report-dashboard)
13. [Frontend: Agent Chat UI](#13-frontend-agent-chat-ui)
14. [New Database Migrations Required](#14-new-database-migrations)
15. [Environment Variables Checklist](#15-environment-variables-checklist)
16. [Worker Process Management](#16-worker-process-management)
17. [Testing Checklist](#17-testing-checklist)
18. [Production Deployment Runbook](#18-production-deployment-runbook)

---

## 1. Plain English Explanation

### What You Already Have (Working)

You have built a complete backend pipeline. Here is what each piece does:

**`apps/api/modules/simulations/router.py`** — The API that receives simulation creation requests from the frontend. It validates the request, creates database records, and puts a job in the queue.

**`apps/api/workers/simulation_worker.py`** — A background process (runs separately from the API) that picks up jobs from the queue. It calls MiroFish to actually run the simulation. It handles the `prepare` step (build the knowledge graph from documents) and the `run` step (run the agents).

**`apps/api/workers/report_worker.py`** — Another background process that picks up the report job after the simulation finishes. It calls MiroFish to generate the prediction report, downloads it, and saves it to Supabase.

**`apps/api/modules/simulations/engine_adapter.py`** — The adapter that handles all HTTP calls to MiroFish. MiroFish runs as a completely separate service (separate Python process on a different port).

**`apps/api/modules/simulations/state_machine.py`** — Tracks the status of each simulation: queued → preparing → running → reporting → completed.

### What Is Broken and Why

**Problem 1: Report timeouts → fallback reports (main issue)**
MiroFish's report generation step calls an LLM to write a detailed analysis report. When many agents ran and there is a lot of data to analyze, this LLM call can take a very long time. If it takes longer than the timeout setting, the report_worker gives up and generates a "fallback" report — which is a much weaker, template-based report without the real AI analysis. The user gets a completed simulation but a low-quality report without knowing it was a fallback.

**Problem 2: No real-time progress for users**
The simulation takes 3–15 minutes. Right now, users see nothing while it runs — no progress bar, no live updates, no indication of which stage it's in. This makes the product feel broken even when it's working perfectly.

**Problem 3: No frontend**
The entire simulation feature has no frontend routes. Users cannot create simulations, see their list, watch progress, or view reports through the UI. The backend is built but there is no way to use it.

**Problem 4: No completed_with_fallback status**
When a simulation completes with a fallback report, the status shows as `completed` — same as a simulation that got a full AI report. Users and developers cannot tell the difference. This needs its own status so users can request a re-run of just the report step.

**Problem 5: No worker health monitoring**
If a worker process crashes, no one knows. Simulations pile up in the queue with no worker to process them, and users see their simulations stuck in `queued` or `running` forever.

---

## 2. Critical Bug Fixes — Do These First

### Fix 1: Distinguish fallback vs. full report in status

**File to modify:** `apps/api/modules/simulations/state_machine.py`

**Problem:** Both fallback-completed and full-completed simulations have `status = 'completed'`. Users and developers cannot tell them apart.

**Fix:** Add a new status value `completed_with_fallback`.

```python
# In state_machine.py, update the allowed statuses list/enum

VALID_STATUSES = [
    "queued",
    "preparing", 
    "running",
    "reporting",
    "completed",           # Full MiroFish report — best quality
    "completed_with_fallback",  # ADD THIS — fallback report used
    "failed",
    "cancelled"
]

# Add a new method to the state machine class
def transition_to_completed_with_fallback(self, simulation_id: str, reason: str):
    """
    Called when the simulation finishes but used a fallback report.
    Different from 'completed' so users and dashboards can distinguish.
    """
    self._update_status(
        simulation_id=simulation_id,
        new_status="completed_with_fallback",
        metadata_update={
            "fallback_reason": reason,
            "report_source": "fallback",
            "completed_at": datetime.utcnow().isoformat()
        }
    )
    self._append_event(
        simulation_id=simulation_id,
        event_type="completed_with_fallback",
        data={"reason": reason}
    )
```

**File to modify:** `apps/api/workers/report_worker.py`

**Problem:** In the fallback exception handler, the code calls `transition_to_completed` when it should call `transition_to_completed_with_fallback`.

**Fix:** Find the `except` block that handles report generation failure and change the transition:

```python
# FIND this pattern in report_worker.py (the fallback handler):
except Exception as e:
    logger.error(f"Report generation failed: {e}")
    # ... builds fallback report ...
    # ... upserts fallback report ...
    
    # CHANGE THIS LINE from:
    await state_machine.transition_to_completed(simulation_id)
    
    # TO THIS:
    await state_machine.transition_to_completed_with_fallback(
        simulation_id=simulation_id,
        reason=str(e)[:500]  # Truncate long error messages
    )
```

**Also update** the Supabase `simulations` table to allow the new status value:

```sql
-- Migration: allow new status value
ALTER TABLE simulations 
DROP CONSTRAINT IF EXISTS simulations_status_check;

ALTER TABLE simulations 
ADD CONSTRAINT simulations_status_check 
CHECK (status IN (
    'queued', 'preparing', 'running', 'reporting',
    'completed', 'completed_with_fallback', 'failed', 'cancelled'
));
```

---

### Fix 2: Increase and unify timeout configuration

**File to modify:** `apps/api/core/config.py`

**Problem:** Multiple timeout environment variable names exist (`REPORT_TASK_TIMEOUT_SECONDS` and `LEXVANTA_REPORT_TASK_TIMEOUT_SECONDS`) and the code was checking them in different places, leading to the effective timeout being shorter than expected.

**Fix:** Consolidate all timeout settings in one place in config.py and make them all read from a single canonical variable name:

```python
# In apps/api/core/config.py, replace all timeout settings with:

class Settings(BaseSettings):
    # ================================================================
    # MiroFish timeout settings (all in seconds)
    # ================================================================
    
    # HTTP request timeout for any single MiroFish API call
    # Increase if MiroFish is on a slow machine or cold starts
    mirofish_http_timeout: int = Field(
        default=120,
        env="LEXVANTA_MIROFISH_HTTP_TIMEOUT"
    )
    
    # Prepare stage timeout: ontology + graph build + agent setup
    # This is rarely slow — 10 minutes is very generous
    mirofish_prepare_timeout: int = Field(
        default=600,
        env="LEXVANTA_PREPARE_TIMEOUT"
    )
    
    # Run stage timeout: actual simulation execution
    # 500 agents × 100 steps at ~2 steps/second = ~250 seconds
    # Give generous buffer for slow LLM responses
    mirofish_run_timeout: int = Field(
        default=1800,  # 30 minutes
        env="LEXVANTA_RUN_TIMEOUT"
    )
    
    # Report generation timeout: ReportAgent LLM call
    # This is the slow one — ReportAgent calls premium LLM once
    # with the full simulation data. Allow 2 hours for safety.
    mirofish_report_timeout: int = Field(
        default=7200,  # 2 hours
        env="LEXVANTA_REPORT_TIMEOUT"
    )
    
    # Poll interval for checking MiroFish task status (seconds)
    mirofish_poll_interval: int = Field(
        default=5,
        env="LEXVANTA_POLL_INTERVAL"
    )
```

**File to modify:** `apps/api/workers/report_worker.py`

**Fix:** Replace all direct reads of `REPORT_TASK_TIMEOUT_SECONDS` and `LEXVANTA_REPORT_TASK_TIMEOUT_SECONDS` with the settings object:

```python
# At the top of report_worker.py, ensure this import:
from core.config import settings

# Replace all timeout reads like this:
# OLD: timeout = int(os.getenv("REPORT_TASK_TIMEOUT_SECONDS") or 
#                   os.getenv("LEXVANTA_REPORT_TASK_TIMEOUT_SECONDS") or 
#                   settings.mirofish_task_timeout_seconds)
# NEW:
timeout = settings.mirofish_report_timeout

# In the engine_adapter.py, update any hardcoded poll timeouts:
# OLD: await self._poll_task(task_id, timeout=3600)
# NEW: await self._poll_task(task_id, timeout=settings.mirofish_report_timeout)
```

---

### Fix 3: Prevent duplicate worker processes

**Problem:** Multiple worker processes accidentally started can claim the same job, causing conflicts, duplicate work, and data corruption.

**New file to create:** `apps/api/workers/worker_lock.py`

```python
# apps/api/workers/worker_lock.py
"""
Worker process lock: ensures only ONE instance of each worker type runs.
Uses a PID file in /tmp. If the PID file exists and the process is alive,
the new worker exits immediately. If the PID file exists but the process
is dead (stale lock), the new worker takes over.
"""
import os
import sys
import signal
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

class WorkerLock:
    """
    Ensures only one instance of a named worker process runs at a time.
    
    Usage:
        lock = WorkerLock("simulation_worker")
        if not lock.acquire():
            print("Another simulation_worker is already running. Exiting.")
            sys.exit(0)
        
        try:
            run_worker_main_loop()
        finally:
            lock.release()
    """
    
    def __init__(self, worker_name: str):
        self.worker_name = worker_name
        self.pid_file = Path(f"/tmp/lexvanta_{worker_name}.pid")
        self.acquired = False
    
    def acquire(self) -> bool:
        """
        Try to acquire the lock. Returns True if acquired, False if another
        worker is already running.
        """
        if self.pid_file.exists():
            existing_pid = self._read_pid()
            if existing_pid and self._is_process_alive(existing_pid):
                logger.warning(
                    f"Worker {self.worker_name} already running as PID {existing_pid}. "
                    f"This process will exit."
                )
                return False
            else:
                logger.info(
                    f"Stale PID file found for {self.worker_name} "
                    f"(PID {existing_pid} is dead). Taking over."
                )
                self.pid_file.unlink(missing_ok=True)
        
        # Write our PID
        self.pid_file.write_text(str(os.getpid()))
        self.acquired = True
        logger.info(f"Worker lock acquired for {self.worker_name} (PID {os.getpid()})")
        return True
    
    def release(self):
        """Release the lock by removing the PID file."""
        if self.acquired and self.pid_file.exists():
            try:
                pid_in_file = self._read_pid()
                if pid_in_file == os.getpid():  # Only delete our own PID file
                    self.pid_file.unlink(missing_ok=True)
                    logger.info(f"Worker lock released for {self.worker_name}")
            except Exception as e:
                logger.error(f"Error releasing worker lock: {e}")
    
    def _read_pid(self) -> int | None:
        try:
            return int(self.pid_file.read_text().strip())
        except (ValueError, FileNotFoundError):
            return None
    
    def _is_process_alive(self, pid: int) -> bool:
        try:
            os.kill(pid, 0)  # Signal 0 = check if process exists
            return True
        except ProcessLookupError:
            return False
        except PermissionError:
            return True  # Process exists but we don't own it
```

**File to modify:** `apps/api/workers/simulation_worker.py`

Add lock at the top of the `main()` or `run()` function:

```python
from workers.worker_lock import WorkerLock
import signal
import sys

def main():
    lock = WorkerLock("simulation_worker")
    if not lock.acquire():
        sys.exit(0)
    
    # Handle graceful shutdown — release lock on SIGTERM/SIGINT
    def handle_shutdown(signum, frame):
        logger.info("Simulation worker shutting down gracefully...")
        lock.release()
        sys.exit(0)
    
    signal.signal(signal.SIGTERM, handle_shutdown)
    signal.signal(signal.SIGINT, handle_shutdown)
    
    try:
        asyncio.run(run_worker_loop())
    finally:
        lock.release()

if __name__ == "__main__":
    main()
```

Do the same in `report_worker.py` with `WorkerLock("report_worker")`.

---

### Fix 4: Add simulation_events table for progress tracking

**Problem:** The `simulation_events` table might not have all the fields needed for SSE streaming. Verify and update.

**Migration SQL:**

```sql
-- Ensure simulation_events table has everything needed for SSE streaming
-- Run this as a safe migration (CREATE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS)

CREATE TABLE IF NOT EXISTS simulation_events (
    id BIGSERIAL PRIMARY KEY,
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    -- Event types used by the system:
    -- 'simulation_queued', 'preparing_started', 'graph_built',
    -- 'agents_generated', 'run_started', 'run_progress',
    -- 'reporting_started', 'report_generated', 'completed',
    -- 'completed_with_fallback', 'failed', 'cancelled',
    -- 'variable_injected', 'stage_duration'
    data JSONB DEFAULT '{}',
    -- For run_progress events, data includes:
    -- {step, total_steps, progress_pct, current_verdict_probability}
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for efficient polling by simulation_id and timestamp
CREATE INDEX IF NOT EXISTS idx_sim_events_sim_id_created 
    ON simulation_events(simulation_id, created_at DESC);

-- Index for org isolation
CREATE INDEX IF NOT EXISTS idx_sim_events_org_id 
    ON simulation_events(org_id);

-- RLS
ALTER TABLE simulation_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'simulation_events' 
        AND policyname = 'sim_events_org_isolation'
    ) THEN
        CREATE POLICY sim_events_org_isolation ON simulation_events
            USING (org_id = current_setting('app.current_org_id', true)::UUID);
    END IF;
END $$;
```

---

## 3. Backend Superpower: Report Quality Enhancement

### The Problem With Fallback Reports

When MiroFish's report generation times out, you get a fallback report. The fallback is a template with generic text — it doesn't reflect what actually happened in the simulation. Users pay for a real analysis and get a template. This is the biggest quality problem.

### Solution: Layered Report Strategy

Instead of binary (full MiroFish report OR fallback), implement a 3-tier approach:

- **Tier 1: Full MiroFish report** — MiroFish ReportAgent runs successfully, generates full narrative analysis
- **Tier 2: Structured data report** — If MiroFish report times out but simulation data is available, generate the report ourselves using the simulation event logs + Claude Sonnet
- **Tier 3: Fallback** — Only if simulation data is also unavailable

**New file to create:** `apps/api/modules/simulations/report_synthesizer.py`

```python
# apps/api/modules/simulations/report_synthesizer.py
"""
Tier 2 report synthesizer: generates a high-quality structured report
from simulation event logs when MiroFish ReportAgent is unavailable.

This runs when MiroFish report generation times out but we have
simulation_events data in the database.

This is NOT the fallback — it uses the actual simulation data and Claude
Sonnet to generate a real analysis. Quality is close to Tier 1.
"""
import json
import logging
from typing import Optional
from anthropic import AsyncAnthropic

logger = logging.getLogger(__name__)
anthropic = AsyncAnthropic()


class ReportSynthesizer:
    """
    Synthesizes a prediction report from simulation event data.
    Called when MiroFish ReportAgent is unavailable/timed out.
    """
    
    async def synthesize(
        self,
        simulation_id: str,
        simulation_events: list[dict],
        simulation_config: dict,
        case_summary: str
    ) -> dict:
        """
        Generate a structured report from simulation event data.
        
        Args:
            simulation_id: The simulation UUID
            simulation_events: List of all simulation_events rows for this simulation
            simulation_config: The simulation configuration (jurisdiction, agent_count, etc.)
            case_summary: Brief summary of the case documents
        
        Returns:
            Structured report dict compatible with simulation_reports table schema
        """
        
        # Extract key data from events
        progress_events = [e for e in simulation_events if e["event_type"] == "run_progress"]
        stage_events = [e for e in simulation_events if e["event_type"] in [
            "graph_built", "agents_generated", "run_started", 
            "reporting_started", "variable_injected"
        ]]
        
        # Calculate verdict probability from final progress events
        verdict_probability = self._extract_verdict_probability(progress_events)
        
        # Get argument weakness data if available in events
        argument_data = self._extract_argument_data(simulation_events)
        
        # Get variable injection impacts
        injection_impacts = self._extract_injection_impacts(simulation_events)
        
        # Generate full narrative using Claude Sonnet
        narrative = await self._generate_narrative(
            verdict_probability=verdict_probability,
            argument_data=argument_data,
            injection_impacts=injection_impacts,
            simulation_config=simulation_config,
            case_summary=case_summary,
            progress_summary=self._summarize_progress(progress_events)
        )
        
        # Build settlement recommendation
        settlement_rec = self._calculate_settlement_recommendation(verdict_probability)
        
        return {
            "simulation_id": simulation_id,
            "verdict_probability_plaintiff": verdict_probability,
            "verdict_probability_defendant": round(1 - verdict_probability, 4),
            "confidence_interval_low": max(0.0, round(verdict_probability - 0.12, 4)),
            "confidence_interval_high": min(1.0, round(verdict_probability + 0.12, 4)),
            "settlement_recommendation": settlement_rec,
            "argument_weaknesses": argument_data,
            "strategic_recommendations": narrative["recommendations"],
            "executive_summary": narrative["executive_summary"],
            "full_report_text": narrative["full_text"],
            "injection_impact_summary": injection_impacts,
            "report_source": "synthesized",  # Not fallback, not full MiroFish
            "report_quality": "tier_2"
        }
    
    def _extract_verdict_probability(self, progress_events: list[dict]) -> float:
        """Get the final verdict probability from progress events."""
        if not progress_events:
            return 0.50  # Default to 50/50 if no data
        
        # Sort by created_at and get the last progress event
        sorted_events = sorted(progress_events, key=lambda e: e["created_at"])
        last_event = sorted_events[-1]
        
        # Try to get verdict probability from event data
        prob = last_event.get("data", {}).get("current_verdict_probability")
        if prob is not None:
            return round(float(prob), 4)
        
        return 0.50
    
    def _extract_argument_data(self, events: list[dict]) -> list[dict]:
        """Extract argument weakness data from simulation events if available."""
        argument_events = [e for e in events if e["event_type"] == "argument_analysis"]
        
        if argument_events:
            return argument_events[-1].get("data", {}).get("arguments", [])
        
        # Return empty if no argument data (will be noted in report)
        return []
    
    def _extract_injection_impacts(self, events: list[dict]) -> list[dict]:
        """Extract variable injection impacts from events."""
        injection_events = [e for e in events if e["event_type"] == "variable_injected"]
        
        impacts = []
        for event in injection_events:
            data = event.get("data", {})
            impacts.append({
                "injection_text": data.get("injection_text", ""),
                "injection_type": data.get("injection_type", ""),
                "probability_before": data.get("probability_before"),
                "probability_after": data.get("probability_after"),
                "applied_at_step": data.get("applied_at_step")
            })
        
        return impacts
    
    def _calculate_settlement_recommendation(self, verdict_probability: float) -> str:
        if verdict_probability > 0.65:
            return "SETTLE"
        elif verdict_probability < 0.40:
            return "FIGHT"
        else:
            return "UNCERTAIN"
    
    def _summarize_progress(self, progress_events: list[dict]) -> str:
        """Create a human-readable summary of how the simulation progressed."""
        if not progress_events:
            return "Simulation completed with no detailed progress data available."
        
        sorted_events = sorted(progress_events, key=lambda e: e["created_at"])
        
        # Get start and end probabilities
        start_prob = sorted_events[0].get("data", {}).get("current_verdict_probability", 0.5)
        end_prob = sorted_events[-1].get("data", {}).get("current_verdict_probability", 0.5)
        total_steps = sorted_events[-1].get("data", {}).get("total_steps", "unknown")
        
        direction = "increased" if end_prob > start_prob else "decreased"
        change = abs(end_prob - start_prob)
        
        return (
            f"Simulation ran {total_steps} steps. Plaintiff verdict probability "
            f"{direction} from {int(start_prob*100)}% to {int(end_prob*100)}% "
            f"(change: {int(change*100)} percentage points)."
        )
    
    async def _generate_narrative(
        self,
        verdict_probability: float,
        argument_data: list[dict],
        injection_impacts: list[dict],
        simulation_config: dict,
        case_summary: str,
        progress_summary: str
    ) -> dict:
        """Generate strategic narrative using Claude Sonnet."""
        
        # Format argument weaknesses
        if argument_data:
            arg_text = "\n".join([
                f"- '{a.get('argument_text', 'Argument')}': "
                f"{int(a.get('resistance_score', 0)*100)}% resistance"
                for a in sorted(argument_data, 
                               key=lambda x: x.get("resistance_score", 0), 
                               reverse=True)[:5]
            ])
        else:
            arg_text = "Detailed argument breakdown not available for this simulation."
        
        # Format injection impacts
        if injection_impacts:
            inj_text = "\n".join([
                f"- Injection '{i.get('injection_type')}': "
                f"{i.get('injection_text', '')} → probability changed by "
                f"{round((i.get('probability_after', 0) - i.get('probability_before', 0)) * 100, 1)}%"
                for i in injection_impacts
            ])
        else:
            inj_text = "No variable injections were made during this simulation."
        
        jurisdiction = simulation_config.get("jurisdiction", "Unknown jurisdiction")
        agent_count = simulation_config.get("agent_count", "Unknown")
        case_type = simulation_config.get("case_type", "Unknown case type")
        
        prompt = f"""You are a senior litigation strategy expert. 
Analyze the following jury simulation results and provide strategic guidance.

SIMULATION CONFIGURATION:
- Jurisdiction: {jurisdiction}
- Agent count: {agent_count}
- Case type: {case_type}

CASE SUMMARY:
{case_summary}

SIMULATION RESULTS:
- Final verdict probability: {int(verdict_probability*100)}% plaintiff verdict
- {progress_summary}

ARGUMENT ANALYSIS:
{arg_text}

VARIABLE INJECTION IMPACTS:
{inj_text}

Please provide:

1. EXECUTIVE SUMMARY (2 sentences, plain language for a board presentation):
   State the overall risk level and the single most important strategic implication.

2. STRATEGIC RECOMMENDATIONS (4-6 specific, numbered, actionable items):
   Each must be: (a) a specific action, (b) grounded in the simulation data above, 
   (c) include expected benefit. Do not be vague.

3. SETTLEMENT ANALYSIS:
   Given a {int(verdict_probability*100)}% plaintiff verdict probability,
   explain in 2-3 sentences whether to settle, fight, or seek more information.

Format as JSON:
{{
  "executive_summary": "...",
  "recommendations": [
    {{"rank": 1, "action": "...", "rationale": "...", "expected_benefit": "..."}},
    ...
  ],
  "settlement_analysis": "..."
}}
"""
        
        response = await anthropic.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=2000,
            messages=[{"role": "user", "content": prompt}]
        )
        
        try:
            result = json.loads(response.content[0].text)
            result["full_text"] = response.content[0].text
            return result
        except json.JSONDecodeError:
            # If JSON parsing fails, return structured version of raw text
            return {
                "executive_summary": f"Simulation completed with {int(verdict_probability*100)}% plaintiff verdict probability.",
                "recommendations": [{"rank": 1, "action": "Review simulation data", "rationale": "Analysis generated", "expected_benefit": "Better strategic clarity"}],
                "settlement_analysis": f"With {int(verdict_probability*100)}% plaintiff probability, {'settlement is recommended' if verdict_probability > 0.65 else 'fighting may be viable'}.",
                "full_text": response.content[0].text
            }
```

**File to modify:** `apps/api/workers/report_worker.py`

Update the report worker to use the synthesizer before falling back:

```python
from modules.simulations.report_synthesizer import ReportSynthesizer

synthesizer = ReportSynthesizer()

# In the report job handler, change the exception handling:
async def process_report_job(job: dict, supabase):
    simulation_id = job["simulation_id"]
    
    try:
        # Attempt Tier 1: Full MiroFish report
        report = await engine_adapter.generate_report(
            simulation_id=simulation_id,
            timeout=settings.mirofish_report_timeout
        )
        report["report_source"] = "mirofish"
        report["report_quality"] = "tier_1"
        
    except TimeoutError as e:
        logger.warning(f"MiroFish report timed out for {simulation_id}: {e}")
        
        # Attempt Tier 2: Synthesize from simulation events
        try:
            logger.info(f"Attempting Tier 2 synthesis for {simulation_id}")
            
            # Fetch simulation events from database
            events_result = supabase.table("simulation_events").select("*").eq(
                "simulation_id", simulation_id
            ).order("created_at").execute()
            
            events = events_result.data or []
            
            if len(events) > 5:  # We have meaningful simulation data
                # Get simulation config
                sim_result = supabase.table("simulations").select(
                    "config, cases(name)"
                ).eq("id", simulation_id).single().execute()
                
                config = sim_result.data.get("config", {})
                case_name = sim_result.data.get("cases", {}).get("name", "this case")
                
                report = await synthesizer.synthesize(
                    simulation_id=simulation_id,
                    simulation_events=events,
                    simulation_config=config,
                    case_summary=f"Legal simulation for: {case_name}"
                )
                
                logger.info(f"Tier 2 synthesis successful for {simulation_id}")
                
            else:
                # Not enough event data — fall back to Tier 3
                raise Exception("Insufficient simulation data for Tier 2 synthesis")
                
        except Exception as synthesis_error:
            logger.error(f"Tier 2 synthesis failed for {simulation_id}: {synthesis_error}")
            
            # Tier 3: True fallback (minimal data)
            report = _build_minimal_fallback_report(simulation_id, str(e))
            report["report_source"] = "fallback"
            report["report_quality"] = "tier_3"
    
    # Store report and update status
    await _store_report(report, simulation_id, supabase)
    
    # Choose correct completion status
    if report.get("report_source") == "fallback":
        await state_machine.transition_to_completed_with_fallback(
            simulation_id, reason=report.get("fallback_reason", "unknown")
        )
    else:
        await state_machine.transition_to_completed(simulation_id)
```

---

## 4. Backend Superpower: Real-Time SSE Progress Streaming

### What This Does

Adds a Server-Sent Events endpoint that the frontend can connect to and receive live progress updates while a simulation runs. Users see a progress bar, current stage, live verdict probability, and step-by-step activity.

### New endpoint to add to router.py

```python
# Add to apps/api/modules/simulations/router.py

from fastapi.responses import StreamingResponse
from fastapi import Request
from sse_starlette.sse import EventSourceResponse
import asyncio
import json

@router.get("/{simulation_id}/progress/stream")
async def stream_simulation_progress(
    simulation_id: str,
    request: Request,
    current_user: User = Depends(get_current_user)
):
    """
    Server-Sent Events stream for real-time simulation progress.
    
    Client usage (JavaScript):
        const sse = new EventSource('/api/v1/simulations/{id}/progress/stream')
        sse.addEventListener('progress', (e) => {
            const data = JSON.parse(e.data)
            console.log(data.progress_pct, data.current_verdict_probability)
        })
        sse.addEventListener('complete', (e) => {
            sse.close()
            window.location.href = `/dashboard/simulations/${id}/report`
        })
    
    Events emitted:
        - 'progress': {status, progress_pct, current_step, total_steps, 
                       current_verdict_probability, stage_label}
        - 'complete': {status, report_url}
        - 'error': {status, message}
        - 'heartbeat': {} (sent every 20 seconds to keep connection alive)
    """
    
    # Verify simulation belongs to org
    sim_check = await supabase.table("simulations").select(
        "id, status, org_id"
    ).eq("id", simulation_id).eq(
        "org_id", current_user.org_id
    ).single().execute()
    
    if not sim_check.data:
        raise HTTPException(status_code=404, detail="Simulation not found")
    
    async def progress_generator():
        """
        Polls simulation_jobs and simulation_events tables and streams updates.
        Yields SSE-formatted events.
        """
        
        last_event_id = 0  # Track which events we've already sent
        POLL_INTERVAL = 2   # Poll every 2 seconds
        HEARTBEAT_INTERVAL = 20  # Send heartbeat every 20 seconds
        MAX_WAIT_SECONDS = 4 * 3600  # 4 hour maximum stream duration
        elapsed = 0
        last_heartbeat = 0
        
        while elapsed < MAX_WAIT_SECONDS:
            # Check if client disconnected
            if await request.is_disconnected():
                break
            
            # Fetch latest simulation status from jobs table
            job_result = await supabase.table("simulation_jobs").select(
                "status, progress_pct, current_step, total_steps, "
                "current_verdict_probability, job_type"
            ).eq("simulation_id", simulation_id).order(
                "created_at", desc=True
            ).limit(1).execute()
            
            if job_result.data:
                job = job_result.data[0]
                
                # Map job status to user-friendly stage label
                stage_labels = {
                    "preparing": "Building knowledge graph from documents...",
                    "running": f"Running simulation — step {job.get('current_step', 0)} of {job.get('total_steps', 100)}",
                    "reporting": "Generating AI analysis report...",
                    "completed": "Simulation complete",
                    "completed_with_fallback": "Simulation complete",
                    "failed": "Simulation failed",
                }
                
                # Get simulation status from main simulations table
                sim_result = await supabase.table("simulations").select(
                    "status"
                ).eq("id", simulation_id).single().execute()
                
                sim_status = sim_result.data["status"] if sim_result.data else "unknown"
                stage_label = stage_labels.get(sim_status, "Processing...")
                
                progress_data = {
                    "status": sim_status,
                    "progress_pct": job.get("progress_pct", 0),
                    "current_step": job.get("current_step", 0),
                    "total_steps": job.get("total_steps", 100),
                    "current_verdict_probability": job.get("current_verdict_probability"),
                    "stage_label": stage_label,
                    "job_type": job.get("job_type")
                }
                
                # Send progress event
                yield {
                    "event": "progress",
                    "data": json.dumps(progress_data),
                    "id": str(elapsed)
                }
                
                # If terminal state, send complete/error event and close
                if sim_status in ["completed", "completed_with_fallback"]:
                    yield {
                        "event": "complete",
                        "data": json.dumps({
                            "status": sim_status,
                            "report_url": f"/dashboard/simulations/{simulation_id}/report",
                            "is_fallback": sim_status == "completed_with_fallback"
                        })
                    }
                    break
                
                elif sim_status == "failed":
                    yield {
                        "event": "error",
                        "data": json.dumps({
                            "status": "failed",
                            "message": "Simulation failed. Please try again or contact support."
                        })
                    }
                    break
            
            # Send heartbeat to prevent proxy timeout
            elapsed_since_heartbeat = elapsed - last_heartbeat
            if elapsed_since_heartbeat >= HEARTBEAT_INTERVAL:
                yield {
                    "event": "heartbeat",
                    "data": json.dumps({"timestamp": elapsed}),
                    "id": f"hb-{elapsed}"
                }
                last_heartbeat = elapsed
            
            await asyncio.sleep(POLL_INTERVAL)
            elapsed += POLL_INTERVAL
        
        # Stream ended (timeout or disconnect)
        yield {
            "event": "stream_ended",
            "data": json.dumps({"reason": "timeout" if elapsed >= MAX_WAIT_SECONDS else "disconnected"})
        }
    
    return EventSourceResponse(progress_generator())
```

**Install required package:**
```bash
pip install sse-starlette
```

**Add to requirements.txt:**
```
sse-starlette>=2.1.0
```

---

## 5. Backend Superpower: God's Eye Variable Injection

### What This Does

Allows a user to inject a new fact, scenario, or event into a simulation that is currently running. The simulation world updates in real time to reflect the new information.

### New table migration

```sql
-- Add variable_injections table if it doesn't exist
CREATE TABLE IF NOT EXISTS variable_injections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    submitted_by UUID NOT NULL REFERENCES users(id),
    
    injection_text TEXT NOT NULL,
    injection_type TEXT NOT NULL DEFAULT 'external_event'
        CHECK (injection_type IN (
            'new_evidence',      -- New evidence discovered
            'witness_change',    -- Witness credibility changed
            'judicial_ruling',   -- Judge makes ruling
            'external_event',    -- Something happens outside the courtroom
            'settlement_change'  -- Settlement offer changes
        )),
    
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'applied', 'rejected', 'failed')),
    
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    applied_at TIMESTAMPTZ,
    applied_at_step INTEGER,
    
    -- Impact tracking: how much did this injection move the verdict probability?
    verdict_probability_before FLOAT,
    verdict_probability_after FLOAT,
    impact_delta FLOAT,   -- positive = moved toward plaintiff, negative = toward defendant
    
    error_message TEXT  -- If injection failed
);

CREATE INDEX IF NOT EXISTS idx_variable_injections_simulation 
    ON variable_injections(simulation_id, status);

ALTER TABLE variable_injections ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS variable_injections_org_isolation 
    ON variable_injections
    USING (org_id = current_setting('app.current_org_id', true)::UUID);
```

### New endpoint in router.py

```python
# Add to apps/api/modules/simulations/router.py

from pydantic import BaseModel
from typing import Literal

class VariableInjectionRequest(BaseModel):
    injection_text: str
    injection_type: Literal[
        "new_evidence", "witness_change", "judicial_ruling",
        "external_event", "settlement_change"
    ] = "external_event"

@router.post("/{simulation_id}/inject", status_code=202)
async def inject_variable(
    simulation_id: str,
    request: VariableInjectionRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Inject a variable into a running simulation (God's Eye feature).
    
    The injection is queued and the simulation worker applies it at the
    start of the next simulation step.
    
    Returns 202 Accepted immediately. The injection may take up to
    settings.mirofish_poll_interval seconds to be applied.
    
    Check the injection status via GET /api/v1/simulations/{id}/injections
    """
    
    # Verify simulation is running
    sim = await supabase.table("simulations").select(
        "status, org_id"
    ).eq("id", simulation_id).eq(
        "org_id", current_user.org_id
    ).single().execute()
    
    if not sim.data:
        raise HTTPException(status_code=404, detail="Simulation not found")
    
    if sim.data["status"] != "running":
        raise HTTPException(
            status_code=409,
            detail={
                "error": "simulation_not_running",
                "message": f"Variable injection is only available while a simulation is running. "
                           f"Current status: {sim.data['status']}"
            }
        )
    
    # Check plan limits on injection count
    injection_count = await supabase.table("variable_injections").select(
        "id", count="exact"
    ).eq("simulation_id", simulation_id).execute()
    
    max_injections = PLAN_MAX_INJECTIONS.get(current_user.org.plan_tier, 2)
    if (injection_count.count or 0) >= max_injections:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "injection_limit_reached",
                "message": f"Your plan allows {max_injections} variable injections per simulation.",
                "upgrade_required": current_user.org.plan_tier in ["solo"]
            }
        )
    
    # Get current verdict probability from latest progress event
    latest_progress = await supabase.table("simulation_events").select(
        "data"
    ).eq("simulation_id", simulation_id).eq(
        "event_type", "run_progress"
    ).order("created_at", desc=True).limit(1).execute()
    
    current_probability = None
    if latest_progress.data:
        current_probability = latest_progress.data[0].get(
            "data", {}
        ).get("current_verdict_probability")
    
    # Create the injection record
    injection_data = {
        "simulation_id": simulation_id,
        "org_id": current_user.org_id,
        "submitted_by": str(current_user.id),
        "injection_text": request.injection_text,
        "injection_type": request.injection_type,
        "status": "pending",
        "verdict_probability_before": current_probability
    }
    
    result = await supabase.table("variable_injections").insert(
        injection_data
    ).execute()
    
    injection_id = result.data[0]["id"]
    
    # Notify simulation worker via events table
    # (Worker polls this table in its main loop)
    await supabase.table("simulation_events").insert({
        "simulation_id": simulation_id,
        "org_id": current_user.org_id,
        "event_type": "injection_queued",
        "data": {
            "injection_id": injection_id,
            "injection_type": request.injection_type,
            "injection_text": request.injection_text
        }
    }).execute()
    
    return {
        "injection_id": injection_id,
        "status": "pending",
        "message": "Variable injection queued. It will be applied at the next simulation step.",
        "current_verdict_probability": current_probability
    }


@router.get("/{simulation_id}/injections")
async def list_injections(
    simulation_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get all variable injections for a simulation and their impacts."""
    
    result = await supabase.table("variable_injections").select("*").eq(
        "simulation_id", simulation_id
    ).eq("org_id", current_user.org_id).order("submitted_at").execute()
    
    return result.data


# Plan limits for injections
PLAN_MAX_INJECTIONS = {
    "solo": 2,
    "firm": 10,
    "enterprise": 9999,  # Effectively unlimited
    "india_solo": 2,
    "india_firm": 10
}
```

**Update simulation_worker.py to process injections:**

```python
# In apps/api/workers/simulation_worker.py
# Inside the run job handler, add injection processing

async def check_and_apply_injections(simulation_id: str, current_step: int, supabase):
    """
    Check for pending variable injections and pass them to MiroFish.
    Called at the start of each simulation step polling cycle.
    """
    
    pending = await supabase.table("variable_injections").select("*").eq(
        "simulation_id", simulation_id
    ).eq("status", "pending").execute()
    
    for injection in (pending.data or []):
        try:
            # Mark as processing immediately
            await supabase.table("variable_injections").update({
                "status": "processing"
            }).eq("id", injection["id"]).execute()
            
            # Call MiroFish to apply the injection
            # This depends on MiroFish's API for variable injection
            # Check engine_adapter.py for the inject_variable method
            result = await engine_adapter.inject_variable(
                simulation_id=simulation_id,
                injection_type=injection["injection_type"],
                injection_text=injection["injection_text"]
            )
            
            # Get updated verdict probability
            current_prob = result.get("current_verdict_probability")
            
            # Mark as applied with impact data
            await supabase.table("variable_injections").update({
                "status": "applied",
                "applied_at": "NOW()",
                "applied_at_step": current_step,
                "verdict_probability_after": current_prob,
                "impact_delta": (
                    (current_prob - injection["verdict_probability_before"])
                    if current_prob and injection["verdict_probability_before"]
                    else None
                )
            }).eq("id", injection["id"]).execute()
            
            # Log event
            await supabase.table("simulation_events").insert({
                "simulation_id": simulation_id,
                "org_id": injection["org_id"],
                "event_type": "variable_injected",
                "data": {
                    "injection_id": injection["id"],
                    "injection_type": injection["injection_type"],
                    "injection_text": injection["injection_text"],
                    "applied_at_step": current_step,
                    "probability_before": injection["verdict_probability_before"],
                    "probability_after": current_prob,
                    "impact_delta": (current_prob - injection["verdict_probability_before"]) 
                                   if current_prob and injection["verdict_probability_before"] 
                                   else None
                }
            }).execute()
            
        except Exception as e:
            logger.error(f"Failed to apply injection {injection['id']}: {e}")
            await supabase.table("variable_injections").update({
                "status": "failed",
                "error_message": str(e)[:500]
            }).eq("id", injection["id"]).execute()
```

---

## 6. Backend Superpower: Agent Chat Interface

### New table migration

```sql
CREATE TABLE IF NOT EXISTS agent_chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    
    -- null = this is a ReportAgent chat, not an individual agent chat
    agent_persona_label TEXT,   -- e.g. "Juror 7 — 45-year-old nurse, Queens NY"
    agent_type TEXT DEFAULT 'report_agent'
        CHECK (agent_type IN ('juror', 'judge', 'opposing_counsel', 'report_agent')),
    
    -- Full message history as JSONB array
    messages JSONB NOT NULL DEFAULT '[]',
    -- [{role: "user", content: "...", timestamp: "..."}, 
    --  {role: "assistant", content: "...", timestamp: "..."}]
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE agent_chat_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS agent_chat_org_isolation ON agent_chat_sessions
    USING (org_id = current_setting('app.current_org_id', true)::UUID);
```

### New endpoints in router.py

```python
# apps/api/modules/simulations/router.py

from anthropic import AsyncAnthropic
anthropic_client = AsyncAnthropic()

class AgentChatRequest(BaseModel):
    message: str
    agent_type: Literal["juror", "judge", "opposing_counsel", "report_agent"] = "report_agent"
    agent_label: Optional[str] = None  # Description of the agent persona

@router.post("/{simulation_id}/chat")
async def chat_with_agent(
    simulation_id: str,
    request: AgentChatRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Chat with a simulated agent or the ReportAgent post-simulation.
    Returns a streaming response (text/event-stream).
    
    For individual agents, pass agent_type="juror" and agent_label 
    with the persona description.
    
    For the ReportAgent (full simulation analysis access), 
    pass agent_type="report_agent".
    """
    
    # Verify simulation is completed and belongs to org
    sim_result = await supabase.table("simulations").select(
        "status, org_id, config, cases(name)"
    ).eq("id", simulation_id).eq(
        "org_id", current_user.org_id
    ).single().execute()
    
    if not sim_result.data:
        raise HTTPException(status_code=404, detail="Simulation not found")
    
    if sim_result.data["status"] not in ["completed", "completed_with_fallback"]:
        raise HTTPException(
            status_code=409,
            detail="Agent chat is only available after simulation completes."
        )
    
    # Fetch the report for context
    report_result = await supabase.table("simulation_reports").select(
        "verdict_probability_plaintiff, settlement_recommendation, "
        "argument_weaknesses, strategic_recommendations, executive_summary"
    ).eq("simulation_id", simulation_id).single().execute()
    
    report = report_result.data or {}
    
    # Get or create chat session
    existing_session = await supabase.table("agent_chat_sessions").select(
        "id, messages"
    ).eq("simulation_id", simulation_id).eq(
        "user_id", str(current_user.id)
    ).eq("agent_type", request.agent_type).execute()
    
    if existing_session.data:
        session_id = existing_session.data[0]["id"]
        history = existing_session.data[0].get("messages", [])
    else:
        new_session = await supabase.table("agent_chat_sessions").insert({
            "simulation_id": simulation_id,
            "org_id": current_user.org_id,
            "user_id": str(current_user.id),
            "agent_type": request.agent_type,
            "agent_persona_label": request.agent_label,
            "messages": []
        }).execute()
        session_id = new_session.data[0]["id"]
        history = []
    
    # Add new user message to history
    new_history = history + [{"role": "user", "content": request.message}]
    
    # Build system prompt based on agent type
    if request.agent_type == "report_agent":
        system_prompt = _build_report_agent_prompt(report, sim_result.data)
    else:
        system_prompt = _build_individual_agent_prompt(
            request.agent_type, 
            request.agent_label or f"A {request.agent_type} in this simulation",
            report,
            sim_result.data
        )
    
    async def stream_response():
        full_response = ""
        
        async with anthropic_client.messages.stream(
            model="claude-haiku-4-5-20251001",
            max_tokens=500,
            system=system_prompt,
            messages=[
                {"role": m["role"], "content": m["content"]}
                for m in new_history[-10:]  # Last 10 messages for context window
            ]
        ) as stream:
            async for chunk in stream.text_stream:
                full_response += chunk
                yield f"data: {json.dumps({'delta': chunk})}\n\n"
        
        # Save full conversation to database
        updated_history = new_history + [{
            "role": "assistant", 
            "content": full_response
        }]
        await supabase.table("agent_chat_sessions").update({
            "messages": updated_history,
            "updated_at": "NOW()"
        }).eq("id", session_id).execute()
        
        yield f"data: {json.dumps({'done': True, 'session_id': session_id})}\n\n"
    
    return StreamingResponse(
        stream_response(),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"}
    )


def _build_report_agent_prompt(report: dict, simulation: dict) -> str:
    verdict = int(report.get("verdict_probability_plaintiff", 0.5) * 100)
    settlement = report.get("settlement_recommendation", "UNCERTAIN")
    summary = report.get("executive_summary", "No summary available.")
    
    top_weaknesses = []
    for w in (report.get("argument_weaknesses") or [])[:3]:
        if isinstance(w, dict):
            top_weaknesses.append(
                f"- {w.get('argument_text', 'Argument')}: "
                f"{int(w.get('resistance_score', 0)*100)}% resistance"
            )
    weakness_text = "\n".join(top_weaknesses) if top_weaknesses else "No argument analysis available."
    
    return f"""You are the ReportAgent for a legal simulation. You have analyzed all simulation data.
You are speaking with an attorney who ran this simulation to plan their trial strategy.

SIMULATION RESULTS:
- Verdict probability: {verdict}% plaintiff verdict
- Recommendation: {settlement}
- Summary: {summary}

TOP ARGUMENT WEAKNESSES:
{weakness_text}

IMPORTANT RULES:
- Answer analytically and strategically, as a senior legal strategist would
- Reference the simulation data when relevant
- Be specific and actionable, not vague
- Do NOT claim to be an AI — you are the ReportAgent
- Keep responses under 200 words unless the question requires more detail
"""


def _build_individual_agent_prompt(
    agent_type: str, 
    agent_label: str,
    report: dict,
    simulation: dict
) -> str:
    verdict_direction = "plaintiff" if report.get(
        "verdict_probability_plaintiff", 0.5
    ) > 0.5 else "defendant"
    
    return f"""You are playing a specific person who participated in a legal simulation.
STAY COMPLETELY IN CHARACTER. Never break character. Never say you are an AI.

YOUR IDENTITY: {agent_label}
YOUR ROLE: {agent_type.replace('_', ' ').title()} in this trial simulation

THE CASE: You just finished deliberating in a complex legal trial simulation.
The simulation ended with a {int(report.get('verdict_probability_plaintiff', 0.5)*100)}% 
plaintiff verdict probability.

RULES FOR YOUR RESPONSES:
- Answer as this specific person would, based on your background
- Reference evidence and arguments you "heard" during the trial
- Express genuine opinions and emotions appropriate to your character
- Be consistent with your role (jurors focus on evidence/fairness, judges on law/procedure)
- Keep responses under 150 words unless directly asked for more detail
- You may express uncertainty about things you "don't remember clearly"
"""
```

---

## 7. Backend Superpower: PDF Report Export

**New file to create:** `apps/api/modules/simulations/pdf_generator.py`

```python
# apps/api/modules/simulations/pdf_generator.py
"""
Generates a professional PDF report from simulation data.
Uses ReportLab for PDF generation (no browser dependency).
Install: pip install reportlab
"""
import io
from datetime import datetime
from reportlab.lib.pagesizes import letter, A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.colors import HexColor, black, white, grey
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    HRFlowable, KeepTogether
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT, TA_JUSTIFY


# Color palette — professional legal brand
BRAND_BLUE = HexColor("#1a56db")
BRAND_DARK = HexColor("#1a202c")
LIGHT_GRAY = HexColor("#f7fafc")
MID_GRAY = HexColor("#718096")
SUCCESS_GREEN = HexColor("#38a169")
WARNING_AMBER = HexColor("#d69e2e")
DANGER_RED = HexColor("#e53e3e")


def generate_simulation_report_pdf(
    report: dict,
    simulation: dict,
    case_name: str,
    org_name: str,
    org_logo_url: str = None
) -> bytes:
    """
    Generate a PDF report from simulation data.
    
    Args:
        report: simulation_reports table row
        simulation: simulations table row  
        case_name: Name of the case
        org_name: Organization/firm name for branding
        org_logo_url: Optional URL to org logo image
    
    Returns:
        PDF file contents as bytes
    """
    
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=0.75*inch,
        leftMargin=0.75*inch,
        topMargin=0.75*inch,
        bottomMargin=0.75*inch
    )
    
    styles = getSampleStyleSheet()
    
    # Custom styles
    title_style = ParagraphStyle(
        "Title",
        parent=styles["Normal"],
        fontSize=22,
        fontName="Helvetica-Bold",
        textColor=BRAND_DARK,
        spaceAfter=4
    )
    
    subtitle_style = ParagraphStyle(
        "Subtitle",
        parent=styles["Normal"],
        fontSize=11,
        fontName="Helvetica",
        textColor=MID_GRAY,
        spaceAfter=12
    )
    
    section_header_style = ParagraphStyle(
        "SectionHeader",
        parent=styles["Normal"],
        fontSize=13,
        fontName="Helvetica-Bold",
        textColor=BRAND_DARK,
        spaceBefore=16,
        spaceAfter=8
    )
    
    body_style = ParagraphStyle(
        "Body",
        parent=styles["Normal"],
        fontSize=10,
        fontName="Helvetica",
        textColor=BRAND_DARK,
        leading=15,
        spaceAfter=6
    )
    
    disclaimer_style = ParagraphStyle(
        "Disclaimer",
        parent=styles["Normal"],
        fontSize=8,
        fontName="Helvetica",
        textColor=MID_GRAY,
        leading=12
    )
    
    # Build document content
    story = []
    
    # ================================================================
    # HEADER
    # ================================================================
    
    # Organization name and date
    story.append(Paragraph(org_name, subtitle_style))
    story.append(Paragraph(
        f"Simulation Report — Generated {datetime.now().strftime('%B %d, %Y')}",
        subtitle_style
    ))
    story.append(HRFlowable(width="100%", thickness=1, color=BRAND_BLUE, spaceAfter=12))
    
    # Report title
    story.append(Paragraph("Jury Simulation Analysis", title_style))
    story.append(Paragraph(f"Case: {case_name}", subtitle_style))
    story.append(Spacer(1, 0.2*inch))
    
    # ================================================================
    # VERDICT PROBABILITY — LARGE DISPLAY
    # ================================================================
    
    verdict_prob = report.get("verdict_probability_plaintiff", 0.5)
    ci_low = report.get("confidence_interval_low", verdict_prob - 0.1)
    ci_high = report.get("confidence_interval_high", verdict_prob + 0.1)
    settlement = report.get("settlement_recommendation", "UNCERTAIN")
    
    # Color code by risk level
    if verdict_prob > 0.65:
        verdict_color = DANGER_RED
        risk_label = "HIGH RISK"
    elif verdict_prob > 0.45:
        verdict_color = WARNING_AMBER
        risk_label = "MODERATE RISK"
    else:
        verdict_color = SUCCESS_GREEN
        risk_label = "LOW RISK"
    
    # Settlement recommendation color
    settlement_colors = {
        "SETTLE": DANGER_RED,
        "FIGHT": SUCCESS_GREEN,
        "UNCERTAIN": WARNING_AMBER
    }
    settlement_color = settlement_colors.get(settlement, WARNING_AMBER)
    
    verdict_table_data = [
        [
            Paragraph(f"{int(verdict_prob*100)}%", 
                     ParagraphStyle("VerdictNum", fontSize=36, fontName="Helvetica-Bold",
                                   textColor=verdict_color, alignment=TA_CENTER)),
            Paragraph(settlement,
                     ParagraphStyle("Settlement", fontSize=20, fontName="Helvetica-Bold",
                                   textColor=settlement_color, alignment=TA_CENTER))
        ],
        [
            Paragraph("Plaintiff Verdict Probability",
                     ParagraphStyle("VLabel", fontSize=9, textColor=MID_GRAY, alignment=TA_CENTER)),
            Paragraph("Recommendation",
                     ParagraphStyle("SLabel", fontSize=9, textColor=MID_GRAY, alignment=TA_CENTER))
        ],
        [
            Paragraph(f"Confidence interval: {int(ci_low*100)}%–{int(ci_high*100)}%",
                     ParagraphStyle("CI", fontSize=8, textColor=MID_GRAY, alignment=TA_CENTER)),
            Paragraph(f"Risk level: {risk_label}",
                     ParagraphStyle("Risk", fontSize=8, textColor=MID_GRAY, alignment=TA_CENTER))
        ]
    ]
    
    verdict_table = Table(verdict_table_data, colWidths=[3.5*inch, 3.5*inch])
    verdict_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), LIGHT_GRAY),
        ("ROWBACKGROUNDS", (0, 0), (-1, -1), [LIGHT_GRAY, LIGHT_GRAY, LIGHT_GRAY]),
        ("BOX", (0, 0), (-1, -1), 0.5, grey),
        ("LINEAFTER", (0, 0), (0, -1), 0.5, grey),
        ("TOPPADDING", (0, 0), (-1, 0), 16),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 12),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
    ]))
    
    story.append(KeepTogether(verdict_table))
    story.append(Spacer(1, 0.15*inch))
    
    # ================================================================
    # EXECUTIVE SUMMARY
    # ================================================================
    
    story.append(Paragraph("Executive Summary", section_header_style))
    story.append(HRFlowable(width="100%", thickness=0.5, color=grey, spaceAfter=8))
    
    exec_summary = report.get("executive_summary", "Simulation completed successfully.")
    story.append(Paragraph(exec_summary, body_style))
    
    # ================================================================
    # ARGUMENT WEAKNESS ANALYSIS
    # ================================================================
    
    argument_weaknesses = report.get("argument_weaknesses") or []
    
    if argument_weaknesses:
        story.append(Paragraph("Argument Weakness Analysis", section_header_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=grey, spaceAfter=8))
        story.append(Paragraph(
            "Arguments ranked by agent resistance (highest resistance = most damaging):",
            ParagraphStyle("BodySmall", fontSize=9, textColor=MID_GRAY, spaceAfter=8)
        ))
        
        arg_data = [["Rank", "Argument", "Resistance", "Persuasion"]]
        
        for i, arg in enumerate(
            sorted(argument_weaknesses, 
                   key=lambda x: x.get("resistance_score", 0) if isinstance(x, dict) else 0, 
                   reverse=True)[:7], 1
        ):
            if not isinstance(arg, dict):
                continue
            
            arg_text = str(arg.get("argument_text", ""))
            if len(arg_text) > 80:
                arg_text = arg_text[:77] + "..."
            
            resistance = arg.get("resistance_score", 0)
            persuasion = arg.get("persuasion_score", 0)
            
            resistance_color = DANGER_RED if resistance > 0.6 else (WARNING_AMBER if resistance > 0.4 else SUCCESS_GREEN)
            
            arg_data.append([
                Paragraph(str(i), ParagraphStyle("Center", alignment=TA_CENTER, fontSize=9)),
                Paragraph(arg_text, ParagraphStyle("ArgText", fontSize=8, leading=11)),
                Paragraph(f"{int(resistance*100)}%",
                         ParagraphStyle("ResText", fontSize=9, textColor=resistance_color, 
                                       fontName="Helvetica-Bold", alignment=TA_CENTER)),
                Paragraph(f"{int(persuasion*100)}%",
                         ParagraphStyle("PerText", fontSize=9, alignment=TA_CENTER))
            ])
        
        arg_table = Table(arg_data, colWidths=[0.5*inch, 4.0*inch, 1.0*inch, 1.0*inch])
        arg_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_BLUE),
            ("TEXTCOLOR", (0, 0), (-1, 0), white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 9),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, LIGHT_GRAY]),
            ("BOX", (0, 0), (-1, -1), 0.5, grey),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, grey),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]))
        story.append(arg_table)
    
    # ================================================================
    # STRATEGIC RECOMMENDATIONS
    # ================================================================
    
    recommendations = report.get("strategic_recommendations") or []
    
    if recommendations:
        story.append(Paragraph("Strategic Recommendations", section_header_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=grey, spaceAfter=8))
        
        for rec in recommendations[:6]:
            if not isinstance(rec, dict):
                continue
            
            rank = rec.get("rank", "")
            action = rec.get("action", rec.get("recommendation", str(rec)))
            rationale = rec.get("rationale", "")
            
            rec_text = f"<b>{rank}. {action}</b>"
            if rationale:
                rec_text += f"<br/><i>{rationale}</i>"
            
            story.append(Paragraph(rec_text, body_style))
            story.append(Spacer(1, 0.05*inch))
    
    # ================================================================
    # SIMULATION METADATA
    # ================================================================
    
    config = simulation.get("config", {})
    story.append(Paragraph("Simulation Parameters", section_header_style))
    story.append(HRFlowable(width="100%", thickness=0.5, color=grey, spaceAfter=8))
    
    meta_data = [
        ["Jurisdiction", str(config.get("jurisdiction", "Not specified"))],
        ["Agent Count", str(simulation.get("agent_count", "Unknown"))],
        ["Case Type", str(config.get("case_type", "Not specified")).replace("_", " ").title()],
        ["Simulation Date", simulation.get("completed_at", "Unknown")[:10] 
                           if simulation.get("completed_at") else "Unknown"],
        ["Report Source", str(report.get("report_source", "mirofish")).replace("_", " ").title()]
    ]
    
    meta_table = Table(meta_data, colWidths=[2*inch, 5*inch])
    meta_table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("TEXTCOLOR", (0, 0), (0, -1), BRAND_DARK),
        ("TEXTCOLOR", (1, 0), (1, -1), MID_GRAY),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LINEBELOW", (0, 0), (-1, -2), 0.25, grey),
    ]))
    story.append(meta_table)
    
    # ================================================================
    # DISCLAIMER (required, non-removable)
    # ================================================================
    
    story.append(Spacer(1, 0.3*inch))
    story.append(HRFlowable(width="100%", thickness=0.5, color=grey, spaceAfter=8))
    story.append(Paragraph(
        "DISCLAIMER: This report was generated by an AI simulation system for strategic "
        "planning and litigation preparation purposes only. It does not constitute legal advice "
        "and does not predict actual case outcomes with certainty. Simulation results are "
        "probabilistic estimates based on modeled agent behavior and may not reflect actual "
        "jury, judge, or public response. All strategic decisions should be made in "
        "consultation with qualified legal counsel. This report is confidential and protected "
        "under attorney-client privilege.",
        disclaimer_style
    ))
    
    # Build PDF
    doc.build(story)
    
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
```

### New endpoint in router.py

```python
@router.get("/{simulation_id}/report/pdf")
async def download_report_pdf(
    simulation_id: str,
    current_user: User = Depends(get_current_user)
):
    """Download the simulation report as a professional PDF."""
    
    # Fetch report + simulation data
    report_result = await supabase.table("simulation_reports").select("*").eq(
        "simulation_id", simulation_id
    ).eq("org_id", current_user.org_id).single().execute()
    
    if not report_result.data:
        raise HTTPException(status_code=404, detail="Report not found")
    
    sim_result = await supabase.table("simulations").select(
        "*, cases(name), organizations(name)"
    ).eq("id", simulation_id).single().execute()
    
    if not sim_result.data:
        raise HTTPException(status_code=404, detail="Simulation not found")
    
    case_name = sim_result.data.get("cases", {}).get("name", "Unknown Case")
    org_name = sim_result.data.get("organizations", {}).get("name", "Your Firm")
    
    # Generate PDF
    from modules.simulations.pdf_generator import generate_simulation_report_pdf
    
    pdf_bytes = generate_simulation_report_pdf(
        report=report_result.data,
        simulation=sim_result.data,
        case_name=case_name,
        org_name=org_name
    )
    
    # Return as download
    from fastapi.responses import Response
    filename = f"lexvanta_simulation_{simulation_id[:8]}_{datetime.now().strftime('%Y%m%d')}.pdf"
    
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Length": str(len(pdf_bytes))
        }
    )
```

---

## 8. Backend Superpower: Simulation Comparison (Version Control)

### New endpoint to add

```python
@router.get("/{simulation_id_a}/compare/{simulation_id_b}")
async def compare_simulations(
    simulation_id_a: str,
    simulation_id_b: str,
    current_user: User = Depends(get_current_user)
):
    """
    Compare two simulation runs for the same case.
    Shows changes in verdict probability, argument weaknesses, and recommendations.
    
    Use this to track how strategy improvements affect outcomes:
    - Run simulation with current arguments → get report
    - Implement recommended changes
    - Run simulation again → compare to see if improvements worked
    """
    
    # Fetch both reports
    reports = []
    for sim_id in [simulation_id_a, simulation_id_b]:
        result = await supabase.table("simulation_reports").select("*").eq(
            "simulation_id", sim_id
        ).single().execute()
        
        if not result.data:
            raise HTTPException(status_code=404, detail=f"Report not found for {sim_id}")
        
        # Verify org access
        sim = await supabase.table("simulations").select("org_id, created_at").eq(
            "id", sim_id
        ).eq("org_id", current_user.org_id).single().execute()
        
        if not sim.data:
            raise HTTPException(status_code=403, detail="Access denied")
        
        reports.append({**result.data, "simulation_created_at": sim.data["created_at"]})
    
    report_a, report_b = reports[0], reports[1]
    
    # Calculate deltas
    verdict_delta = (
        report_b["verdict_probability_plaintiff"] - 
        report_a["verdict_probability_plaintiff"]
    )
    
    # Compare argument weaknesses (by matching argument text)
    weakness_changes = _compare_argument_weaknesses(
        report_a.get("argument_weaknesses") or [],
        report_b.get("argument_weaknesses") or []
    )
    
    return {
        "simulation_a": {
            "id": simulation_id_a,
            "created_at": report_a["simulation_created_at"],
            "verdict_probability": report_a["verdict_probability_plaintiff"],
            "settlement_recommendation": report_a["settlement_recommendation"]
        },
        "simulation_b": {
            "id": simulation_id_b,
            "created_at": report_b["simulation_created_at"],
            "verdict_probability": report_b["verdict_probability_plaintiff"],
            "settlement_recommendation": report_b["settlement_recommendation"]
        },
        "verdict_probability_delta": round(verdict_delta, 4),
        "verdict_improved": verdict_delta < 0,  # For defendant: lower plaintiff prob = better
        "verdict_delta_description": (
            f"Plaintiff verdict probability {'increased' if verdict_delta > 0 else 'decreased'} "
            f"by {abs(int(verdict_delta*100))} percentage points"
        ),
        "settlement_changed": report_a["settlement_recommendation"] != report_b["settlement_recommendation"],
        "argument_weakness_changes": weakness_changes
    }


def _compare_argument_weaknesses(weaknesses_a: list, weaknesses_b: list) -> list:
    """Compare argument weakness scores between two simulations."""
    
    improvements = []
    
    # Match arguments by text similarity
    for arg_b in weaknesses_b:
        if not isinstance(arg_b, dict):
            continue
        
        # Find matching argument in A
        best_match = None
        for arg_a in weaknesses_a:
            if not isinstance(arg_a, dict):
                continue
            
            # Simple substring matching — good enough for report comparison
            text_a = str(arg_a.get("argument_text", "")).lower()
            text_b = str(arg_b.get("argument_text", "")).lower()
            
            if len(text_a) > 10 and len(text_b) > 10:
                # Check if first 30 chars match
                if text_a[:30] == text_b[:30]:
                    best_match = arg_a
                    break
        
        resistance_b = arg_b.get("resistance_score", 0)
        
        if best_match:
            resistance_a = best_match.get("resistance_score", 0)
            delta = resistance_b - resistance_a
            
            improvements.append({
                "argument_text": arg_b.get("argument_text", ""),
                "resistance_a": round(resistance_a, 3),
                "resistance_b": round(resistance_b, 3),
                "delta": round(delta, 3),
                "improved": delta < 0,  # Lower resistance = improved
                "change_description": (
                    f"Resistance {'decreased' if delta < 0 else 'increased'} by "
                    f"{abs(int(delta*100))} percentage points"
                )
            })
        else:
            # New argument in B (wasn't in A)
            improvements.append({
                "argument_text": arg_b.get("argument_text", ""),
                "resistance_b": round(resistance_b, 3),
                "status": "new_argument"
            })
    
    # Sort: most improved arguments first
    return sorted(improvements, key=lambda x: x.get("delta", 0))
```

---

## 9. Frontend: /dashboard/simulations Route

**File to create:** `apps/web/app/dashboard/simulations/page.tsx`

```typescript
// apps/web/app/dashboard/simulations/page.tsx
import { createServerComponentClient } from "@supabase/auth-helpers-nextjs"
import { cookies } from "next/headers"
import Link from "next/link"
import { SimulationCard } from "./_components/SimulationCard"
import { EmptySimulations } from "./_components/EmptySimulations"

export const metadata = { title: "Simulations — Lexvanta" }

export default async function SimulationsPage() {
  const supabase = createServerComponentClient({ cookies })
  
  const { data: simulations } = await supabase
    .from("simulations")
    .select(`
      id, name, status, simulation_type, agent_count, progress_pct,
      current_verdict_probability, queued_at, completed_at, config,
      cases(id, name, case_type),
      simulation_reports(
        verdict_probability_plaintiff, 
        settlement_recommendation
      )
    `)
    .order("queued_at", { ascending: false })
    .limit(50)
  
  return (
    <div className="max-w-5xl mx-auto py-8 px-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-medium text-gray-900">Simulations</h1>
          <p className="text-sm text-gray-500 mt-1">
            Run AI jury simulations to predict outcomes before trial
          </p>
        </div>
        <Link
          href="/dashboard/simulations/new"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white 
                     text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          <span className="text-lg">+</span>
          New simulation
        </Link>
      </div>
      
      {/* Simulation list */}
      {!simulations || simulations.length === 0 ? (
        <EmptySimulations />
      ) : (
        <div className="space-y-3">
          {simulations.map((sim) => (
            <SimulationCard key={sim.id} simulation={sim} />
          ))}
        </div>
      )}
    </div>
  )
}
```

**File to create:** `apps/web/app/dashboard/simulations/_components/SimulationCard.tsx`

```typescript
// apps/web/app/dashboard/simulations/_components/SimulationCard.tsx
"use client"

import Link from "next/link"
import { formatDistanceToNow } from "date-fns"

interface SimulationCardProps {
  simulation: {
    id: string
    name: string
    status: string
    simulation_type: string
    agent_count: number
    progress_pct: number | null
    current_verdict_probability: number | null
    queued_at: string
    completed_at: string | null
    config: Record<string, unknown>
    cases: { id: string; name: string; case_type: string } | null
    simulation_reports: {
      verdict_probability_plaintiff: number
      settlement_recommendation: string
    }[] | null
  }
}

const STATUS_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  queued:                  { label: "Queued",           color: "text-gray-500",  dot: "bg-gray-400" },
  preparing:               { label: "Preparing...",     color: "text-blue-600",  dot: "bg-blue-500 animate-pulse" },
  running:                 { label: "Running...",       color: "text-blue-600",  dot: "bg-blue-500 animate-pulse" },
  reporting:               { label: "Generating report...", color: "text-purple-600", dot: "bg-purple-500 animate-pulse" },
  completed:               { label: "Complete",         color: "text-green-600", dot: "bg-green-500" },
  completed_with_fallback: { label: "Complete (limited report)", color: "text-amber-600", dot: "bg-amber-500" },
  failed:                  { label: "Failed",           color: "text-red-600",   dot: "bg-red-500" },
  cancelled:               { label: "Cancelled",        color: "text-gray-400",  dot: "bg-gray-300" },
}

const SETTLEMENT_CONFIG: Record<string, { label: string; color: string }> = {
  SETTLE:    { label: "Settle",    color: "bg-red-50 text-red-700 border-red-200" },
  FIGHT:     { label: "Fight",     color: "bg-green-50 text-green-700 border-green-200" },
  UNCERTAIN: { label: "Uncertain", color: "bg-amber-50 text-amber-700 border-amber-200" },
}

export function SimulationCard({ simulation }: SimulationCardProps) {
  const statusConfig = STATUS_CONFIG[simulation.status] || STATUS_CONFIG.queued
  const isActive = ["preparing", "running", "reporting"].includes(simulation.status)
  const isComplete = ["completed", "completed_with_fallback"].includes(simulation.status)
  
  const report = simulation.simulation_reports?.[0]
  const verdictProb = report?.verdict_probability_plaintiff ?? 
                      simulation.current_verdict_probability
  
  const settlementConfig = report?.settlement_recommendation
    ? SETTLEMENT_CONFIG[report.settlement_recommendation]
    : null
  
  const href = isComplete
    ? `/dashboard/simulations/${simulation.id}/report`
    : `/dashboard/simulations/${simulation.id}`
  
  return (
    <Link href={href} className="block">
      <div className={`
        bg-white border rounded-xl p-4 transition-all
        ${isComplete 
          ? "border-gray-200 hover:border-gray-300 hover:shadow-sm cursor-pointer" 
          : "border-gray-200 cursor-default"
        }
      `}>
        <div className="flex items-start justify-between gap-4">
          {/* Left: name + metadata */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${statusConfig.dot}`} />
              <span className="font-medium text-gray-900 text-sm truncate">
                {simulation.name || "Untitled simulation"}
              </span>
            </div>
            
            <div className="flex items-center gap-3 text-xs text-gray-400 flex-wrap">
              {simulation.cases && (
                <span>{simulation.cases.name}</span>
              )}
              <span>•</span>
              <span>{simulation.agent_count?.toLocaleString()} agents</span>
              <span>•</span>
              <span className={(simulation.config as any)?.jurisdiction?.includes("in_") ? "text-orange-500" : ""}>
                {(simulation.config as any)?.jurisdiction || "Unknown jurisdiction"}
              </span>
              <span>•</span>
              <span>{formatDistanceToNow(new Date(simulation.queued_at), { addSuffix: true })}</span>
            </div>
            
            {/* Progress bar for active simulations */}
            {isActive && simulation.progress_pct !== null && (
              <div className="mt-2">
                <div className="w-full bg-gray-100 rounded-full h-1.5">
                  <div 
                    className="bg-blue-500 h-1.5 rounded-full transition-all duration-1000"
                    style={{ width: `${simulation.progress_pct}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1">
                  <span className={`text-xs ${statusConfig.color}`}>{statusConfig.label}</span>
                  <span className="text-xs text-gray-400">{simulation.progress_pct}%</span>
                </div>
              </div>
            )}
            
            {/* Status for non-active simulations */}
            {!isActive && (
              <div className="mt-1">
                <span className={`text-xs ${statusConfig.color}`}>{statusConfig.label}</span>
              </div>
            )}
          </div>
          
          {/* Right: verdict probability + settlement */}
          {verdictProb !== null && verdictProb !== undefined && (
            <div className="flex-shrink-0 text-right">
              <div className={`text-2xl font-bold ${
                verdictProb > 0.65 ? "text-red-600" :
                verdictProb > 0.45 ? "text-amber-600" : "text-green-600"
              }`}>
                {Math.round(verdictProb * 100)}%
              </div>
              <div className="text-xs text-gray-400">plaintiff verdict</div>
              
              {settlementConfig && (
                <div className={`
                  mt-1 inline-block text-xs px-2 py-0.5 rounded border font-medium
                  ${settlementConfig.color}
                `}>
                  {settlementConfig.label}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  )
}
```

---

## 10. Frontend: Simulation Wizard

**File to create:** `apps/web/app/dashboard/simulations/new/page.tsx`

```typescript
// apps/web/app/dashboard/simulations/new/page.tsx
import { createServerComponentClient } from "@supabase/auth-helpers-nextjs"
import { cookies } from "next/headers"
import { SimulationWizard } from "../_components/SimulationWizard"

export const metadata = { title: "New Simulation — Lexvanta" }

export default async function NewSimulationPage() {
  const supabase = createServerComponentClient({ cookies })
  
  // Fetch cases for the wizard dropdown
  const { data: cases } = await supabase
    .from("cases")
    .select("id, name, case_type")
    .order("created_at", { ascending: false })
    .limit(50)
  
  return (
    <div className="max-w-2xl mx-auto py-8 px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-medium text-gray-900">New Simulation</h1>
        <p className="text-sm text-gray-500 mt-1">
          Configure and run an AI jury simulation for your case
        </p>
      </div>
      <SimulationWizard cases={cases || []} />
    </div>
  )
}
```

**File to create:** `apps/web/app/dashboard/simulations/_components/SimulationWizard.tsx`

```typescript
// apps/web/app/dashboard/simulations/_components/SimulationWizard.tsx
"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

interface Case { id: string; name: string; case_type: string }
type WizardStep = "case" | "config" | "review"

const JURISDICTIONS = [
  { value: "us_sdny", label: "US Federal — Southern District of New York" },
  { value: "us_9th", label: "US Federal — 9th Circuit (California)" },
  { value: "us_sdfl", label: "US Federal — Southern District of Florida" },
  { value: "us_ndca", label: "US Federal — Northern District of California" },
  { value: "in_delhi_hc", label: "India — Delhi High Court" },
  { value: "in_bombay_hc", label: "India — Bombay High Court" },
  { value: "in_supreme_court", label: "India — Supreme Court" },
  { value: "uk_high_court", label: "UK — High Court of Justice" },
]

const CASE_TYPES = [
  { value: "criminal", label: "Criminal Defense", description: "Jury simulation for criminal trial" },
  { value: "corporate", label: "Corporate Litigation", description: "Civil litigation, IP, regulatory" },
  { value: "insurance", label: "Insurance Liability", description: "Personal injury, product liability" },
]

export function SimulationWizard({ cases }: { cases: Case[] }) {
  const router = useRouter()
  const [step, setStep] = useState<WizardStep>("case")
  
  // Form state
  const [selectedCaseId, setSelectedCaseId] = useState("")
  const [jurisdiction, setJurisdiction] = useState("us_sdny")
  const [agentCount, setAgentCount] = useState(200)
  const [caseType, setCaseType] = useState("criminal")
  const [judgePersonality, setJudgePersonality] = useState("moderate")
  
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const steps: WizardStep[] = ["case", "config", "review"]
  const stepIndex = steps.indexOf(step)
  
  async function handleSubmit() {
    setIsSubmitting(true)
    setError(null)
    
    try {
      const response = await fetch("/api/v1/simulations/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: selectedCaseId,
          simulation_type: "jury",
          config: {
            jurisdiction,
            agent_count: agentCount,
            case_type: caseType,
            judge_personality: judgePersonality,
            modules_enabled: ["jury"],
            custom_variables: []
          }
        })
      })
      
      if (!response.ok) {
        const data = await response.json()
        if (response.status === 402) {
          setError("Simulation limit reached for your plan. Please upgrade to continue.")
        } else {
          setError(data?.detail?.message || data?.detail || "Failed to start simulation.")
        }
        return
      }
      
      const { simulation_id } = await response.json()
      router.push(`/dashboard/simulations/${simulation_id}`)
      
    } catch (err) {
      setError("Network error. Please check your connection and try again.")
    } finally {
      setIsSubmitting(false)
    }
  }
  
  const selectedCase = cases.find(c => c.id === selectedCaseId)
  const selectedJurisdiction = JURISDICTIONS.find(j => j.value === jurisdiction)
  
  return (
    <div>
      {/* Step indicator */}
      <div className="flex items-center gap-1 mb-8">
        {steps.map((s, i) => (
          <div key={s} className="flex items-center gap-1">
            <div className={`
              w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium
              transition-colors
              ${i < stepIndex ? "bg-blue-600 text-white" :
                i === stepIndex ? "bg-blue-600 text-white" :
                "bg-gray-100 text-gray-400"}
            `}>
              {i < stepIndex ? "✓" : i + 1}
            </div>
            <span className={`
              text-xs capitalize mr-2
              ${i === stepIndex ? "text-gray-900 font-medium" : "text-gray-400"}
            `}>
              {s === "case" ? "Select case" : s === "config" ? "Configure" : "Review"}
            </span>
            {i < steps.length - 1 && (
              <div className="w-6 h-px bg-gray-200 mr-2" />
            )}
          </div>
        ))}
      </div>
      
      {/* Step content */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-4">
        
        {/* Step 1: Select case */}
        {step === "case" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-medium text-gray-900 mb-1">Select a case</h2>
              <p className="text-sm text-gray-500">
                The simulation uses documents uploaded to this case as its knowledge base.
              </p>
            </div>
            
            {cases.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p className="text-sm">No cases found.</p>
                <a href="/dashboard" className="text-sm text-blue-600 hover:underline mt-1 block">
                  Create a case first →
                </a>
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {cases.map(c => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedCaseId(c.id)}
                    className={`
                      w-full text-left px-4 py-3 rounded-lg border transition-all
                      ${selectedCaseId === c.id
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-200 hover:border-gray-300"
                      }
                    `}
                  >
                    <div className="text-sm font-medium text-gray-900">{c.name}</div>
                    <div className="text-xs text-gray-400 mt-0.5 capitalize">
                      {c.case_type?.replace("_", " ")}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        
        {/* Step 2: Configure */}
        {step === "config" && (
          <div className="space-y-5">
            <h2 className="text-base font-medium text-gray-900">Configure simulation</h2>
            
            {/* Jurisdiction */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Jurisdiction
              </label>
              <select
                value={jurisdiction}
                onChange={e => setJurisdiction(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm 
                           focus:outline-none focus:border-blue-400"
              >
                {JURISDICTIONS.map(j => (
                  <option key={j.value} value={j.value}>{j.label}</option>
                ))}
              </select>
            </div>
            
            {/* Case type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Case type
              </label>
              <div className="grid grid-cols-1 gap-2">
                {CASE_TYPES.map(ct => (
                  <button
                    key={ct.value}
                    onClick={() => setCaseType(ct.value)}
                    className={`
                      text-left px-4 py-3 rounded-lg border transition-all
                      ${caseType === ct.value
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-200 hover:border-gray-300"
                      }
                    `}
                  >
                    <div className="text-sm font-medium text-gray-900">{ct.label}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{ct.description}</div>
                  </button>
                ))}
              </div>
            </div>
            
            {/* Agent count */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Number of agents
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[200, 500, 1000].map(count => (
                  <button
                    key={count}
                    onClick={() => setAgentCount(count)}
                    className={`
                      py-2.5 rounded-lg border text-sm font-medium transition-all
                      ${agentCount === count
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-gray-200 hover:border-gray-300 text-gray-700"
                      }
                    `}
                  >
                    {count.toLocaleString()}
                    <div className="text-xs font-normal text-gray-400 mt-0.5">
                      {count === 200 ? "~3–5 min" : count === 500 ? "~8–12 min" : "~15–20 min"}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            
            {/* Judge personality */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Judge personality
              </label>
              <select
                value={judgePersonality}
                onChange={e => setJudgePersonality(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm 
                           focus:outline-none focus:border-blue-400"
              >
                <option value="strict">Strict — sustains 65% of objections</option>
                <option value="moderate">Moderate — balanced (most common)</option>
                <option value="lenient">Lenient — wide latitude for both sides</option>
              </select>
            </div>
          </div>
        )}
        
        {/* Step 3: Review */}
        {step === "review" && (
          <div className="space-y-4">
            <h2 className="text-base font-medium text-gray-900">Review and launch</h2>
            
            <div className="bg-gray-50 rounded-lg divide-y divide-gray-100">
              {[
                { label: "Case", value: selectedCase?.name },
                { label: "Jurisdiction", value: selectedJurisdiction?.label },
                { label: "Case type", value: CASE_TYPES.find(ct => ct.value === caseType)?.label },
                { label: "Agents", value: `${agentCount.toLocaleString()} AI agents` },
                { label: "Judge", value: judgePersonality.charAt(0).toUpperCase() + judgePersonality.slice(1) },
                { label: "Estimated time", value: agentCount <= 200 ? "3–5 minutes" : agentCount <= 500 ? "8–12 minutes" : "15–20 minutes" }
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between px-4 py-2.5">
                  <span className="text-sm text-gray-500">{label}</span>
                  <span className="text-sm font-medium text-gray-900">{value}</span>
                </div>
              ))}
            </div>
            
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Navigation buttons */}
      <div className="flex justify-between">
        <button
          onClick={() => setStep(steps[stepIndex - 1])}
          disabled={stepIndex === 0}
          className="px-4 py-2 text-sm border border-gray-200 rounded-lg text-gray-600
                     hover:border-gray-300 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Back
        </button>
        
        {step === "review" ? (
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || !selectedCaseId}
            className="px-6 py-2 text-sm bg-blue-600 text-white font-medium rounded-lg
                       hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed
                       transition-colors"
          >
            {isSubmitting ? "Launching..." : "Launch simulation →"}
          </button>
        ) : (
          <button
            onClick={() => setStep(steps[stepIndex + 1])}
            disabled={step === "case" && !selectedCaseId}
            className="px-4 py-2 text-sm bg-blue-600 text-white font-medium rounded-lg
                       hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed
                       transition-colors"
          >
            Continue
          </button>
        )}
      </div>
    </div>
  )
}
```

---

## 11. Frontend: Live Progress View

**File to create:** `apps/web/app/dashboard/simulations/[id]/page.tsx`

```typescript
// apps/web/app/dashboard/simulations/[id]/page.tsx
"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"

interface ProgressState {
  status: string
  progress_pct: number
  current_step: number
  total_steps: number
  current_verdict_probability: number | null
  stage_label: string
}

export default function SimulationProgressPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [progress, setProgress] = useState<ProgressState>({
    status: "queued",
    progress_pct: 0,
    current_step: 0,
    total_steps: 100,
    current_verdict_probability: null,
    stage_label: "Queued — waiting for worker..."
  })
  const [isComplete, setIsComplete] = useState(false)
  const [isFallback, setIsFallback] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)
  
  useEffect(() => {
    // Connect to SSE progress stream
    const sse = new EventSource(
      `/api/v1/simulations/${params.id}/progress/stream`,
      { withCredentials: true }
    )
    eventSourceRef.current = sse
    
    sse.addEventListener("progress", (e) => {
      const data = JSON.parse(e.data)
      setProgress({
        status: data.status,
        progress_pct: data.progress_pct || 0,
        current_step: data.current_step || 0,
        total_steps: data.total_steps || 100,
        current_verdict_probability: data.current_verdict_probability,
        stage_label: data.stage_label || "Processing..."
      })
    })
    
    sse.addEventListener("complete", (e) => {
      const data = JSON.parse(e.data)
      setIsComplete(true)
      setIsFallback(data.is_fallback || false)
      sse.close()
      // Redirect to report after 2 seconds
      setTimeout(() => {
        router.push(`/dashboard/simulations/${params.id}/report`)
      }, 2000)
    })
    
    sse.addEventListener("error", (e) => {
      const data = JSON.parse((e as MessageEvent).data)
      setError(data.message || "Simulation failed")
      sse.close()
    })
    
    sse.onerror = () => {
      // SSE connection dropped — fall back to polling
      sse.close()
      startPolling()
    }
    
    return () => sse.close()
  }, [params.id])
  
  function startPolling() {
    // Fallback to polling if SSE fails
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/v1/simulations/${params.id}`)
        const data = await res.json()
        
        setProgress(prev => ({
          ...prev,
          status: data.status,
          progress_pct: data.progress_pct || prev.progress_pct,
          stage_label: data.status === "running" ? `Running... ${data.progress_pct || 0}%` :
                       data.status === "reporting" ? "Generating AI report..." :
                       data.status === "preparing" ? "Building knowledge graph..." :
                       data.status
        }))
        
        if (["completed", "completed_with_fallback", "failed"].includes(data.status)) {
          clearInterval(interval)
          if (data.status !== "failed") {
            setIsComplete(true)
            setTimeout(() => router.push(`/dashboard/simulations/${params.id}/report`), 2000)
          } else {
            setError("Simulation failed. Please try again.")
          }
        }
      } catch (e) {
        // Ignore polling errors
      }
    }, 3000)
    
    return () => clearInterval(interval)
  }
  
  const verdictColor = !progress.current_verdict_probability ? "text-gray-600" :
    progress.current_verdict_probability > 0.65 ? "text-red-600" :
    progress.current_verdict_probability > 0.45 ? "text-amber-600" : "text-green-600"
  
  if (error) {
    return (
      <div className="max-w-lg mx-auto py-16 px-6 text-center">
        <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-red-600 text-xl">!</span>
        </div>
        <h2 className="text-lg font-medium text-gray-900 mb-2">Simulation failed</h2>
        <p className="text-sm text-gray-500 mb-6">{error}</p>
        <Link
          href="/dashboard/simulations/new"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white 
                     text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          Try again
        </Link>
      </div>
    )
  }
  
  if (isComplete) {
    return (
      <div className="max-w-lg mx-auto py-16 px-6 text-center">
        <div className="w-12 h-12 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-green-600 text-xl">✓</span>
        </div>
        <h2 className="text-lg font-medium text-gray-900 mb-1">Simulation complete</h2>
        {isFallback && (
          <p className="text-sm text-amber-600 mb-2">
            Report generated with limited AI analysis. 
            You can regenerate the full report later.
          </p>
        )}
        <p className="text-sm text-gray-400">Redirecting to your report...</p>
      </div>
    )
  }
  
  return (
    <div className="max-w-lg mx-auto py-12 px-6 space-y-8">
      {/* Title */}
      <div className="text-center">
        <h1 className="text-xl font-medium text-gray-900 mb-1">Simulation running</h1>
        <p className="text-sm text-gray-500">{progress.stage_label}</p>
      </div>
      
      {/* Progress bar */}
      <div>
        <div className="w-full bg-gray-100 rounded-full h-2">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all duration-1000 ease-out"
            style={{ width: `${Math.max(2, progress.progress_pct)}%` }}
          />
        </div>
        <div className="flex justify-between mt-2">
          <span className="text-xs text-gray-400">
            {progress.current_step > 0 
              ? `Step ${progress.current_step} / ${progress.total_steps}`
              : "Initializing..."
            }
          </span>
          <span className="text-xs text-gray-400">{progress.progress_pct}%</span>
        </div>
      </div>
      
      {/* Live verdict probability (updates as simulation runs) */}
      {progress.current_verdict_probability !== null && (
        <div className="bg-gray-50 rounded-xl p-6 text-center">
          <p className="text-xs text-gray-400 mb-1 uppercase tracking-wide">
            Current verdict probability
          </p>
          <div className={`text-5xl font-bold ${verdictColor}`}>
            {Math.round(progress.current_verdict_probability * 100)}%
          </div>
          <p className="text-xs text-gray-400 mt-2">
            plaintiff verdict — updates every 10 simulation steps
          </p>
        </div>
      )}
      
      {/* Stage indicators */}
      <div className="space-y-2">
        {[
          { stage: "queued", label: "Request received" },
          { stage: "preparing", label: "Building knowledge graph" },
          { stage: "running", label: "Running simulation" },
          { stage: "reporting", label: "Generating AI report" },
        ].map(({ stage, label }) => {
          const stageOrder = ["queued", "preparing", "running", "reporting"]
          const currentOrder = stageOrder.indexOf(progress.status)
          const thisOrder = stageOrder.indexOf(stage)
          const isDone = thisOrder < currentOrder
          const isCurrent = thisOrder === currentOrder
          
          return (
            <div key={stage} className="flex items-center gap-3">
              <div className={`
                w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-xs
                ${isDone ? "bg-green-500 text-white" :
                  isCurrent ? "bg-blue-500 text-white" :
                  "bg-gray-200 text-gray-400"}
              `}>
                {isDone ? "✓" : isCurrent ? "→" : "○"}
              </div>
              <span className={`text-sm ${
                isDone ? "text-gray-500 line-through" :
                isCurrent ? "text-gray-900 font-medium" :
                "text-gray-400"
              }`}>
                {label}
              </span>
              {isCurrent && (
                <span className="text-xs text-blue-600 animate-pulse">In progress...</span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
```

---

## 12. Frontend: Report Dashboard

**File to create:** `apps/web/app/dashboard/simulations/[id]/report/page.tsx`

```typescript
// apps/web/app/dashboard/simulations/[id]/report/page.tsx
import { createServerComponentClient } from "@supabase/auth-helpers-nextjs"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { ReportHeader } from "../../_components/ReportHeader"
import { VerdictCard } from "../../_components/VerdictCard"
import { ArgumentWeaknessTable } from "../../_components/ArgumentWeaknessTable"
import { StrategicRecommendations } from "../../_components/StrategicRecommendations"
import { AgentChatSection } from "../../_components/AgentChatSection"

export const metadata = { title: "Simulation Report — Lexvanta" }

export default async function SimulationReportPage({ 
  params 
}: { 
  params: { id: string } 
}) {
  const supabase = createServerComponentClient({ cookies })
  
  const { data: report } = await supabase
    .from("simulation_reports")
    .select("*")
    .eq("simulation_id", params.id)
    .single()
  
  if (!report) {
    notFound()
  }
  
  const { data: simulation } = await supabase
    .from("simulations")
    .select("*, cases(name, case_type)")
    .eq("id", params.id)
    .single()
  
  const isFallback = simulation?.status === "completed_with_fallback"
  const reportSource = report.report_source || "mirofish"
  
  return (
    <div className="max-w-4xl mx-auto py-8 px-6 space-y-6">
      <ReportHeader 
        simulation={simulation}
        caseName={simulation?.cases?.name || "Unknown Case"}
        reportQuality={reportSource}
        simulationId={params.id}
      />
      
      {/* Fallback warning */}
      {isFallback && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          <div className="flex items-start gap-3">
            <span className="text-amber-500 mt-0.5">⚠</span>
            <div>
              <div className="text-sm font-medium text-amber-800">
                Limited report — full AI analysis unavailable
              </div>
              <div className="text-xs text-amber-600 mt-0.5">
                The full MiroFish report generation timed out. This report was synthesized 
                from simulation data. Key findings are accurate, but narrative depth may be reduced.
                {/* Add re-run report button here in a future sprint */}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Main report grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <VerdictCard 
          verdictProbability={report.verdict_probability_plaintiff}
          confidenceIntervalLow={report.confidence_interval_low}
          confidenceIntervalHigh={report.confidence_interval_high}
          settlementRecommendation={report.settlement_recommendation}
          estimatedSettlementRange={report.estimated_settlement_range}
        />
        
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h3 className="text-sm font-medium text-gray-900 mb-3">Executive Summary</h3>
          <p className="text-sm text-gray-600 leading-relaxed">
            {report.executive_summary || "Analysis in progress..."}
          </p>
        </div>
      </div>
      
      {/* Argument weaknesses */}
      {report.argument_weaknesses && Array.isArray(report.argument_weaknesses) && 
       report.argument_weaknesses.length > 0 && (
        <ArgumentWeaknessTable weaknesses={report.argument_weaknesses} />
      )}
      
      {/* Strategic recommendations */}
      {report.strategic_recommendations && Array.isArray(report.strategic_recommendations) && 
       report.strategic_recommendations.length > 0 && (
        <StrategicRecommendations recommendations={report.strategic_recommendations} />
      )}
      
      {/* Agent chat section */}
      <AgentChatSection simulationId={params.id} />
    </div>
  )
}
```

**File to create:** `apps/web/app/dashboard/simulations/_components/VerdictCard.tsx`

```typescript
// apps/web/app/dashboard/simulations/_components/VerdictCard.tsx

interface VerdictCardProps {
  verdictProbability: number
  confidenceIntervalLow: number
  confidenceIntervalHigh: number
  settlementRecommendation: "SETTLE" | "FIGHT" | "UNCERTAIN"
  estimatedSettlementRange?: {
    low: number
    median: number
    high: number
  } | null
}

const SETTLEMENT_STYLES = {
  SETTLE:    { bg: "bg-red-50",    border: "border-red-200",    text: "text-red-700",    label: "SETTLE" },
  FIGHT:     { bg: "bg-green-50",  border: "border-green-200",  text: "text-green-700",  label: "FIGHT" },
  UNCERTAIN: { bg: "bg-amber-50",  border: "border-amber-200",  text: "text-amber-700",  label: "UNCERTAIN" },
}

export function VerdictCard({
  verdictProbability,
  confidenceIntervalLow,
  confidenceIntervalHigh,
  settlementRecommendation,
  estimatedSettlementRange
}: VerdictCardProps) {
  const pct = Math.round(verdictProbability * 100)
  const ciLow = Math.round(confidenceIntervalLow * 100)
  const ciHigh = Math.round(confidenceIntervalHigh * 100)
  
  const verdictColor = pct > 65 ? "text-red-600" : pct > 45 ? "text-amber-600" : "text-green-600"
  const settlement = SETTLEMENT_STYLES[settlementRecommendation] || SETTLEMENT_STYLES.UNCERTAIN
  
  const formatDollar = (cents: number) => {
    if (!cents) return "—"
    const dollars = cents / 100
    if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`
    if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(0)}K`
    return `$${dollars.toFixed(0)}`
  }
  
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <h3 className="text-sm font-medium text-gray-900 mb-4">Verdict Probability</h3>
      
      <div className="flex items-end gap-3 mb-3">
        <div className={`text-5xl font-bold ${verdictColor}`}>{pct}%</div>
        <div className="pb-1">
          <div className="text-xs text-gray-400">plaintiff verdict</div>
          <div className="text-xs text-gray-400">
            CI: {ciLow}%–{ciHigh}%
          </div>
        </div>
      </div>
      
      {/* Probability bar */}
      <div className="w-full h-2 bg-gray-100 rounded-full mb-4 overflow-hidden">
        <div 
          className={`h-full rounded-full ${
            pct > 65 ? "bg-red-500" : pct > 45 ? "bg-amber-500" : "bg-green-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      
      {/* Settlement recommendation */}
      <div className={`
        inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium
        ${settlement.bg} ${settlement.border} ${settlement.text}
      `}>
        Recommendation: {settlement.label}
      </div>
      
      {/* Settlement range (if available) */}
      {estimatedSettlementRange && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {["low", "median", "high"].map(key => (
            <div key={key} className="text-center">
              <div className="text-sm font-medium text-gray-900">
                {formatDollar((estimatedSettlementRange as Record<string, number>)[key])}
              </div>
              <div className="text-xs text-gray-400 capitalize">{key}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
```

---

## 13. Frontend: Agent Chat UI

**File to create:** `apps/web/app/dashboard/simulations/_components/AgentChatSection.tsx`

```typescript
// apps/web/app/dashboard/simulations/_components/AgentChatSection.tsx
"use client"

import { useState, useRef, useEffect } from "react"

interface Message {
  role: "user" | "assistant"
  content: string
}

const SUGGESTED_QUESTIONS = [
  "What single change would most improve our verdict probability?",
  "Which argument weakness should we fix first?",
  "What does the simulation tell us about our settlement options?",
  "Which juror demographic is our biggest challenge?"
]

export function AgentChatSection({ simulationId }: { simulationId: string }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isStreaming, setIsStreaming] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])
  
  async function sendMessage(text?: string) {
    const messageText = text || input
    if (!messageText.trim() || isStreaming) return
    
    setInput("")
    setIsExpanded(true)
    
    const userMessage: Message = { role: "user", content: messageText }
    const assistantPlaceholder: Message = { role: "assistant", content: "" }
    
    setMessages(prev => [...prev, userMessage, assistantPlaceholder])
    setIsStreaming(true)
    
    try {
      const response = await fetch(`/api/v1/simulations/${simulationId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageText,
          agent_type: "report_agent"
        })
      })
      
      if (!response.body) throw new Error("No response body")
      
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split("\n")
        buffer = lines.pop() || ""
        
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6))
              if (data.delta) {
                setMessages(prev => {
                  const updated = [...prev]
                  updated[updated.length - 1] = {
                    ...updated[updated.length - 1],
                    content: updated[updated.length - 1].content + data.delta
                  }
                  return updated
                })
              }
            } catch { /* Skip parse errors */ }
          }
        }
      }
    } catch (err) {
      setMessages(prev => {
        const updated = [...prev]
        updated[updated.length - 1] = {
          role: "assistant",
          content: "Sorry, I couldn't process that request. Please try again."
        }
        return updated
      })
    } finally {
      setIsStreaming(false)
    }
  }
  
  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      {/* Header — click to expand */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
      >
        <div className="text-left">
          <div className="text-sm font-medium text-gray-900">Ask the Report Agent</div>
          <div className="text-xs text-gray-400 mt-0.5">
            Ask strategic questions about your simulation results
          </div>
        </div>
        <span className="text-gray-400 text-lg">{isExpanded ? "−" : "+"}</span>
      </button>
      
      {isExpanded && (
        <div className="border-t border-gray-100">
          {/* Messages */}
          <div className="h-64 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-gray-400 mb-3">Suggested questions:</p>
                {SUGGESTED_QUESTIONS.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(q)}
                    className="block w-full text-left text-xs text-gray-600 bg-gray-50 
                               hover:bg-gray-100 rounded-lg px-3 py-2 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            ) : (
              messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`
                    max-w-[80%] rounded-xl px-3 py-2 text-sm leading-relaxed
                    ${msg.role === "user" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-800"}
                  `}>
                    {msg.content || (isStreaming && i === messages.length - 1 
                      ? <span className="text-gray-400">●●●</span>
                      : ""
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
          
          {/* Input */}
          <div className="border-t border-gray-100 p-3">
            <form 
              onSubmit={(e) => { e.preventDefault(); sendMessage() }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your simulation results..."
                disabled={isStreaming}
                className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-2 
                           focus:outline-none focus:border-blue-400 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || isStreaming}
                className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm
                           hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                →
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
```

---

## 14. New Database Migrations Required

Run these SQL migrations in order:

```sql
-- Migration 001: Update simulation status check constraint
ALTER TABLE simulations 
DROP CONSTRAINT IF EXISTS simulations_status_check;
ALTER TABLE simulations 
ADD CONSTRAINT simulations_status_check 
CHECK (status IN (
    'queued','preparing','running','reporting',
    'completed','completed_with_fallback','failed','cancelled'
));

-- Migration 002: Create simulation_events table (safe)
CREATE TABLE IF NOT EXISTS simulation_events (
    id BIGSERIAL PRIMARY KEY,
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    data JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sim_events_sim_id_created 
    ON simulation_events(simulation_id, created_at DESC);
ALTER TABLE simulation_events ENABLE ROW LEVEL SECURITY;

-- Migration 003: Create variable_injections table
CREATE TABLE IF NOT EXISTS variable_injections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    submitted_by UUID NOT NULL REFERENCES users(id),
    injection_text TEXT NOT NULL,
    injection_type TEXT NOT NULL DEFAULT 'external_event'
        CHECK (injection_type IN ('new_evidence','witness_change','judicial_ruling',
                                   'external_event','settlement_change')),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','processing','applied','rejected','failed')),
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    applied_at TIMESTAMPTZ,
    applied_at_step INTEGER,
    verdict_probability_before FLOAT,
    verdict_probability_after FLOAT,
    impact_delta FLOAT,
    error_message TEXT
);
ALTER TABLE variable_injections ENABLE ROW LEVEL SECURITY;

-- Migration 004: Create agent_chat_sessions table
CREATE TABLE IF NOT EXISTS agent_chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    agent_persona_label TEXT,
    agent_type TEXT DEFAULT 'report_agent'
        CHECK (agent_type IN ('juror','judge','opposing_counsel','report_agent')),
    messages JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE agent_chat_sessions ENABLE ROW LEVEL SECURITY;

-- Migration 005: Add report quality columns to simulation_reports
ALTER TABLE simulation_reports 
ADD COLUMN IF NOT EXISTS report_source TEXT DEFAULT 'mirofish',
ADD COLUMN IF NOT EXISTS report_quality TEXT DEFAULT 'tier_1',
ADD COLUMN IF NOT EXISTS injection_impact_summary JSONB;
```

---

## 15. Environment Variables Checklist

```bash
# apps/api/.env — MUST have all of these set

# Supabase
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# MiroFish timeouts (seconds) — DO NOT use old variable names
LEXVANTA_MIROFISH_HTTP_TIMEOUT=120
LEXVANTA_PREPARE_TIMEOUT=600
LEXVANTA_RUN_TIMEOUT=1800
LEXVANTA_REPORT_TIMEOUT=7200
LEXVANTA_POLL_INTERVAL=5

# LLM APIs (for Tier 2 synthesis and Agent Chat)
ANTHROPIC_API_KEY=sk-ant-...

# MiroFish backend URL (where MiroFish is running)
MIROFISH_BASE_URL=http://localhost:5001

# Apps/web/.env.local
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

---

## 16. Worker Process Management

### Correct start commands (use these, nothing else)

```powershell
# PowerShell — run each in a separate terminal window

# Terminal 1: MiroFish backend
Set-Location MiroFish/backend
../.venv311/Scripts/python.exe run.py

# Terminal 2: FastAPI
Set-Location apps/api
c:/python314/python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 3: Simulation worker
Set-Location apps/api
c:/python314/python.exe -m workers.simulation_worker

# Terminal 4: Report worker (with explicit timeout)
Set-Location apps/api
$env:LEXVANTA_REPORT_TIMEOUT='7200'
c:/python314/python.exe -m workers.report_worker

# Terminal 5: Next.js frontend
Set-Location apps/web
npm run dev
```

### Kill stale processes before starting (run this first)

```powershell
# Find and kill any existing workers before starting fresh
Get-Process -Name "python*" | Stop-Process -Force
# Then start workers fresh in order: MiroFish → API → workers → frontend
```

---

## 17. Testing Checklist

Run through these manually before calling the feature "working":

**Basic flow:**
- [ ] Create a case with at least 1 uploaded document
- [ ] Navigate to `/dashboard/simulations` — page loads without error
- [ ] Click "New simulation" — wizard opens
- [ ] Select case → configure → review → launch → see progress page
- [ ] Progress bar moves and stage label updates while simulation runs
- [ ] Simulation completes and redirects to report automatically
- [ ] Report shows verdict probability, argument weaknesses, recommendations

**Superpower features:**
- [ ] PDF export button downloads a real PDF (not 404)
- [ ] Agent Chat section expands and responds to questions
- [ ] Variable injection accepted while simulation running
- [ ] Simulation with fallback report shows amber warning banner

**Status correctness:**
- [ ] A completed simulation with full MiroFish report has `status = 'completed'` and `report_source = 'mirofish'`
- [ ] A simulation that timed out and used Tier 2 synthesis has `status = 'completed'`, `report_source = 'synthesized'`
- [ ] A simulation that truly fell back has `status = 'completed_with_fallback'`, `report_source = 'fallback'`

**Data isolation:**
- [ ] Create a second org/user — confirm their simulations do NOT appear in the first org's list
- [ ] Attempt to fetch simulation by ID from wrong org — confirm 404 response

---

## 18. Production Deployment Runbook

### What runs where

| Process | Command | Must be running | Notes |
|---------|---------|----------------|-------|
| MiroFish backend | `python run.py` from MiroFish/backend | Yes | Start first |
| FastAPI | `uvicorn main:app --port 8000` | Yes | Serves API routes |
| Simulation worker | `python -m workers.simulation_worker` | Yes | Processes prepare + run jobs |
| Report worker | `python -m workers.report_worker` | Yes | Processes report jobs |
| Next.js frontend | `npm run dev` or build+start | Yes | Serves UI |

### Health check

To verify everything is working:

```bash
# 1. Check API is up
curl http://localhost:8000/health

# 2. Check MiroFish is up (adjust port if different)
curl http://localhost:5001/health

# 3. Check worker locks (should show PIDs)
cat /tmp/lexvanta_simulation_worker.pid
cat /tmp/lexvanta_report_worker.pid

# 4. Check queue depth (should be low or 0)
# Run in Python: 
# supabase.table("simulation_jobs").select("status", count="exact").eq("status", "queued").execute()
```

### If simulations get stuck

If simulations show `running` status for more than 30 minutes with no progress:

1. Check MiroFish backend is still running (not crashed)
2. Check simulation_worker.py process is alive: `cat /tmp/lexvanta_simulation_worker.pid`
3. If worker is dead, restart it (it will re-claim stuck jobs on next poll)
4. If MiroFish is stuck, restart it and the simulation will retry automatically

### Monitoring to add (future sprint)

- Alert when simulation stuck in `running` for >60 minutes → possible worker crash
- Alert when fallback rate >15% in any 24-hour period → MiroFish performance issue
- Alert when `simulation_jobs` queue depth >20 → workers not keeping up

---

*Document end. Feed this entire file to GPT Codex with: "Implement all changes described in this document for the Lexvanta codebase. Start with the database migrations, then the backend bug fixes, then new backend features, then frontend routes in the order listed."*
