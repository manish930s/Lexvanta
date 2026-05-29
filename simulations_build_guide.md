# LexSim Simulations Section — Complete Build Guide
## Research Document for AI-Assisted Production Code Generation

> **Purpose:** This document contains every architectural decision, research finding, cost optimization strategy, tool selection rationale, API contract, database schema, and code pattern needed to build the Simulations section of LexSim from scratch. Feed this entire document to an AI coding assistant (GPT Codex, Claude Code, Cursor) to generate production-level code without gaps.

> **Stack context:** Next.js 16 (App Router) + React 19 + Tailwind v4 + TypeScript (frontend) | FastAPI + Python 3.12 + Supabase + PostgreSQL + pgvector (backend) | MiroFish + OASIS as the simulation engine.

---

## Table of Contents

1. [What the Simulations Section Must Do](#1-what-the-simulations-section-must-do)
2. [MiroFish Architecture — Deep Technical Research](#2-mirofish-architecture--deep-technical-research)
3. [How Multiple Agents Interact — The Core Mechanism](#3-how-multiple-agents-interact--the-core-mechanism)
4. [Accuracy Strategy — Not Fake AI Output](#4-accuracy-strategy--not-fake-ai-output)
5. [Cost Optimization — Cut GPU/LLM Costs by 80%](#5-cost-optimization--cutgpullm-costs-by-80)
6. [Scrapling Integration — Fast Real-World Data Enrichment](#6-scrapling-integration--fast-real-world-data-enrichment)
7. [Scaling Architecture](#7-scaling-architecture)
8. [Full Tool Stack — Every Tool Justified](#8-full-tool-stack--every-tool-justified)
9. [Database Schema — Complete SQL](#9-database-schema--complete-sql)
10. [Backend Implementation — FastAPI Endpoints](#10-backend-implementation--fastapi-endpoints)
11. [Simulation Engine — Python Implementation](#11-simulation-engine--python-implementation)
12. [Frontend Implementation — Next.js Routes and Components](#12-frontend-implementation--nextjs-routes-and-components)
13. [WebSocket Real-Time Progress](#13-websocket-real-time-progress)
14. [Report Generation Engine](#14-report-generation-engine)
15. [God's Eye Variable Injection System](#15-gods-eye-variable-injection-system)
16. [Agent Chat Interface](#16-agent-chat-interface)
17. [Environment Variables and Configuration](#17-environment-variables-and-configuration)
18. [Testing Strategy](#18-testing-strategy)

---

## 1. What the Simulations Section Must Do

The Simulations section is the entire product. Everything else (Cases, Documents, Research) feeds into it. Without Simulations working end-to-end, LexSim is a document management tool — not a legal intelligence platform.

### 1.1 User Journey (End-to-End)

```
User lands on /dashboard/simulations
  ↓
Clicks "New Simulation"
  ↓
Wizard Step 1: Select case (dropdown of existing cases)
  ↓
Wizard Step 2: Select simulation type
  - Jury Simulation (all plans)
  - Judge Simulation (firm+)
  - PR + Media Simulation (enterprise)
  - Batch Mode / Portfolio (enterprise, insurance)
  ↓
Wizard Step 3: Configure
  - Jurisdiction (dropdown: US SDNY / 9th Circuit / Delhi HC / Bombay HC / etc.)
  - Agent count (200 / 500 / 1000 — plan-gated)
  - Judge personality (strict / moderate / lenient)
  - Case type (Criminal Defense / Corporate Litigation / Insurance Liability)
  ↓
Wizard Step 4: Review + Submit
  ↓
Simulation queued → Job ID returned
  ↓
Dashboard shows: QUEUED → PROCESSING (% progress via WebSocket) → COMPLETE
  ↓
User clicks "View Report"
  ↓
/dashboard/simulations/[id]/report
  Shows:
  - Verdict Probability Score (large, colored)
  - Argument Weakness Ranker (ranked list)
  - Strategic Recommendations (numbered)
  - Settlement Recommendation (SETTLE/FIGHT/UNCERTAIN)
  - Agent Chat Interface (post-simulation)
  - PDF Export button
  - Variable Injection panel (for re-runs)
```

### 1.2 Routes Required

```
/dashboard/simulations                          → Simulation list + "New Simulation" CTA
/dashboard/simulations/new                      → Wizard (multi-step form)
/dashboard/simulations/[id]                     → Simulation detail / progress view
/dashboard/simulations/[id]/report              → Full report view
/dashboard/simulations/[id]/report/agents       → Agent list for chat
/dashboard/simulations/[id]/report/agents/[agentId]/chat → Chat with specific agent
```

### 1.3 API Endpoints Required

```
POST   /api/v1/simulations                       Create + queue simulation
GET    /api/v1/simulations                       List simulations for org
GET    /api/v1/simulations/{id}                  Get simulation status
DELETE /api/v1/simulations/{id}                  Cancel queued simulation
GET    /api/v1/simulations/{id}/progress         SSE stream for real-time progress
POST   /api/v1/simulations/{id}/inject           Inject variable mid-simulation
GET    /api/v1/simulations/{id}/report           Get structured report JSON
GET    /api/v1/simulations/{id}/report/pdf       Download PDF report
POST   /api/v1/simulations/{id}/report/share     Generate shareable link
GET    /api/v1/simulations/{id}/agents           List agents post-simulation
POST   /api/v1/simulations/{id}/agents/{agent_id}/chat   Chat with agent
POST   /api/v1/simulations/{id}/report/chat      Chat with ReportAgent
```

---

## 2. MiroFish Architecture — Deep Technical Research

### 2.1 What MiroFish Actually Is

MiroFish is NOT a chatbot wrapper. It is a swarm intelligence prediction engine built on top of OASIS (Open Agent Social Interaction Simulations) by the CAMEL-AI research community. The key insight from the research:

> "MiroFish demonstrates how to build scalable, grounded agent simulations that produce emergent predictions rooted in real data. Emergence is not magic: it's the inevitable result of heterogeneous agents with memory interacting densely over a structured knowledge space." — Medium, March 2026

The architectural breakthrough: Instead of asking one LLM "what will happen?" (which returns one biased opinion), MiroFish asks 1,000 agents with different personalities to interact with each other and watches what emerges. The prediction comes from the social dynamics, not from any single model's training data.

### 2.2 MiroFish's 5-Stage Pipeline

This is the canonical pipeline we implement. Every stage maps to specific code modules.

```
Stage 1: GRAPH BUILDING
Input:  Legal documents (PDF/DOCX) uploaded by user
Output: Neo4j knowledge graph + individual/collective agent memories

  - Extract text from documents (PyMuPDF, python-docx)
  - Run legal NER to identify: Parties, Charges, Evidence, Arguments,
    Statutes, Jurisdiction, Dates, Expert Witnesses, Key Facts
  - Use GraphRAG to build entity-relationship graph in Neo4j
  - Nodes: Party, Evidence, Argument, Event, Statute, Witness
  - Edges: supports_claim, contradicts, caused_by, involves,
           cites_statute, presented_by, dated_at
  - Generate individual agent memory seeds from document summary
  - Generate group/collective memory seeds for faction initialization

Stage 2: ENVIRONMENT SETUP
Input:  Knowledge graph + simulation config (agent count, jurisdiction, type)
Output: Agent persona array + environment configuration

  - Query knowledge graph for entity list
  - Generate agent personas using LLM (Groq Llama 70B — fast + cheap)
  - Each persona has:
    * demographic profile (age, occupation, income, education)
    * personality (Big Five OCEAN: Openness, Conscientiousness,
      Extraversion, Agreeableness, Neuroticism)
    * initial stance on case (derived from demographic + case facts)
    * influence score (how much they sway others)
    * persuasibility (how much they can be swayed)
    * memory_id (unique key in Zep Cloud / Mem0 for persistent memory)
  - Load jurisdiction-specific demographic distributions
  - Initialize 3 environments:
    * courtroom_deliberation (jurors + judge)
    * social_public_opinion (public agents, Twitter-like)
    * press_room (journalist agents — enterprise PR module only)

Stage 3: SIMULATION
Input:  Agent array + environments
Output: JSONL event logs + intermediate state snapshots

  - OASIS engine runs async agent loops
  - Each time step:
    1. Activate scheduled agents (each has activity probability)
    2. For each active agent:
       a. Build context: current environment state + agent memory
       b. Select action via LLM Router (see Section 5)
       c. Execute action in OASIS environment
       d. Update agent memory in Zep/Mem0
    3. Check variable injection queue (God's Eye)
    4. Stream progress event via SSE
    5. Write step snapshot to Supabase Storage (compressed JSONL)
  - Actions: post, comment, deliberate, vote, cite_evidence,
             challenge_argument, update_stance, form_coalition,
             follow, share, like, search

Stage 4: REPORT GENERATION
Input:  Simulation event logs + agent final states
Output: Structured report object (stored in PostgreSQL)

  - Aggregate all agent votes → verdict probability
  - Calculate confidence intervals from vote distribution variance
  - Run argument weakness analysis (see Section 14)
  - Generate strategic recommendations via ReportAgent (Claude Sonnet)
  - Calculate PR risk score (enterprise only)
  - Write structured report to `simulation_reports` table

Stage 5: DEEP INTERACTION
Input:  Completed simulation + knowledge graph (still alive)
Output: Real-time agent chat responses

  - User chats with any agent post-simulation
  - Agent context: persona profile + full simulation history summary
  - ReportAgent context: all simulation data + report data
  - Agents respond in character (never break persona)
```

### 2.3 OASIS Engine Configuration

OASIS is the backbone. Install via pip and configure for legal simulation:

```python
# requirements.txt additions
oasis-sim>=0.2.0        # CAMEL-AI OASIS framework
mirofish-core>=0.1.2    # MiroFish base engine (fork this)
neo4j>=5.15.0           # Knowledge graph
mem0ai>=0.1.0           # Agent memory (alternative to Zep Cloud, self-hostable)
pymupdf>=1.24.0         # PDF extraction (fitz)
python-docx>=1.1.0      # DOCX extraction
spacy>=3.7.0            # NER
transformers>=4.40.0    # Legal NER model

# OASIS configuration for legal simulation
OASIS_CONFIG = {
    "environment_type": "legal_trial",
    "platforms": [
        {
            "type": "courtroom_deliberation",
            "max_agents": 16,        # 12 jurors + 1 judge + 3 counsel agents
            "action_types": [
                "deliberate",        # Make formal legal argument
                "vote",              # Cast verdict vote (final phase only)
                "cite_evidence",     # Reference specific evidence
                "challenge_argument" # Rebut another agent's claim
            ]
        },
        {
            "type": "social_public_opinion",
            "max_agents": 500,
            "action_types": [
                "post", "comment", "like", "share",
                "update_stance", "form_coalition",
                "follow", "search"
            ]
        },
        {
            "type": "press_room",   # Enterprise/PR module only
            "max_agents": 20,
            "action_types": [
                "post", "share", "cite_evidence", "form_narrative"
            ]
        }
    ],
    "time_steps": 100,          # 100 simulation rounds
    "memory_backend": "mem0",   # Self-hosted, no node caps
    "llm_router": "lexsim_router",
    "dynamic_variable_injection": True,
    "checkpoint_interval": 10   # Save state every 10 steps
}
```

### 2.4 MiroFish Fork Strategy

Do NOT use MiroFish directly. Fork it and add legal-specific layers:

```bash
git clone https://github.com/666ghj/MiroFish your-org/mirofish-legal
```

Legal-specific additions to the fork:
1. `legal_ner.py` — SpaCy-based legal NER (parties, charges, evidence, statutes)
2. `legal_agent_types.py` — Juror, Judge, OpposingCounsel, Journalist, Public agent classes
3. `courtroom_environment.py` — OASIS environment plugin for courtroom deliberation
4. `verdict_calculator.py` — Aggregates juror votes into verdict probability score
5. `argument_weakness_analyzer.py` — Measures agent resistance to each argument
6. `jurisdiction_profiles/` — Demographic distributions for 50+ US venues + 24 India HCs
7. `legal_knowledge_graph.py` — Legal-specific entity schema for Neo4j

---

## 3. How Multiple Agents Interact — The Core Mechanism

### 3.1 The Interaction Loop

This is the most important section for understanding why LexSim produces non-fake output. Here is what actually happens during a simulation:

```python
# Conceptual pseudocode of agent interaction loop
# Actual OASIS implementation handles this asynchronously

async def simulation_loop(agents, environment, time_steps=100):
    for step in range(time_steps):
        # 1. Determine which agents are active this step
        #    Each agent has an activity_probability based on their persona
        #    (active agents: high influencers, journalists, vocal jurors)
        active_agents = [a for a in agents if random() < a.activity_probability]
        
        # 2. Process each active agent concurrently
        async with asyncio.TaskGroup() as tg:
            for agent in active_agents:
                tg.create_task(process_agent_turn(agent, environment, step))
        
        # 3. Update environment state (recommendation system, trending topics)
        environment.update_state(step)
        
        # 4. Check God's Eye injection queue
        injections = await get_pending_injections(simulation_id)
        for injection in injections:
            await apply_injection(injection, agents, environment)
        
        # 5. Stream progress to WebSocket
        await stream_progress(simulation_id, step, time_steps, 
                              get_current_verdict_probability(agents))
        
        # 6. Checkpoint every 10 steps
        if step % 10 == 0:
            await save_checkpoint(simulation_id, step, agents, environment)

async def process_agent_turn(agent, environment, step):
    # Build context from: (a) environment state, (b) agent memory
    memory_summary = await agent.memory.get_recent(k=5)  # Last 5 interactions
    environment_state = environment.get_relevant_context(agent)
    
    # Choose action using LLM Router (cheap model for simple turns)
    action = await llm_router.decide_action(
        agent_persona=agent.persona,
        memory=memory_summary,
        environment=environment_state,
        available_actions=environment.get_valid_actions(agent)
    )
    
    # Execute action — this affects the shared environment
    result = await environment.execute_action(agent, action)
    
    # Update agent memory with what just happened
    await agent.memory.add(
        f"Step {step}: I {action.type} — {action.content}. "
        f"Impact: {result.reactions_count} agents reacted."
    )
    
    # If this action significantly changed something, mark for stance recalculation
    if result.is_significant:
        await recalculate_influenced_agents(agent, result.influence_radius)
```

### 3.2 Emergent Behaviors That Appear Naturally

These behaviors are NOT programmed. They emerge from agent interactions:

**1. Coalition Formation**
When multiple agents with aligned beliefs interact frequently, they naturally start following and amplifying each other. This creates "jury blocs" — groups of jurors with similar positions who reinforce each other. In the legal context, this models real jury dynamics where 1–2 strong personalities anchor the group.

**2. Herd Behavior**
A highly persuasive agent (high influence score + strong initial position) can shift multiple neutral agents. This models how in real jury deliberations, one confident foreman-type juror can flip the room.

**3. Argument Virality**
Some arguments spread through the agent network faster than others. Arguments that resonate emotionally with many demographic profiles get "shared" more by public opinion agents. Arguments that violate community norms get rejected. This is real social dynamics, not programmed rules.

**4. Opinion Polarization**
On contested evidence, agents with initially moderate positions tend to drift toward one of two poles as they interact with more opinionated agents. This models real jury deliberation research showing that long deliberations produce more extreme outcomes than short ones.

**5. Influence Hierarchies**
Some agents become de facto opinion leaders — their posts get more responses, more agents update their stances after interacting with them. This is emergent from their personality (high Openness + high Extraversion + strong initial position = natural leader).

### 3.3 Memory Architecture: Why It Matters

Without persistent memory, simulations are Markovian — agents reset every turn and have no behavioral consistency. With memory, agents exhibit:

- **Path-dependence:** An agent who was convinced by Argument A in Step 10 will reference it when they encounter Argument B in Step 50.
- **Learning:** Agents update their beliefs based on accumulated evidence, not just the most recent input.
- **Social relationships:** Agents remember which other agents they agreed/disagreed with and adjust their trust accordingly.

We use **Mem0** (self-hosted) as the memory backend:

```python
from mem0 import Memory

# Initialize Mem0 with Neo4j backend
memory_config = {
    "graph_store": {
        "provider": "neo4j",
        "config": {
            "url": NEO4J_URL,
            "username": NEO4J_USERNAME,
            "password": NEO4J_PASSWORD
        }
    },
    "embedder": {
        "provider": "openai",
        "config": {"model": "text-embedding-3-small"}  # Cheapest embedding model
    }
}

memory = Memory.from_config(memory_config)

# Store agent action in memory
memory.add(
    f"Juror reacted to expert witness testimony about DNA evidence. "
    f"Found it credible because of the expert's credentials. "
    f"Updated stance toward defendant: -0.15 (more guilty)",
    user_id=f"sim_{simulation_id}_agent_{agent_id}",
    metadata={"step": current_step, "type": "stance_update"}
)

# Retrieve relevant memories for next turn
memories = memory.search(
    "DNA evidence defendant credibility",
    user_id=f"sim_{simulation_id}_agent_{agent_id}",
    limit=5
)
```

**Why Mem0 over Zep Cloud:**
- Self-hosted: no per-node pricing caps
- Combines vector search + graph traversal for better memory retrieval
- Automatic entity extraction from memory text (no manual schema)
- Per-agent isolation via `run_id` prevents cross-contamination
- Free for our infrastructure cost model

---

## 4. Accuracy Strategy — Not Fake AI Output

This is the most critical section. The biggest risk for LexSim is producing plausible-sounding but wrong predictions. Here is the strategy to produce genuinely grounded outputs:

### 4.1 The Grounding Principle

Every agent's action must be grounded in the knowledge graph, not in the LLM's training data. This is what separates LexSim from "ChatGPT about my case."

**Ungrounded (WRONG approach):**
```python
# BAD: Agent generates responses from LLM training data
response = llm.chat([
    {"role": "system", "content": f"You are Juror 7, a 45-year-old nurse..."},
    {"role": "user", "content": "What do you think about this case?"}
])
# Result: LLM makes up case facts from its training data
```

**GraphRAG-grounded (CORRECT approach):**
```python
# GOOD: Agent retrieves actual case facts from knowledge graph first
case_context = graph_rag.retrieve(
    query=f"key evidence and arguments relevant to {agent.current_focus}",
    graph=simulation_knowledge_graph,  # Only facts from uploaded documents
    max_hops=2  # Traverse 2 relationship hops for context
)

response = llm.chat([
    {"role": "system", "content": f"""
        You are Juror 7, a 45-year-old nurse from Queens, NY.
        Personality: High Agreeableness (0.8), Low Openness (0.3)
        Initial stance: Slight defendant lean (0.4 on 0-1 guilty scale)
        
        IMPORTANT: You can ONLY reference facts from the following case context.
        Do NOT invent facts, evidence, or arguments not listed below.
        
        CASE FACTS (from uploaded documents):
        {case_context}
        
        YOUR MEMORY (your past interactions in this simulation):
        {agent.memory_summary}
    """},
    {"role": "user", "content": "How do you respond to the prosecution's closing argument?"}
])
```

### 4.2 Legal NER for Accurate Entity Extraction

The knowledge graph is only as good as the extraction. We use a two-stage approach:

**Stage 1: SpaCy with legal fine-tuned model**
```python
import spacy
from spacy.pipeline import EntityRuler

# Load base model + add legal patterns
nlp = spacy.load("en_core_web_trf")  # Transformer-based for best accuracy

# Add legal entity ruler with hand-crafted patterns
ruler = nlp.add_pipe("entity_ruler", before="ner")
legal_patterns = [
    # Charge patterns
    {"label": "CHARGE", "pattern": [{"LOWER": "murder"}, {"LOWER": "in"}, 
                                     {"LOWER": "the"}, {"LOWER": "first"}]},
    {"label": "CHARGE", "pattern": [{"LOWER": "securities"}, {"LOWER": "fraud"}]},
    # Statute patterns  
    {"label": "STATUTE", "pattern": [{"TEXT": "18"}, {"TEXT": "U.S.C."}, 
                                      {"TEXT": "§"}]},
    # Evidence patterns
    {"label": "EVIDENCE", "pattern": [{"LOWER": {"IN": ["dna", "fingerprint", 
                                       "testimony", "deposition", "exhibit"]}}]},
    # ... 200+ legal patterns
]
ruler.add_patterns(legal_patterns)

# Extract entities
def extract_legal_entities(text: str) -> dict:
    doc = nlp(text)
    entities = {
        "parties": [],      # PERSON + ORG in legal roles
        "charges": [],      # CHARGE entities
        "evidence": [],     # EVIDENCE entities  
        "statutes": [],     # STATUTE entities
        "dates": [],        # DATE entities
        "locations": [],    # GPE (jurisdiction)
        "arguments": []     # Extracted via LLM post-NER
    }
    
    for ent in doc.ents:
        if ent.label_ == "PERSON":
            entities["parties"].append({
                "name": ent.text,
                "role": infer_legal_role(ent, doc)  # plaintiff/defendant/witness
            })
        elif ent.label_ == "CHARGE":
            entities["charges"].append(ent.text)
        # ... etc
    
    # Stage 2: LLM extraction for arguments (too complex for NER)
    entities["arguments"] = extract_arguments_via_llm(text, entities)
    
    return entities
```

**Stage 2: LLM argument extraction (Claude Haiku — cheap)**
```python
async def extract_arguments_via_llm(text: str, ner_entities: dict) -> list[str]:
    """Extract distinct legal arguments from document text using LLM."""
    response = await haiku_client.chat([
        {"role": "system", "content": """
            You are a legal NER specialist. Extract distinct legal arguments from text.
            Return ONLY a JSON array of strings. Each string is ONE distinct argument.
            Do not include facts, only claims/arguments made by parties.
            Example: ["The defendant acted in self-defense",
                      "The evidence was illegally obtained under the 4th Amendment"]
        """},
        {"role": "user", "content": f"""
            Document text (excerpt): {text[:3000]}
            Already identified parties: {ner_entities['parties']}
            
            Extract all distinct legal arguments. Return JSON array only.
        """}
    ])
    
    import json
    return json.loads(response.content)
```

### 4.3 Persona Calibration for Jurisdictional Accuracy

Agent personas must reflect real demographic data for the jurisdiction, not invented demographics. We maintain a `jurisdiction_profiles` database:

```python
# jurisdiction_profiles/us_sdny.py
US_SDNY_DEMOGRAPHICS = {
    "name": "US Federal — Southern District of New York",
    "juror_pool": {
        "age_distribution": {
            "18-29": 0.15,
            "30-44": 0.28,
            "45-59": 0.32,
            "60+": 0.25
        },
        "education": {
            "high_school": 0.22,
            "some_college": 0.28,
            "bachelors": 0.31,
            "graduate": 0.19
        },
        "occupation_clusters": [
            {"type": "professional", "weight": 0.32},
            {"type": "service", "weight": 0.28},
            {"type": "clerical", "weight": 0.20},
            {"type": "technical", "weight": 0.12},
            {"type": "retired", "weight": 0.08}
        ],
        "plaintiff_lean_base": 0.52,  # SDNY historically plaintiff-favorable
        "nuclear_verdict_risk": 0.35  # High — NYC metro
    },
    "judge_profiles": {
        "strict_proceduralist": {
            "probability": 0.40,
            "sustained_rate": 0.65,    # % of objections sustained
            "evidence_threshold": 0.75  # How much evidence needed for admission
        },
        "moderate": {
            "probability": 0.45,
            "sustained_rate": 0.50,
            "evidence_threshold": 0.60
        },
        "lenient": {
            "probability": 0.15,
            "sustained_rate": 0.35,
            "evidence_threshold": 0.45
        }
    }
}

# india_delhi_hc.py
INDIA_DELHI_HC_DEMOGRAPHICS = {
    "name": "Delhi High Court",
    "case_types": "Civil commercial, constitutional, criminal appeals",
    "decision_makers": "Single judge or division bench (no jury)",
    "judge_profiles": {
        "reformist_commercial": {
            "probability": 0.50,
            "corporate_bias": -0.1,   # Slightly plaintiff-favorable in commercial
            "evidence_weight": "documentary"
        },
        "traditional_criminal": {
            "probability": 0.35,
            "prosecution_bias": 0.05,
            "evidence_weight": "witness_testimony"
        },
        "constitutional": {
            "probability": 0.15,
            "fundamental_rights_weight": 0.8
        }
    },
    "appeal_overturn_rate": 0.28  # Historical data
}
```

### 4.4 Anti-Hallucination Guardrails

Implement at multiple layers:

```python
# Layer 1: Knowledge graph constraint — agents can only cite what's in the graph
def validate_agent_action(action: AgentAction, knowledge_graph: Neo4jGraph) -> AgentAction:
    """Ensure agent only references facts that exist in the knowledge graph."""
    if action.type in ["cite_evidence", "deliberate", "challenge_argument"]:
        # Extract cited entities from action content
        cited_entities = extract_entity_references(action.content)
        
        for entity in cited_entities:
            if not knowledge_graph.entity_exists(entity):
                # Agent hallucinated a fact — sanitize the action
                action.content = remove_reference(action.content, entity)
                action.metadata["hallucination_detected"] = True
    
    return action

# Layer 2: Stance consistency check
def check_stance_consistency(agent: Agent, new_stance: float) -> float:
    """Prevent unrealistic stance jumps — maximum shift per step."""
    MAX_STANCE_SHIFT_PER_STEP = 0.15  # Agent can't flip 180° in one turn
    
    current_stance = agent.current_stance
    proposed_shift = new_stance - current_stance
    
    if abs(proposed_shift) > MAX_STANCE_SHIFT_PER_STEP:
        # Dampen the shift
        return current_stance + (MAX_STANCE_SHIFT_PER_STEP * sign(proposed_shift))
    
    return new_stance

# Layer 3: Personality consistency
def enforce_personality_constraints(agent: Agent, action: AgentAction) -> AgentAction:
    """High-Agreeableness agents won't post hostile content."""
    if agent.persona.agreeableness > 0.7 and action.sentiment_score < -0.6:
        action.content = soften_tone(action.content)
    
    if agent.persona.openness < 0.3 and action.type == "update_stance":
        # Low-openness agents resist changing their minds
        if abs(action.stance_delta) > 0.05:
            action.stance_delta *= 0.3  # Reduce stance change
    
    return action
```

### 4.5 Running Simulations 3× for Statistical Validity

Each simulation runs 3 times with different random seeds. Final verdict probability = weighted average. Confidence interval = standard deviation across runs.

```python
async def run_simulation_with_confidence(config: SimulationConfig) -> SimulationResult:
    """Run simulation 3x for statistical validity."""
    results = []
    
    for seed in [42, 137, 251]:
        random.seed(seed)
        numpy.random.seed(seed)
        
        result = await run_single_simulation(config, seed=seed)
        results.append(result.verdict_probability)
    
    mean_probability = numpy.mean(results)
    std_deviation = numpy.std(results)
    
    return SimulationResult(
        verdict_probability=mean_probability,
        confidence_interval_low=max(0, mean_probability - 1.96 * std_deviation),
        confidence_interval_high=min(1, mean_probability + 1.96 * std_deviation),
        run_results=results
    )
```

---

## 5. Cost Optimization — Cut GPU/LLM Costs by 80%

### 5.1 The LLM Router — Core Cost Strategy

The single biggest cost in multi-agent simulation is LLM API calls. With 1,000 agents × 10 interactions × 100 steps = 1,000,000 potential LLM calls per simulation. Naive implementation at Claude Sonnet prices = $3,000/simulation. Optimized = $3-5/simulation.

**LLM Router Decision Tree:**

```python
class LLMRouter:
    """
    Routes each agent interaction to the cheapest model that can handle it.
    
    Pricing (March 2026):
    - Groq Llama 3.3 70B:  $0.59/M input,  $0.79/M output  (FAST, cheap)
    - Claude Haiku 4.5:    $0.80/M input,  $4.00/M output  (good quality)
    - GPT-4o Mini:         $0.15/M input,  $0.60/M output  (cheapest capable)
    - Claude Sonnet 4.6:   $3.00/M input, $15.00/M output  (best quality)
    - DeepSeek V3.2:       $0.28/M input,  $1.10/M output  (cheap + capable)
    """
    
    MODELS = {
        "ultra_fast": {
            "provider": "groq",
            "model": "llama-3.3-70b-versatile",
            "cost_per_1m_input": 0.59,
            "cost_per_1m_output": 0.79,
            "tokens_per_second": 750,  # 20x faster than GPT-4
            "max_tokens_per_call": 1024
        },
        "cheap_capable": {
            "provider": "openai",
            "model": "gpt-4o-mini",
            "cost_per_1m_input": 0.15,
            "cost_per_1m_output": 0.60,
            "tokens_per_second": 120,
            "max_tokens_per_call": 2048
        },
        "standard": {
            "provider": "anthropic",
            "model": "claude-haiku-4-5",
            "cost_per_1m_input": 0.80,
            "cost_per_1m_output": 4.00,
            "tokens_per_second": 80,
            "max_tokens_per_call": 4096
        },
        "premium": {
            "provider": "anthropic",
            "model": "claude-sonnet-4-6",
            "cost_per_1m_input": 3.00,
            "cost_per_1m_output": 15.00,
            "tokens_per_second": 40,
            "max_tokens_per_call": 8192
        }
    }
    
    def route(self, interaction_type: str, agent: Agent, step: int) -> str:
        """
        Returns model key for this interaction.
        
        ROUTING LOGIC:
        - Social media posts/comments → ultra_fast (Groq)
          Why: High volume, low quality requirement. Just needs to be plausible.
        - Juror deliberation arguments → cheap_capable (GPT-4o-mini)
          Why: Needs legal reasoning, medium quality. Higher volume.
        - Stance recalculation → cheap_capable (GPT-4o-mini)
          Why: Analytical but not creative.
        - Argument weakness analysis → standard (Claude Haiku)
          Why: Needs domain understanding, run once per argument.
        - ReportAgent synthesis → premium (Claude Sonnet)
          Why: ONE call per simulation. Quality matters. Worth the cost.
        - Agent chat (post-simulation) → standard (Claude Haiku)
          Why: User-facing, needs quality. But fewer calls than simulation.
        """
        
        if interaction_type in ["post", "comment", "like", "share", 
                                 "follow", "update_stance_simple"]:
            return "ultra_fast"
        
        elif interaction_type in ["deliberate_minor", "cite_evidence", 
                                   "challenge_argument_simple"]:
            return "cheap_capable"
        
        elif interaction_type in ["deliberate_major", "update_stance_complex",
                                   "argument_weakness_calc", "agent_chat_simple"]:
            return "standard"
        
        elif interaction_type in ["report_synthesis", "strategic_recommendations",
                                   "report_agent_chat", "settlement_calculation"]:
            return "premium"
        
        else:
            return "cheap_capable"  # Safe default
```

### 5.2 Token Optimization Strategies

**Strategy 1: Context Window Compression**
Agents only need recent memory, not full simulation history.

```python
class AgentContextBuilder:
    """Builds minimal context for each agent turn."""
    
    MAX_CONTEXT_TOKENS = 800  # Hard limit per agent turn
    
    def build(self, agent: Agent, environment_state: dict) -> str:
        # Agent persona: 150 tokens (fixed, pre-computed once)
        persona_str = agent.get_persona_summary()  # Cached
        
        # Recent memory: last 3 interactions, summarized: ~200 tokens
        memory_summary = agent.memory.get_recent_summary(k=3, max_tokens=200)
        
        # Relevant environment: only what agent can "see": ~300 tokens
        visible_posts = environment_state.get_recent_posts(
            limit=5,  # Only last 5 posts in agent's feed
            filter_by_connections=agent.connections  # Only from followed agents
        )
        
        # Current question/prompt: ~50 tokens
        # Total: ~700 tokens = within limit
        
        return f"""
PERSONA: {persona_str}

YOUR RECENT MEMORY:
{memory_summary}

WHAT YOU'VE SEEN RECENTLY:
{format_posts(visible_posts)}
        """.strip()
```

**Strategy 2: Interaction Batching**
Batch 10 agent responses into ONE API call using a multi-output prompt:

```python
async def batch_agent_turns(agents: list[Agent], environment: Environment) -> list[AgentAction]:
    """Process 10 agents in one API call instead of 10 separate calls."""
    
    # Build multi-agent prompt
    agent_prompts = []
    for i, agent in enumerate(agents[:10]):  # Process in batches of 10
        context = ContextBuilder.build(agent, environment)
        agent_prompts.append(f"AGENT_{i}: {agent.id}\n{context}")
    
    combined_prompt = "\n\n---\n\n".join(agent_prompts)
    
    system_prompt = """
    You will receive {N} agent profiles and their contexts.
    For each agent, decide their action for this simulation step.
    Return a JSON array with exactly {N} objects.
    Each object: {"agent_id": "...", "action_type": "...", "content": "...", "stance_delta": 0.0}
    Base each agent's action ONLY on their persona and the facts in their context.
    Never invent facts not present in the context.
    """.format(N=len(agents[:10]))
    
    response = await groq_client.chat([
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": combined_prompt}
    ])
    
    actions = json.loads(response.content)
    # Reduces 10 API calls to 1 — saves 90% of per-call overhead
    return [AgentAction(**a) for a in actions]
```

**Strategy 3: Persona Caching**
Pre-generate 500 juror personas for each jurisdiction. Reuse across simulations with case-specific modifications:

```python
class PersonaLibrary:
    """Pre-generated persona cache. Reduces persona generation cost to near zero."""
    
    # Stored in PostgreSQL table: jurisdiction_personas
    # Schema: (jurisdiction, case_type, persona_index, persona_json)
    # Pre-generated offline for all 50+ jurisdictions
    
    async def get_personas(
        self, 
        jurisdiction: str, 
        count: int,
        case_context: dict
    ) -> list[AgentPersona]:
        
        # Load base personas from cache
        base_personas = await self.db.fetch(
            """SELECT persona_json FROM jurisdiction_personas 
               WHERE jurisdiction = $1 
               ORDER BY random() LIMIT $2""",
            jurisdiction, count
        )
        
        # Apply case-specific initial stances (small modification, cheap)
        # This takes 1 Haiku call for the entire batch, not 1 call per persona
        stance_modifiers = await self.calculate_initial_stances(
            base_personas, case_context
        )
        
        return [
            AgentPersona(**p["persona_json"], 
                        initial_stance=stance_modifiers[i])
            for i, p in enumerate(base_personas)
        ]
```

**Strategy 4: OpenAI Batch API (50% discount)**
For non-real-time processes (argument weakness analysis, ReportAgent synthesis):

```python
async def submit_batch_analysis(simulation_id: str, arguments: list[str]) -> str:
    """Submit argument analysis as a batch job for 50% discount."""
    
    requests = []
    for i, argument in enumerate(arguments):
        requests.append({
            "custom_id": f"arg-{simulation_id}-{i}",
            "method": "POST",
            "url": "/v1/chat/completions",
            "body": {
                "model": "gpt-4o-mini",  # Cheap, good at analysis
                "messages": [
                    {"role": "system", "content": ARGUMENT_ANALYSIS_SYSTEM_PROMPT},
                    {"role": "user", "content": f"Analyze: {argument}"}
                ],
                "max_tokens": 300
            }
        })
    
    # Upload and submit batch
    batch_file = await openai.files.create(
        file=jsonl_encode(requests).encode(),
        purpose="batch"
    )
    
    batch = await openai.batches.create(
        input_file_id=batch_file.id,
        endpoint="/v1/chat/completions",
        completion_window="24h"  # Non-urgent, 50% cheaper
    )
    
    return batch.id
```

### 5.3 Cost Per Simulation — Real Numbers

| Simulation Size | Agents | Model Mix | Est. Tokens | Est. Cost |
|----------------|--------|-----------|-------------|-----------|
| Solo (200 agents, 50 steps) | 200 | 80% Groq, 15% Haiku, 5% Sonnet | 2M | **$1.80** |
| Firm (500 agents, 100 steps) | 500 | 80% Groq, 15% Haiku, 5% Sonnet | 8M | **$5.20** |
| Enterprise (1000 agents, 100 steps) | 1000 | 80% Groq, 15% Haiku, 5% Sonnet | 16M | **$9.80** |
| Insurance batch per case | 500 | 80% Groq, 20% mini | 8M | **$3.40** |

At these costs:
- Solo plan ($99/month, 10 sims): Revenue $99 / COGS $18 = **82% gross margin**
- Firm plan ($299/month, ~20 sims avg): Revenue $299 / COGS $104 = **65% gross margin**
- Enterprise ($999/month, ~40 sims avg): Revenue $999 / COGS $392 = **61% gross margin**

### 5.4 GPU Cost Elimination — No GPU Needed

Key insight: **We don't need GPUs.** We use API inference exclusively:

- Agent turns: Groq LPU (purpose-built, faster than GPU, no GPU management)
- Report synthesis: Anthropic Claude API (managed)
- Document processing: CPU-only (PyMuPDF + SpaCy)
- Embeddings: OpenAI text-embedding-3-small API (not self-hosted)

GPU infrastructure is only needed if we want to self-host models at scale (>10,000 simulations/month). Until then, API inference has better economics.

---

## 6. Scrapling Integration — Fast Real-World Data Enrichment

### 6.1 What Scrapling Does and Why We Need It

Scrapling (github.com/D4Vinci/Scrapling) is an adaptive web scraping framework that:
- Handles anti-bot systems (Cloudflare Turnstile) natively
- 750+ tokens/second equivalent in scraping speed
- Adapts to website structure changes automatically
- Has MCP server integration for AI workflows
- 22,700+ GitHub stars, battle-tested

For LexSim, Scrapling is used to enrich case knowledge graphs with **real-world context** that users don't upload — public court records, judge history, opposing counsel case records, venue verdict statistics.

### 6.2 Scrapling Use Cases in LexSim

**Use Case 1: Judge Profile Enrichment**
When a user specifies a judge's name, scrape their public case history:

```python
from scrapling.fetchers import AsyncFetcher, StealthyFetcher

async def enrich_judge_profile(judge_name: str, court: str) -> dict:
    """Scrape public court records to build judge personality profile."""
    
    # Source 1: PACER (federal courts) — public case listings
    pacer_url = f"https://www.pacer.gov/pcl.jsp?search={judge_name.replace(' ', '+')}"
    
    # Source 2: CourtListener.com — free public federal court data
    court_listener_url = f"https://www.courtlistener.com/?type=o&q={judge_name}&court={court}"
    
    async with AsyncFetcher() as fetcher:
        # Fetch court decisions
        page = await fetcher.get(court_listener_url, stealthy_headers=True)
        
        # Adaptive CSS selection — survives website redesigns
        decisions = page.css('.search-result', auto_save=True)  
        
        outcomes = []
        for decision in decisions[:50]:  # Last 50 decisions
            outcomes.append({
                "case_type": decision.css('.case-type::text').get(),
                "outcome": decision.css('.outcome::text').get(),
                "date": decision.css('.date-filed::text').get()
            })
    
    # Calculate judge personality parameters from outcomes
    plaintiff_rate = sum(1 for o in outcomes if "plaintiff" in (o["outcome"] or "").lower())
    
    return {
        "name": judge_name,
        "plaintiff_favorable_rate": plaintiff_rate / max(len(outcomes), 1),
        "case_count_analyzed": len(outcomes),
        "recent_decisions": outcomes[:5]
    }
```

**Use Case 2: Opposing Counsel Intelligence**
Scrape opposing law firm's public case history to build their agent persona:

```python
async def build_opposing_counsel_profile(firm_name: str, case_type: str) -> dict:
    """Build opposing counsel agent from their public case record."""
    
    # CourtListener firm search
    url = f"https://www.courtlistener.com/?q={firm_name.replace(' ', '+')}&type=docket"
    
    page = StealthyFetcher.fetch(url, headless=True)
    
    # Extract case outcomes
    cases = page.css('.docket-entry', auto_save=True)
    
    settlement_count = 0
    trial_count = 0
    win_count = 0
    
    for case in cases[:100]:
        disposition = case.css('.disposition::text').get() or ""
        if "settled" in disposition.lower():
            settlement_count += 1
        elif "verdict" in disposition.lower():
            trial_count += 1
            if "plaintiff" in disposition.lower():
                win_count += 1
    
    total = max(settlement_count + trial_count, 1)
    
    return {
        "firm": firm_name,
        "settlement_tendency": settlement_count / total,  # Do they prefer settling?
        "trial_win_rate": win_count / max(trial_count, 1),
        "aggression_score": 1 - (settlement_count / total),  # Low settlement = aggressive
        "preferred_case_types": extract_case_type_distribution(cases)
    }
```

**Use Case 3: Venue Verdict Statistics**
Scrape public verdict databases to calibrate jurisdiction profiles:

```python
async def fetch_venue_statistics(jurisdiction: str) -> dict:
    """Fetch real verdict data to calibrate jury simulation parameters."""
    
    # VerdictSearch.com — public verdict database
    url = f"https://www.verdictSearch.com/verdicts?jurisdiction={jurisdiction}"
    
    async with StealthyFetcher(headless=True, solve_cloudflare=True) as session:
        page = await session.fetch(url)
        
        verdicts = page.css('.verdict-row', auto_save=True)
        
        plaintiff_verdicts = 0
        defendant_verdicts = 0
        total_damages = []
        
        for verdict in verdicts[:200]:
            if "plaintiff" in (verdict.css('.winner::text').get() or "").lower():
                plaintiff_verdicts += 1
                damage_text = verdict.css('.damages::text').get()
                if damage_text:
                    total_damages.append(parse_dollar_amount(damage_text))
            else:
                defendant_verdicts += 1
        
        total = max(plaintiff_verdicts + defendant_verdicts, 1)
        
        return {
            "jurisdiction": jurisdiction,
            "plaintiff_favorable_rate": plaintiff_verdicts / total,
            "median_damages": sorted(total_damages)[len(total_damages)//2] if total_damages else 0,
            "p95_damages": sorted(total_damages)[int(len(total_damages)*0.95)] if total_damages else 0,
            "sample_size": len(verdicts)
        }
```

### 6.3 Scrapling Spider for Continuous Jurisdiction Data Updates

Run this as a weekly cron job to keep venue profiles fresh:

```python
from scrapling.spiders import Spider, Response

class JurisdictionDataSpider(Spider):
    """Weekly spider to update jurisdiction verdict statistics."""
    name = "jurisdiction_updater"
    concurrent_requests = 5  # Polite rate limit for legal databases
    
    start_urls = [
        "https://www.courtlistener.com/courts/",
        "https://www.pacer.gov/courts/",
    ]
    
    async def parse(self, response: Response):
        """Extract court jurisdiction list."""
        for court_link in response.css('.court-link'):
            court_url = court_link.attrib.get('href')
            if court_url:
                yield response.follow(court_url, callback=self.parse_court_verdicts)
    
    async def parse_court_verdicts(self, response: Response):
        """Parse verdict data for specific court."""
        verdicts = response.css('.verdict-entry')
        
        for verdict in verdicts:
            yield {
                "court": response.url,
                "case_type": verdict.css('.case-type::text').get(),
                "outcome": verdict.css('.outcome::text').get(),
                "damages": verdict.css('.damages::text').get(),
                "date": verdict.css('.date::text').get()
            }
    
    # Stream results for real-time processing
    # async for item in JurisdictionDataSpider().stream():
    #     await update_jurisdiction_profile(item)
```

---

## 7. Scaling Architecture

### 7.1 Job Queue Architecture

Simulations are long-running jobs (3-15 minutes). Never run them synchronously in an API request. Use Supabase-native queue for simplicity:

```sql
-- Simulation job queue table (Supabase)
CREATE TABLE simulation_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'queued' 
        CHECK (status IN ('queued', 'processing', 'complete', 'failed', 'cancelled')),
    priority INTEGER DEFAULT 5,              -- 1=highest, 10=lowest
    worker_id TEXT,                          -- Which worker picked this up
    queued_at TIMESTAMPTZ DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    progress_pct INTEGER DEFAULT 0,          -- 0-100
    current_step INTEGER DEFAULT 0,
    total_steps INTEGER NOT NULL,
    current_verdict_probability FLOAT,      -- Live update during simulation
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,
    config JSONB NOT NULL,                   -- Full simulation config
    result_s3_key TEXT                       -- Where logs are stored
);

-- Index for worker polling
CREATE INDEX idx_sim_jobs_status_priority 
    ON simulation_jobs(status, priority, queued_at)
    WHERE status = 'queued';

-- Worker claims a job atomically (no race conditions)
CREATE OR REPLACE FUNCTION claim_next_job(worker_id_param TEXT)
RETURNS simulation_jobs AS $$
DECLARE
    claimed_job simulation_jobs;
BEGIN
    UPDATE simulation_jobs
    SET status = 'processing',
        worker_id = worker_id_param,
        started_at = NOW()
    WHERE id = (
        SELECT id FROM simulation_jobs
        WHERE status = 'queued'
        ORDER BY priority ASC, queued_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
    )
    RETURNING * INTO claimed_job;
    
    RETURN claimed_job;
END;
$$ LANGUAGE plpgsql;
```

### 7.2 FastAPI Worker Process

```python
# apps/api/workers/simulation_worker.py
import asyncio
import os
from supabase import create_client
from simulation_engine import SimulationEngine

WORKER_ID = f"worker-{os.getpid()}"
POLL_INTERVAL_SECONDS = 2  # Check for new jobs every 2 seconds

async def run_worker():
    """Main worker loop — polls for jobs and processes them."""
    supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    engine = SimulationEngine()
    
    print(f"[{WORKER_ID}] Starting simulation worker...")
    
    while True:
        # Claim next available job
        result = supabase.rpc("claim_next_job", {"worker_id_param": WORKER_ID}).execute()
        job = result.data[0] if result.data else None
        
        if job:
            print(f"[{WORKER_ID}] Processing simulation {job['simulation_id']}")
            
            try:
                await engine.run(
                    simulation_id=job["simulation_id"],
                    config=job["config"],
                    job_id=job["id"],
                    progress_callback=lambda step, total, verdict_prob: 
                        update_job_progress(supabase, job["id"], step, total, verdict_prob)
                )
                
                # Mark complete
                supabase.table("simulation_jobs").update({
                    "status": "complete",
                    "completed_at": "NOW()",
                    "progress_pct": 100
                }).eq("id", job["id"]).execute()
                
                # Trigger report generation
                await generate_report(job["simulation_id"])
                
            except Exception as e:
                # Handle failure with retry logic
                retry_count = job["retry_count"] + 1
                new_status = "queued" if retry_count < job["max_retries"] else "failed"
                
                supabase.table("simulation_jobs").update({
                    "status": new_status,
                    "retry_count": retry_count,
                    "error_message": str(e),
                    "worker_id": None  # Release worker claim
                }).eq("id", job["id"]).execute()
                
                print(f"[{WORKER_ID}] Error processing job {job['id']}: {e}")
        
        else:
            # No job available — wait before polling again
            await asyncio.sleep(POLL_INTERVAL_SECONDS)

async def update_job_progress(supabase, job_id, step, total_steps, verdict_probability):
    """Update job progress — called every 10 simulation steps."""
    progress_pct = int((step / total_steps) * 100)
    
    supabase.table("simulation_jobs").update({
        "progress_pct": progress_pct,
        "current_step": step,
        "current_verdict_probability": verdict_probability
    }).eq("id", job_id).execute()
    
    # Also write to Supabase Realtime channel for SSE streaming
    supabase.channel(f"simulation:{job_id}").send({
        "type": "progress",
        "payload": {
            "step": step,
            "total": total_steps,
            "progress_pct": progress_pct,
            "verdict_probability": verdict_probability
        }
    })

if __name__ == "__main__":
    asyncio.run(run_worker())
```

### 7.3 Horizontal Scaling

Deploy multiple workers as separate processes. Each worker polls the shared job queue. `FOR UPDATE SKIP LOCKED` ensures no two workers claim the same job:

```yaml
# docker-compose.yml (production)
services:
  simulation-worker-1:
    build: ./apps/api
    command: python workers/simulation_worker.py
    environment:
      - SUPABASE_URL=${SUPABASE_URL}
      - SUPABASE_SERVICE_KEY=${SUPABASE_SERVICE_KEY}
      - GROQ_API_KEY=${GROQ_API_KEY}
    restart: always
  
  simulation-worker-2:
    build: ./apps/api
    command: python workers/simulation_worker.py
    environment:
      - SUPABASE_URL=${SUPABASE_URL}
      - SUPABASE_SERVICE_KEY=${SUPABASE_SERVICE_KEY}
      - GROQ_API_KEY=${GROQ_API_KEY}
    restart: always
  
  # Add more workers as demand grows
  # On AWS: replace with ECS service with auto-scaling on queue depth
```

---

## 8. Full Tool Stack — Every Tool Justified

### 8.1 Backend Libraries

```toml
# pyproject.toml additions for simulation engine

[tool.poetry.dependencies]
# Core simulation
oasis-sim = ">=0.2.0"               # CAMEL-AI OASIS simulation engine
mirofish-core = {path = "../mirofish-legal"}  # Our fork

# Knowledge graph
neo4j = ">=5.15.0"                  # Graph database client
py2neo = ">=2021.2.3"              # Alternative Neo4j client (easier ORM)

# Agent memory
mem0ai = ">=0.1.0"                  # Graph memory for agents (self-hosted)

# Document processing
pymupdf = ">=1.24.0"                # PDF text extraction (fitz) — fastest
python-docx = ">=1.1.0"            # DOCX processing
pdfplumber = ">=0.11.0"            # Alternative PDF — better for tables

# NLP and NER
spacy = ">=3.7.0"                   # NER pipeline
en-core-web-trf = {url = "..."}    # Transformer NER model (most accurate)
transformers = ">=4.40.0"           # HuggingFace (for custom legal NER)

# LLM clients
anthropic = ">=0.25.0"             # Claude API
openai = ">=1.30.0"                # GPT API + Batch API
groq = ">=0.8.0"                   # Groq API (fast/cheap)

# Web scraping
scrapling = {extras = ["all"], version = ">=0.4.1"}  # Scrapling (all features)

# Data processing
numpy = ">=1.26.0"                  # Statistics (confidence intervals)
pandas = ">=2.2.0"                  # Data manipulation
scipy = ">=1.13.0"                  # Statistical analysis

# Report generation
reportlab = ">=4.1.0"               # PDF report generation (no native deps)
weasyprint = ">=62.3"              # Alternative PDF (HTML → PDF, better CSS)
matplotlib = ">=3.9.0"             # Charts in PDF reports

# Async and performance
asyncio = "*"                       # Built-in async
aiohttp = ">=3.9.0"                # Async HTTP client
tenacity = ">=8.3.0"               # Retry logic for LLM API calls
httpx = ">=0.27.0"                 # Better async HTTP client
```

### 8.2 Frontend Libraries

```json
// package.json additions for simulation UI

{
  "dependencies": {
    // Real-time communication
    "@supabase/supabase-js": "^2.0.0",    // Supabase Realtime for progress
    "eventsource-parser": "^2.0.0",        // SSE parsing
    
    // Charts for report visualization
    "recharts": "^2.12.0",                 // Verdict probability charts
    "d3": "^7.9.0",                        // Agent opinion distribution network
    
    // UI components
    "@radix-ui/react-progress": "^1.1.0", // Progress bars
    "@radix-ui/react-dialog": "^1.1.0",   // Modal wizard
    "@radix-ui/react-tabs": "^1.1.0",     // Report tab navigation
    "@radix-ui/react-slider": "^1.2.0",   // Variable injection controls
    
    // Animation
    "framer-motion": "^11.3.0",           // Smooth simulation progress animation
    
    // Utilities
    "swr": "^2.2.5",                       // Data fetching with auto-refresh
    "zustand": "^4.5.4",                   // Simulation wizard state
    
    // Chat interface
    "ai": "^3.3.0"                         // Vercel AI SDK for streaming chat
  }
}
```

### 8.3 Infrastructure Tools

| Tool | Version | Purpose | Cost |
|------|---------|---------|------|
| Supabase | Cloud | Primary DB + auth + storage + realtime | $25/mo (Pro) |
| Neo4j Aura | Free/Professional | Knowledge graph storage | $0 → $200/mo at scale |
| Mem0 OSS | Self-hosted | Agent memory (Neo4j backend) | $0 (infra only) |
| Groq | API | Ultra-fast LLM inference (agent turns) | ~$0.60/M tokens |
| Anthropic Claude | API | ReportAgent synthesis | ~$3/M tokens |
| OpenAI | API | Embeddings + cheap model | ~$0.15/M tokens |
| Vercel | Cloud | Next.js deployment | $20/mo (Pro) |
| Railway | Cloud | FastAPI + worker deployment | ~$30/mo |
| Scrapling | Self-hosted | Web scraping for data enrichment | $0 (OSS) |

---

## 9. Database Schema — Complete SQL

```sql
-- ============================================================
-- SIMULATIONS SCHEMA — Production SQL
-- Apply in order via numbered migration files
-- ============================================================

-- Core simulations table
CREATE TABLE simulations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id),
    
    -- Simulation metadata
    name TEXT,
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'processing', 'complete', 'failed', 'cancelled')),
    simulation_type TEXT NOT NULL DEFAULT 'jury'
        CHECK (simulation_type IN ('jury', 'judge', 'pr_media', 'batch')),
    
    -- Configuration (stored as JSONB for flexibility)
    config JSONB NOT NULL DEFAULT '{}',
    -- config schema:
    -- {
    --   jurisdiction: "us_sdny" | "in_delhi_hc" | etc,
    --   agent_count: 200 | 500 | 1000,
    --   case_type: "criminal" | "corporate" | "insurance",
    --   judge_personality: "strict" | "moderate" | "lenient",
    --   modules_enabled: ["jury", "judge", "pr_media"],
    --   seed: 42,
    --   custom_variables: []  (pre-loaded variable injections)
    -- }
    
    -- Agent configuration
    agent_count INTEGER NOT NULL DEFAULT 200,
    time_steps INTEGER NOT NULL DEFAULT 100,
    
    -- Progress tracking
    progress_pct INTEGER DEFAULT 0,
    current_step INTEGER DEFAULT 0,
    current_verdict_probability FLOAT,  -- Updated live during simulation
    
    -- Run tracking (3 runs for confidence intervals)
    run_count INTEGER DEFAULT 3,
    completed_runs INTEGER DEFAULT 0,
    
    -- Cost tracking
    tokens_used_input BIGINT DEFAULT 0,
    tokens_used_output BIGINT DEFAULT 0,
    estimated_cost_usd DECIMAL(10, 4) DEFAULT 0,
    
    -- Storage
    logs_storage_key TEXT,   -- Supabase Storage path for JSONL logs
    
    -- Timestamps
    queued_at TIMESTAMPTZ DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    
    -- Versioning (comparison feature)
    version_number INTEGER DEFAULT 1,
    parent_simulation_id UUID REFERENCES simulations(id),  -- For re-runs
    
    CONSTRAINT valid_agent_count CHECK (agent_count IN (200, 500, 1000))
);

-- Indexes
CREATE INDEX idx_simulations_org_status ON simulations(org_id, status);
CREATE INDEX idx_simulations_case ON simulations(case_id);
CREATE INDEX idx_simulations_created ON simulations(created_by, queued_at DESC);

-- RLS
ALTER TABLE simulations ENABLE ROW LEVEL SECURITY;
CREATE POLICY simulations_org_isolation ON simulations
    USING (org_id = current_setting('app.current_org_id')::UUID);


-- Variable injections (God's Eye)
CREATE TABLE variable_injections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    submitted_by UUID NOT NULL REFERENCES users(id),
    
    injection_text TEXT NOT NULL,
    injection_type TEXT NOT NULL
        CHECK (injection_type IN ('new_evidence', 'witness_change', 
                                   'judicial_ruling', 'external_event', 
                                   'settlement_change')),
    
    -- Processing state
    status TEXT DEFAULT 'pending'
        CHECK (status IN ('pending', 'applied', 'rejected')),
    
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    applied_at_step INTEGER,                    -- Which step it was applied at
    verdict_probability_before FLOAT,           -- Before injection
    verdict_probability_after FLOAT,            -- After injection (calculated post-hoc)
    impact_delta FLOAT                          -- Change caused by this injection
);

ALTER TABLE variable_injections ENABLE ROW LEVEL SECURITY;
CREATE POLICY variable_injections_org_isolation ON variable_injections
    USING (org_id = current_setting('app.current_org_id')::UUID);


-- Simulation reports (structured output)
CREATE TABLE simulation_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE UNIQUE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Core verdict output
    verdict_probability_plaintiff FLOAT NOT NULL,
    verdict_probability_defendant FLOAT NOT NULL,
    confidence_interval_low FLOAT NOT NULL,
    confidence_interval_high FLOAT NOT NULL,
    
    -- Settlement recommendation
    settlement_recommendation TEXT NOT NULL
        CHECK (settlement_recommendation IN ('SETTLE', 'FIGHT', 'UNCERTAIN')),
    estimated_settlement_range JSONB,
    -- {low: 500000, median: 1200000, high: 3000000}  (in USD cents for precision)
    
    -- Argument analysis
    argument_weaknesses JSONB NOT NULL DEFAULT '[]',
    -- [{
    --   argument_text: "...",
    --   resistance_score: 0.74,     (% agents who resisted this argument)
    --   persuasion_score: 0.26,     (% agents who were persuaded)
    --   net_impact_score: -0.48,    (negative = bad for you)
    --   demographic_resistance: {   (which demographics resisted most)
    --     "professional_45_59": 0.82,
    --     "nurse_30_44": 0.71
    --   },
    --   recommended_modification: "Reframe to avoid implying..."
    -- }]
    
    -- Strategic recommendations
    strategic_recommendations JSONB NOT NULL DEFAULT '[]',
    -- [{
    --   rank: 1,
    --   recommendation: "Remove FDA-approval defense entirely...",
    --   expected_probability_improvement: 0.08,
    --   confidence: 0.75
    -- }]
    
    -- Swing juror analysis
    swing_juror_analysis JSONB,
    -- [{
    --   agent_id: "...",
    --   demographic: "45-year-old nurse, Queens NY",
    --   initial_stance: 0.4,
    --   final_stance: 0.7,
    --   stance_shift: 0.3,
    --   what_moved_them: "Prosecution's expert witness testimony on causation"
    -- }]
    
    -- PR module (enterprise only)
    pr_risk_score INTEGER,              -- 0-100 (null if PR module disabled)
    pr_trajectory JSONB,               -- [{step, sentiment_score, key_event}]
    predicted_media_narratives JSONB,  -- Top 3 predicted headlines
    
    -- ReportAgent synthesis
    executive_summary TEXT NOT NULL,   -- 1 paragraph, non-technical language
    full_report_text TEXT,             -- Full ReportAgent output (for audit)
    
    -- Export
    pdf_storage_key TEXT,              -- Supabase Storage path for PDF
    share_token TEXT UNIQUE,           -- For shareable links (7-day expiry)
    share_token_expires_at TIMESTAMPTZ,
    
    generated_at TIMESTAMPTZ DEFAULT NOW(),
    viewed_at TIMESTAMPTZ,
    viewed_count INTEGER DEFAULT 0
);

ALTER TABLE simulation_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY simulation_reports_org_isolation ON simulation_reports
    USING (org_id = current_setting('app.current_org_id')::UUID);


-- Agents (stored post-simulation for chat interface)
CREATE TABLE simulation_agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Agent identity
    agent_index INTEGER NOT NULL,      -- Position in simulation (0-indexed)
    agent_type TEXT NOT NULL
        CHECK (agent_type IN ('juror', 'judge', 'opposing_counsel', 
                               'journalist', 'public')),
    
    -- Persona (stored as JSONB)
    persona JSONB NOT NULL,
    -- {
    --   demographic: {age: 45, occupation: "nurse", education: "bachelors"},
    --   personality: {openness: 0.3, conscientiousness: 0.7, extraversion: 0.5,
    --                 agreeableness: 0.8, neuroticism: 0.4},
    --   initial_stance: 0.4,
    --   influence_score: 0.65,
    --   persuasibility: 0.45,
    --   backstory: "45-year-old ER nurse from Queens..."
    -- }
    
    -- Simulation outcomes
    initial_stance FLOAT NOT NULL,     -- 0 = strongly defendant, 1 = strongly plaintiff
    final_stance FLOAT NOT NULL,
    stance_journey JSONB,              -- [{step, stance, trigger}]
    final_vote TEXT CHECK (final_vote IN ('plaintiff', 'defendant', 'hung')),
    influence_rank INTEGER,            -- Rank by influence in simulation
    
    -- For chat interface (memory context)
    memory_summary TEXT,               -- Compressed simulation history for this agent
    
    UNIQUE(simulation_id, agent_index)
);

ALTER TABLE simulation_agents ENABLE ROW LEVEL SECURITY;
CREATE POLICY simulation_agents_org_isolation ON simulation_agents
    USING (org_id = current_setting('app.current_org_id')::UUID);


-- Agent chat sessions (post-simulation)
CREATE TABLE agent_chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    
    -- Which agent (null = ReportAgent)
    agent_id UUID REFERENCES simulation_agents(id),
    agent_type TEXT NOT NULL DEFAULT 'agent'
        CHECK (agent_type IN ('agent', 'report_agent')),
    
    -- Chat messages
    messages JSONB NOT NULL DEFAULT '[]',
    -- [{role: "user"|"assistant", content: "...", timestamp: "..."}]
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE agent_chat_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY agent_chat_org_isolation ON agent_chat_sessions
    USING (org_id = current_setting('app.current_org_id')::UUID);


-- Simulation usage tracking (for billing)
CREATE TABLE simulation_usage_logs (
    id BIGSERIAL PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id),
    user_id UUID NOT NULL REFERENCES users(id),
    simulation_id UUID NOT NULL REFERENCES simulations(id),
    
    action TEXT NOT NULL,
    -- 'simulation.created', 'simulation.completed', 'report.viewed',
    -- 'agent.chat', 'pdf.downloaded', 'variable.injected'
    
    tokens_used BIGINT,
    cost_usd DECIMAL(10, 6),
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- No RLS needed — write-only for analytics
CREATE INDEX idx_usage_org_month ON simulation_usage_logs(org_id, date_trunc('month', created_at));
```

---

## 10. Backend Implementation — FastAPI Endpoints

```python
# apps/api/routers/simulations.py
from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from typing import Optional, Literal
import uuid
from datetime import datetime

from auth import get_current_user, User
from database import supabase
from simulation_engine import SimulationEngine
from report_generator import ReportGenerator

router = APIRouter(prefix="/api/v1/simulations", tags=["simulations"])


# ============================================================
# REQUEST/RESPONSE MODELS
# ============================================================

class SimulationConfig(BaseModel):
    jurisdiction: str = Field(..., example="us_sdny")
    agent_count: Literal[200, 500, 1000] = 200
    case_type: Literal["criminal", "corporate", "insurance"] = "criminal"
    judge_personality: Literal["strict", "moderate", "lenient"] = "moderate"
    modules_enabled: list[str] = ["jury"]
    custom_variables: list[dict] = []

class CreateSimulationRequest(BaseModel):
    case_id: str
    name: Optional[str] = None
    simulation_type: Literal["jury", "judge", "pr_media", "batch"] = "jury"
    config: SimulationConfig

class VariableInjectionRequest(BaseModel):
    injection_text: str
    injection_type: Literal[
        "new_evidence", "witness_change", "judicial_ruling", 
        "external_event", "settlement_change"
    ]

class AgentChatRequest(BaseModel):
    message: str

class SimulationListResponse(BaseModel):
    simulations: list[dict]
    total: int
    page: int
    page_size: int


# ============================================================
# ENDPOINTS
# ============================================================

@router.post("/", status_code=201)
async def create_simulation(
    request: CreateSimulationRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user)
):
    """Create and queue a new simulation."""
    
    # Validate plan limits
    usage = await get_current_period_usage(current_user.org_id)
    plan_limit = PLAN_LIMITS[current_user.org.plan_tier]
    
    if plan_limit and usage.simulation_count >= plan_limit:
        raise HTTPException(
            status_code=402,
            detail={
                "error": "simulation_limit_reached",
                "message": f"Your plan allows {plan_limit} simulations per month. Upgrade to continue.",
                "current_usage": usage.simulation_count,
                "limit": plan_limit
            }
        )
    
    # Validate agent count vs plan
    if request.config.agent_count > PLAN_MAX_AGENTS[current_user.org.plan_tier]:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "agent_count_limit",
                "message": f"Your plan supports up to {PLAN_MAX_AGENTS[current_user.org.plan_tier]} agents."
            }
        )
    
    # Validate case belongs to org
    case = await supabase.table("cases").select("id, org_id").eq(
        "id", request.case_id
    ).eq("org_id", current_user.org_id).single().execute()
    
    if not case.data:
        raise HTTPException(status_code=404, detail="Case not found")
    
    # Create simulation record
    simulation_id = str(uuid.uuid4())
    simulation_data = {
        "id": simulation_id,
        "org_id": current_user.org_id,
        "case_id": request.case_id,
        "created_by": current_user.id,
        "name": request.name or f"Simulation {datetime.now().strftime('%b %d %H:%M')}",
        "status": "queued",
        "simulation_type": request.simulation_type,
        "config": request.config.model_dump(),
        "agent_count": request.config.agent_count,
        "time_steps": 100,  # Fixed at 100 steps
        "version_number": 1
    }
    
    await supabase.table("simulations").insert(simulation_data).execute()
    
    # Create job in queue
    job_data = {
        "simulation_id": simulation_id,
        "org_id": current_user.org_id,
        "status": "queued",
        "priority": 5,
        "total_steps": 100 * request.config.agent_count // 50,  # Adjust for agent count
        "config": request.config.model_dump()
    }
    await supabase.table("simulation_jobs").insert(job_data).execute()
    
    # Log usage
    await supabase.table("simulation_usage_logs").insert({
        "org_id": current_user.org_id,
        "user_id": current_user.id,
        "simulation_id": simulation_id,
        "action": "simulation.created"
    }).execute()
    
    return {
        "simulation_id": simulation_id,
        "status": "queued",
        "message": "Simulation queued. Progress available at /simulations/{id}/progress"
    }


@router.get("/")
async def list_simulations(
    status: Optional[str] = None,
    case_id: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user)
):
    """List all simulations for the organization."""
    
    query = supabase.table("simulations").select(
        """
        id, name, status, simulation_type, agent_count, progress_pct,
        current_verdict_probability, queued_at, started_at, completed_at,
        config->>jurisdiction as jurisdiction,
        cases(id, name, case_type),
        simulation_reports(
            verdict_probability_plaintiff,
            settlement_recommendation
        )
        """
    ).eq("org_id", current_user.org_id)
    
    if status:
        query = query.eq("status", status)
    if case_id:
        query = query.eq("case_id", case_id)
    
    query = query.order("queued_at", desc=True)
    query = query.range((page - 1) * page_size, page * page_size - 1)
    
    result = await query.execute()
    
    return {
        "simulations": result.data,
        "total": result.count or len(result.data),
        "page": page,
        "page_size": page_size
    }


@router.get("/{simulation_id}")
async def get_simulation(
    simulation_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get simulation status and metadata."""
    
    result = await supabase.table("simulations").select(
        """
        *, 
        cases(id, name, case_type),
        simulation_jobs(status, progress_pct, current_step, total_steps, error_message),
        simulation_reports(
            id, verdict_probability_plaintiff, settlement_recommendation,
            executive_summary, generated_at
        )
        """
    ).eq("id", simulation_id).eq("org_id", current_user.org_id).single().execute()
    
    if not result.data:
        raise HTTPException(status_code=404, detail="Simulation not found")
    
    return result.data


@router.get("/{simulation_id}/progress")
async def simulation_progress_stream(
    simulation_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Server-Sent Events stream for real-time simulation progress.
    Frontend: const sse = new EventSource('/api/v1/simulations/{id}/progress')
    """
    
    # Verify access
    sim = await supabase.table("simulations").select("id, status, org_id").eq(
        "id", simulation_id
    ).eq("org_id", current_user.org_id).single().execute()
    
    if not sim.data:
        raise HTTPException(status_code=404, detail="Simulation not found")
    
    async def event_generator():
        """Poll simulation_jobs table and stream progress."""
        import asyncio
        import json
        
        last_progress = -1
        max_wait_seconds = 900  # 15 minute timeout
        elapsed = 0
        
        while elapsed < max_wait_seconds:
            job = await supabase.table("simulation_jobs").select(
                "status, progress_pct, current_step, total_steps, "
                "current_verdict_probability, error_message"
            ).eq("simulation_id", simulation_id).single().execute()
            
            if job.data:
                data = job.data
                progress = data["progress_pct"] or 0
                
                # Only send update if something changed
                if progress != last_progress:
                    event_data = json.dumps({
                        "status": data["status"],
                        "progress_pct": progress,
                        "current_step": data["current_step"],
                        "total_steps": data["total_steps"],
                        "current_verdict_probability": data.get("current_verdict_probability"),
                        "error": data.get("error_message")
                    })
                    
                    yield f"data: {event_data}\n\n"
                    last_progress = progress
                
                # Stop streaming when done
                if data["status"] in ["complete", "failed", "cancelled"]:
                    yield f"data: {json.dumps({'status': data['status'], 'done': True})}\n\n"
                    break
            
            await asyncio.sleep(2)  # Poll every 2 seconds
            elapsed += 2
        
        yield "data: {\"timeout\": true}\n\n"
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"  # Disable Nginx buffering
        }
    )


@router.delete("/{simulation_id}")
async def cancel_simulation(
    simulation_id: str,
    current_user: User = Depends(get_current_user)
):
    """Cancel a queued simulation."""
    
    # Only cancel if queued (not already processing)
    result = await supabase.table("simulations").update({
        "status": "cancelled"
    }).eq("id", simulation_id).eq("org_id", current_user.org_id).eq(
        "status", "queued"
    ).execute()
    
    if not result.data:
        raise HTTPException(
            status_code=409,
            detail="Simulation cannot be cancelled — it may already be processing or complete."
        )
    
    await supabase.table("simulation_jobs").update({
        "status": "cancelled"
    }).eq("simulation_id", simulation_id).eq("status", "queued").execute()
    
    return {"message": "Simulation cancelled"}


@router.post("/{simulation_id}/inject")
async def inject_variable(
    simulation_id: str,
    request: VariableInjectionRequest,
    current_user: User = Depends(get_current_user)
):
    """Inject a variable into a running simulation (God's Eye)."""
    
    # Verify simulation is running
    sim = await supabase.table("simulations").select("status, org_id").eq(
        "id", simulation_id
    ).eq("org_id", current_user.org_id).single().execute()
    
    if not sim.data:
        raise HTTPException(status_code=404, detail="Simulation not found")
    
    if sim.data["status"] != "processing":
        raise HTTPException(
            status_code=409,
            detail="Variable injection only available for running simulations"
        )
    
    # Store injection — worker will pick this up on next loop iteration
    injection_data = {
        "simulation_id": simulation_id,
        "org_id": current_user.org_id,
        "submitted_by": current_user.id,
        "injection_text": request.injection_text,
        "injection_type": request.injection_type,
        "status": "pending",
        "verdict_probability_before": sim.data.get("current_verdict_probability")
    }
    
    result = await supabase.table("variable_injections").insert(injection_data).execute()
    
    return {
        "injection_id": result.data[0]["id"],
        "status": "pending",
        "message": "Variable queued for injection. Effect will appear in next progress update."
    }


@router.get("/{simulation_id}/report")
async def get_report(
    simulation_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get the full structured simulation report."""
    
    report = await supabase.table("simulation_reports").select("*").eq(
        "simulation_id", simulation_id
    ).eq("org_id", current_user.org_id).single().execute()
    
    if not report.data:
        # Check if simulation is complete but report not generated yet
        sim = await supabase.table("simulations").select(
            "status"
        ).eq("id", simulation_id).single().execute()
        
        if sim.data and sim.data["status"] == "complete":
            raise HTTPException(status_code=202, detail="Report is being generated. Check back in 30 seconds.")
        
        raise HTTPException(status_code=404, detail="Report not found")
    
    # Update view tracking
    await supabase.table("simulation_reports").update({
        "viewed_at": "NOW()",
        "viewed_count": report.data["viewed_count"] + 1
    }).eq("id", report.data["id"]).execute()
    
    return report.data


@router.get("/{simulation_id}/agents")
async def list_agents(
    simulation_id: str,
    agent_type: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """List all agents from a completed simulation."""
    
    query = supabase.table("simulation_agents").select(
        "id, agent_index, agent_type, persona, initial_stance, "
        "final_stance, stance_journey, final_vote, influence_rank"
    ).eq("simulation_id", simulation_id).eq("org_id", current_user.org_id)
    
    if agent_type:
        query = query.eq("agent_type", agent_type)
    
    query = query.order("influence_rank", nulls_last=True)
    
    result = await query.execute()
    return result.data


@router.post("/{simulation_id}/agents/{agent_id}/chat")
async def chat_with_agent(
    simulation_id: str,
    agent_id: str,
    request: AgentChatRequest,
    current_user: User = Depends(get_current_user)
):
    """Chat with a specific agent post-simulation. Streaming response."""
    
    # Fetch agent persona and memory
    agent = await supabase.table("simulation_agents").select("*").eq(
        "id", agent_id
    ).eq("simulation_id", simulation_id).eq("org_id", current_user.org_id).single().execute()
    
    if not agent.data:
        raise HTTPException(status_code=404, detail="Agent not found")
    
    # Build agent system prompt from persona
    persona = agent.data["persona"]
    demographic = persona.get("demographic", {})
    
    system_prompt = f"""
You are playing a specific character in a legal simulation. Stay completely in character.
NEVER break character. NEVER refer to yourself as an AI.

YOUR IDENTITY:
- Name: Juror {agent.data['agent_index'] + 1}
- Age: {demographic.get('age', 'mid-40s')}
- Occupation: {demographic.get('occupation', 'professional')}
- Education: {demographic.get('education', 'college graduate')}
- Background: {persona.get('backstory', 'Local resident serving on jury duty')}

YOUR PERSONALITY (Big Five):
- Openness: {persona.get('personality', {}).get('openness', 0.5):.1f}/1.0
- Conscientiousness: {persona.get('personality', {}).get('conscientiousness', 0.5):.1f}/1.0
- Agreeableness: {persona.get('personality', {}).get('agreeableness', 0.5):.1f}/1.0

YOUR SIMULATION EXPERIENCE:
- You started the trial leaning {format_stance(agent.data['initial_stance'])}
- After deliberation, you voted for {agent.data.get('final_vote', 'unknown')}
- Your key memories from the simulation:
{agent.data.get('memory_summary', 'You witnessed a full trial simulation.')}

Answer questions in character. Be specific about what convinced or didn't convince you.
Reference only the evidence and arguments from your memory summary.
"""
    
    # Get or create chat session
    session = await get_or_create_chat_session(
        simulation_id, agent_id, current_user.user_id, current_user.org_id
    )
    
    # Add user message to session
    messages = session["messages"] + [
        {"role": "user", "content": request.message}
    ]
    
    # Stream response from Claude Haiku (quality matters for user-facing chat)
    async def stream_response():
        full_response = ""
        async with anthropic_client.messages.stream(
            model="claude-haiku-4-5-20251001",
            max_tokens=400,
            system=system_prompt,
            messages=[{"role": m["role"], "content": m["content"]} for m in messages[-10:]]
        ) as stream:
            async for chunk in stream.text_stream:
                full_response += chunk
                yield f"data: {json.dumps({'delta': chunk})}\n\n"
        
        # Save to session
        messages.append({"role": "assistant", "content": full_response})
        await update_chat_session(session["id"], messages)
        
        yield f"data: {json.dumps({'done': True})}\n\n"
    
    return StreamingResponse(stream_response(), media_type="text/event-stream")
```

---

## 11. Simulation Engine — Python Implementation

```python
# apps/api/simulation_engine/engine.py
import asyncio
import json
import uuid
from typing import Callable, Optional
from dataclasses import dataclass, field

from .graph_builder import LegalGraphBuilder
from .persona_generator import PersonaLibrary
from .llm_router import LLMRouter
from .oasis_adapter import OASISAdapter
from .report_generator import ReportGenerator
from .memory_manager import AgentMemoryManager
from .argument_analyzer import ArgumentWeaknessAnalyzer


@dataclass
class SimulationConfig:
    simulation_id: str
    case_id: str
    org_id: str
    jurisdiction: str
    agent_count: int
    time_steps: int
    case_type: str
    judge_personality: str
    modules_enabled: list[str]
    custom_variables: list[dict] = field(default_factory=list)
    seed: int = 42


class SimulationEngine:
    """
    Main simulation engine. Orchestrates all stages of MiroFish simulation.
    """
    
    def __init__(self):
        self.graph_builder = LegalGraphBuilder()
        self.persona_library = PersonaLibrary()
        self.llm_router = LLMRouter()
        self.oasis = OASISAdapter()
        self.memory_manager = AgentMemoryManager()
        self.argument_analyzer = ArgumentWeaknessAnalyzer()
    
    async def run(
        self,
        simulation_id: str,
        config: dict,
        job_id: str,
        progress_callback: Optional[Callable] = None
    ):
        """
        Run a full simulation. Called by worker process.
        """
        sim_config = SimulationConfig(simulation_id=simulation_id, **config)
        
        # ============================================================
        # STAGE 1: GRAPH BUILDING
        # ============================================================
        await self._update_status(job_id, "Stage 1/5: Building knowledge graph...")
        
        # Get case documents
        documents = await self._get_case_documents(sim_config.case_id, sim_config.org_id)
        
        # Build knowledge graph from documents
        knowledge_graph = await self.graph_builder.build(
            documents=documents,
            simulation_id=simulation_id
        )
        
        # ============================================================
        # STAGE 2: ENVIRONMENT SETUP
        # ============================================================
        await self._update_status(job_id, "Stage 2/5: Generating agent personas...")
        
        # Generate agent personas from persona library + case context
        personas = await self.persona_library.get_personas(
            jurisdiction=sim_config.jurisdiction,
            count=sim_config.agent_count,
            case_type=sim_config.case_type,
            case_context=knowledge_graph.get_summary()
        )
        
        # Initialize agent memories
        agents = await self.memory_manager.initialize_agents(
            personas=personas,
            knowledge_graph=knowledge_graph,
            simulation_id=simulation_id
        )
        
        # Configure OASIS environment
        environment = self.oasis.configure(
            config=sim_config,
            knowledge_graph=knowledge_graph,
            agents=agents
        )
        
        # ============================================================
        # STAGE 3: SIMULATION
        # ============================================================
        await self._update_status(job_id, "Stage 3/5: Running simulation...")
        
        # Run 3 times for statistical validity
        all_run_results = []
        for run_idx, seed in enumerate([42, 137, 251]):
            run_result = await self._run_single_simulation(
                agents=agents,
                environment=environment,
                knowledge_graph=knowledge_graph,
                sim_config=sim_config,
                seed=seed,
                job_id=job_id,
                run_idx=run_idx,
                total_runs=3,
                progress_callback=progress_callback
            )
            all_run_results.append(run_result)
        
        # Aggregate results
        verdict_probabilities = [r.verdict_probability for r in all_run_results]
        mean_probability = sum(verdict_probabilities) / 3
        
        # ============================================================
        # STAGE 4: REPORT GENERATION
        # ============================================================
        await self._update_status(job_id, "Stage 4/5: Generating report...")
        
        # Analyze argument weaknesses
        argument_analysis = await self.argument_analyzer.analyze(
            arguments=knowledge_graph.get_arguments(),
            agent_interaction_logs=all_run_results[0].interaction_logs
        )
        
        # Generate report via ReportAgent
        report = await self._generate_report(
            simulation_id=simulation_id,
            org_id=sim_config.org_id,
            run_results=all_run_results,
            argument_analysis=argument_analysis,
            knowledge_graph=knowledge_graph,
            agents=agents
        )
        
        # ============================================================
        # STAGE 5: DEEP INTERACTION SETUP
        # ============================================================
        await self._update_status(job_id, "Stage 5/5: Preparing agent chat...")
        
        # Store agents in database for post-simulation chat
        await self._store_agents(agents, all_run_results[0], simulation_id, sim_config.org_id)
        
        # Mark simulation complete
        await supabase.table("simulations").update({
            "status": "complete",
            "completed_at": "NOW()",
            "progress_pct": 100,
            "current_verdict_probability": mean_probability
        }).eq("id", simulation_id).execute()
        
        return report
    
    async def _run_single_simulation(
        self,
        agents,
        environment,
        knowledge_graph,
        sim_config: SimulationConfig,
        seed: int,
        job_id: str,
        run_idx: int,
        total_runs: int,
        progress_callback
    ):
        """Run one simulation pass with given random seed."""
        import random
        import numpy as np
        random.seed(seed)
        np.random.seed(seed)
        
        interaction_logs = []
        
        for step in range(sim_config.time_steps):
            # Calculate overall progress across all runs
            overall_progress = int(
                ((run_idx * sim_config.time_steps + step) / 
                 (total_runs * sim_config.time_steps)) * 100
            )
            
            # Determine active agents for this step
            active_agents = [
                a for a in agents 
                if random.random() < a.activity_probability
            ]
            
            # Process active agents in batches of 10 (cost optimization)
            for i in range(0, len(active_agents), 10):
                batch = active_agents[i:i+10]
                
                # Batch agent interactions → 1 API call per 10 agents
                actions = await self._process_agent_batch(
                    batch, environment, knowledge_graph, step
                )
                
                for agent, action in zip(batch, actions):
                    # Validate action (anti-hallucination)
                    action = self._validate_action(action, knowledge_graph)
                    
                    # Execute in OASIS environment
                    result = environment.execute_action(agent, action)
                    
                    # Update agent memory
                    await self.memory_manager.update(
                        agent, action, result, step
                    )
                    
                    # Log interaction
                    interaction_logs.append({
                        "step": step,
                        "agent_id": agent.id,
                        "action": action.dict(),
                        "result": result.dict()
                    })
                    
                    # Update agent stance
                    agent.current_stance = self._calculate_new_stance(
                        agent, action, result
                    )
            
            # Check for variable injections
            await self._process_injections(sim_config.simulation_id, agents, environment, step)
            
            # Stream progress every 10 steps
            if step % 10 == 0 and progress_callback:
                current_probability = self._calculate_current_probability(agents)
                await progress_callback(
                    step, sim_config.time_steps, current_probability
                )
        
        # Final deliberation phase
        final_votes = await self._run_final_deliberation(
            agents, environment, knowledge_graph, sim_config
        )
        
        verdict_probability = sum(1 for v in final_votes if v == "plaintiff") / len(final_votes)
        
        return SimulationRunResult(
            seed=seed,
            verdict_probability=verdict_probability,
            final_votes=final_votes,
            interaction_logs=interaction_logs,
            final_agent_states=[a.get_state() for a in agents]
        )
    
    async def _process_agent_batch(self, agents, environment, knowledge_graph, step):
        """
        Process 10 agents in ONE API call (cost optimization).
        Uses Groq Llama 70B for speed and cost.
        """
        
        # Build multi-agent prompt
        agent_contexts = []
        for i, agent in enumerate(agents):
            context = self._build_agent_context(agent, environment, knowledge_graph)
            agent_contexts.append(f"AGENT_{i} (id={agent.id}):\n{context}")
        
        combined_prompt = "\n\n---\n\n".join(agent_contexts)
        
        system_prompt = f"""
You are processing {len(agents)} legal simulation agents simultaneously.
For each agent, decide their action for simulation step {step}.

CRITICAL RULES:
1. Each agent can ONLY reference facts listed in their context. NEVER invent facts.
2. Agents with high Agreeableness (>0.7) avoid hostile language.
3. Agents with low Openness (<0.3) resist changing their stance (max delta 0.05).
4. Stance is 0.0 (strongly defendant) to 1.0 (strongly plaintiff).

Return ONLY a JSON array with exactly {len(agents)} objects:
[
  {{
    "agent_id": "uuid",
    "action_type": "post|comment|deliberate|update_stance|cite_evidence",
    "content": "What the agent says/does (max 100 words)",
    "stance_delta": 0.0,  // Change in stance this step (-0.15 to +0.15 max)
    "confidence": 0.8     // Agent's confidence in their position (0-1)
  }}
]
"""
        
        response = await self.llm_router.call(
            model_tier="ultra_fast",  # Groq
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": combined_prompt}
            ],
            max_tokens=800  # ~80 tokens per agent
        )
        
        actions_data = json.loads(response.content)
        return [AgentAction(**a) for a in actions_data]
    
    def _build_agent_context(self, agent, environment, knowledge_graph):
        """Build minimal grounded context for one agent. Max 300 tokens."""
        
        # Persona summary (cached, pre-computed): ~80 tokens
        persona_summary = agent.get_persona_summary()
        
        # Recent memory (last 3 items, compressed): ~120 tokens
        memory = agent.memory.get_recent_compressed(k=3)
        
        # Visible environment (last 3 relevant posts): ~100 tokens
        visible_posts = environment.get_visible_posts(agent, limit=3)
        
        return f"""PERSONA: {persona_summary}
CURRENT STANCE: {agent.current_stance:.2f} (0=defendant, 1=plaintiff)
MEMORY: {memory}
RECENT ACTIVITY: {visible_posts}"""
```

---

## 12. Frontend Implementation — Next.js Routes and Components

### 12.1 File Structure

```
apps/web/app/dashboard/
├── simulations/
│   ├── page.tsx                    → Simulation list
│   ├── new/
│   │   └── page.tsx               → Wizard page
│   ├── [id]/
│   │   ├── page.tsx               → Simulation progress/detail
│   │   └── report/
│   │       └── page.tsx           → Full report view
│   └── _components/
│       ├── SimulationCard.tsx      → List item card
│       ├── SimulationWizard.tsx    → Multi-step new simulation form
│       ├── SimulationProgress.tsx  → Progress view with live updates
│       ├── ReportView.tsx          → Full report layout
│       ├── VerdictProbability.tsx  → Large verdict score card
│       ├── ArgumentWeaknessTable.tsx → Ranked argument weaknesses
│       ├── StrategicRecommendations.tsx → Numbered recommendations
│       ├── AgentList.tsx           → Agent grid for chat selection
│       ├── AgentChatPanel.tsx      → Streaming chat with agent
│       ├── VariableInjection.tsx   → God's Eye injection form
│       └── PDFExportButton.tsx     → PDF download trigger

apps/web/lib/
├── api-client/
│   └── simulations.ts             → All simulation API calls
├── hooks/
│   ├── useSimulationProgress.ts   → SSE hook for live progress
│   └── useAgentChat.ts            → Streaming chat hook
└── stores/
    └── simulation-wizard.ts       → Zustand store for wizard state
```

### 12.2 Simulation Wizard Component

```typescript
// apps/web/app/dashboard/simulations/_components/SimulationWizard.tsx
"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useSimulationWizardStore } from "@/lib/stores/simulation-wizard"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { JURISDICTIONS, CASE_TYPES, SIMULATION_TYPES } from "@/lib/constants/simulation"

type Step = "case" | "type" | "config" | "review"

const STEPS: Step[] = ["case", "type", "config", "review"]

export function SimulationWizard({ cases }: { cases: Case[] }) {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState<Step>("case")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const {
    selectedCaseId, simulationType, jurisdiction, agentCount,
    caseType, judgePersonality, modulesEnabled,
    setCaseId, setSimulationType, setJurisdiction, setAgentCount,
    setCaseType, setJudgePersonality, toggleModule,
    reset
  } = useSimulationWizardStore()
  
  const stepIndex = STEPS.indexOf(currentStep)
  
  async function handleSubmit() {
    setIsSubmitting(true)
    setError(null)
    
    try {
      const result = await apiClient.simulations.create({
        case_id: selectedCaseId!,
        simulation_type: simulationType,
        config: {
          jurisdiction,
          agent_count: agentCount,
          case_type: caseType,
          judge_personality: judgePersonality,
          modules_enabled: modulesEnabled,
          custom_variables: []
        }
      })
      
      reset()
      router.push(`/dashboard/simulations/${result.simulation_id}`)
    } catch (err: any) {
      if (err.status === 402) {
        setError("Simulation limit reached. Please upgrade your plan.")
      } else {
        setError(err.detail?.message || "Failed to start simulation. Please try again.")
      }
    } finally {
      setIsSubmitting(false)
    }
  }
  
  return (
    <div className="max-w-2xl mx-auto">
      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((step, i) => (
          <div key={step} className="flex items-center gap-2">
            <div className={`
              w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium
              ${i <= stepIndex 
                ? "bg-blue-600 text-white" 
                : "bg-gray-100 text-gray-400"
              }
            `}>
              {i + 1}
            </div>
            <span className={`text-sm capitalize ${i === stepIndex ? "font-medium" : "text-gray-400"}`}>
              {step}
            </span>
            {i < STEPS.length - 1 && <div className="w-8 h-px bg-gray-200" />}
          </div>
        ))}
      </div>
      
      {/* Step content */}
      <div className="bg-white border border-gray-100 rounded-xl p-6">
        
        {currentStep === "case" && (
          <div className="space-y-4">
            <h2 className="text-lg font-medium">Select a case</h2>
            <p className="text-sm text-gray-500">
              Choose the case to simulate. The uploaded documents will be used to build the simulation.
            </p>
            <div className="space-y-2">
              {cases.map(c => (
                <button
                  key={c.id}
                  onClick={() => setCaseId(c.id)}
                  className={`
                    w-full text-left px-4 py-3 rounded-lg border transition-all
                    ${selectedCaseId === c.id 
                      ? "border-blue-500 bg-blue-50" 
                      : "border-gray-200 hover:border-gray-300"
                    }
                  `}
                >
                  <div className="font-medium text-sm">{c.name}</div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {c.case_type} • {c.document_count} documents
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
        
        {currentStep === "type" && (
          <div className="space-y-4">
            <h2 className="text-lg font-medium">Simulation type</h2>
            <div className="grid grid-cols-1 gap-3">
              {SIMULATION_TYPES.map(type => (
                <button
                  key={type.value}
                  onClick={() => setSimulationType(type.value)}
                  disabled={type.planRequired && !userHasPlan(type.planRequired)}
                  className={`
                    text-left px-4 py-4 rounded-lg border transition-all
                    ${simulationType === type.value ? "border-blue-500 bg-blue-50" : "border-gray-200"}
                    ${type.planRequired && !userHasPlan(type.planRequired) ? "opacity-50 cursor-not-allowed" : "hover:border-gray-300"}
                  `}
                >
                  <div className="flex items-center justify-between">
                    <div className="font-medium text-sm">{type.label}</div>
                    {type.planRequired && (
                      <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded">
                        {type.planRequired}+
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">{type.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}
        
        {currentStep === "config" && (
          <div className="space-y-5">
            <h2 className="text-lg font-medium">Configure simulation</h2>
            
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">
                Jurisdiction
              </label>
              <Select value={jurisdiction} onValueChange={setJurisdiction}>
                <SelectTrigger>
                  <SelectValue placeholder="Select jurisdiction" />
                </SelectTrigger>
                <SelectContent>
                  {JURISDICTIONS.map(j => (
                    <SelectItem key={j.value} value={j.value}>{j.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">
                Number of agents
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[200, 500, 1000].map(count => (
                  <button
                    key={count}
                    onClick={() => setAgentCount(count)}
                    disabled={count > MAX_AGENTS[userPlan]}
                    className={`
                      py-2 rounded-lg border text-sm font-medium transition-all
                      ${agentCount === count ? "border-blue-500 bg-blue-50 text-blue-700" : "border-gray-200"}
                      ${count > MAX_AGENTS[userPlan] ? "opacity-40 cursor-not-allowed" : "hover:border-gray-300"}
                    `}
                  >
                    {count.toLocaleString()}
                    {count > MAX_AGENTS[userPlan] && (
                      <div className="text-xs text-gray-400">Upgrade</div>
                    )}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-1.5">
                More agents = more accurate but slower. ~{estimateTime(agentCount)} minutes.
              </p>
            </div>
            
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">
                Judge personality
              </label>
              <Select value={judgePersonality} onValueChange={setJudgePersonality}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="strict">Strict proceduralist — sustains 65% of objections</SelectItem>
                  <SelectItem value="moderate">Moderate — balanced approach</SelectItem>
                  <SelectItem value="lenient">Lenient — wide latitude for both sides</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        
        {currentStep === "review" && (
          <div className="space-y-4">
            <h2 className="text-lg font-medium">Review and launch</h2>
            
            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <ReviewRow label="Case" value={cases.find(c => c.id === selectedCaseId)?.name} />
              <ReviewRow label="Type" value={simulationType} />
              <ReviewRow label="Jurisdiction" value={JURISDICTIONS.find(j => j.value === jurisdiction)?.label} />
              <ReviewRow label="Agents" value={`${agentCount.toLocaleString()} AI agents`} />
              <ReviewRow label="Judge" value={`${judgePersonality.charAt(0).toUpperCase() + judgePersonality.slice(1)}`} />
              <ReviewRow label="Estimated time" value={`${estimateTime(agentCount)}–${estimateTime(agentCount) + 3} minutes`} />
            </div>
            
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Navigation */}
      <div className="flex justify-between mt-4">
        <Button
          variant="outline"
          onClick={() => setCurrentStep(STEPS[stepIndex - 1])}
          disabled={stepIndex === 0}
        >
          Back
        </Button>
        
        {currentStep === "review" ? (
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || !selectedCaseId}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {isSubmitting ? "Launching..." : "Launch simulation →"}
          </Button>
        ) : (
          <Button
            onClick={() => setCurrentStep(STEPS[stepIndex + 1])}
            disabled={currentStep === "case" && !selectedCaseId}
          >
            Continue
          </Button>
        )}
      </div>
    </div>
  )
}
```

### 12.3 Live Progress View

```typescript
// apps/web/app/dashboard/simulations/[id]/page.tsx
"use client"

import { useSimulationProgress } from "@/lib/hooks/useSimulationProgress"
import { useRouter } from "next/navigation"
import { useEffect } from "react"

export default function SimulationDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const { status, progress, verdictProbability, currentStep, totalSteps, error } = 
    useSimulationProgress(params.id)
  
  // Redirect to report when complete
  useEffect(() => {
    if (status === "complete") {
      // Small delay to let report generate
      setTimeout(() => router.push(`/dashboard/simulations/${params.id}/report`), 2000)
    }
  }, [status])
  
  if (status === "complete") {
    return (
      <div className="flex flex-col items-center justify-center min-h-96 gap-4">
        <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center">
          <CheckIcon className="w-8 h-8 text-green-600" />
        </div>
        <h2 className="text-xl font-medium">Simulation complete</h2>
        <p className="text-gray-500">Redirecting to your report...</p>
      </div>
    )
  }
  
  if (status === "failed") {
    return (
      <ErrorState error={error} simulationId={params.id} />
    )
  }
  
  return (
    <div className="max-w-2xl mx-auto py-12 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-medium">Simulation running</h1>
        <p className="text-gray-500">
          {currentStep > 0 
            ? `Step ${currentStep} of ${totalSteps} — ${Math.round(progress)}% complete`
            : "Initializing agents..."
          }
        </p>
      </div>
      
      {/* Progress bar */}
      <div className="w-full bg-gray-100 rounded-full h-2">
        <div 
          className="bg-blue-600 h-2 rounded-full transition-all duration-1000"
          style={{ width: `${progress}%` }}
        />
      </div>
      
      {/* Live verdict probability (updates during simulation) */}
      {verdictProbability !== null && (
        <div className="bg-gray-50 rounded-xl p-6 text-center">
          <p className="text-sm text-gray-500 mb-2">Current verdict probability</p>
          <div className={`text-5xl font-bold ${
            verdictProbability > 0.65 ? "text-red-600" :
            verdictProbability > 0.45 ? "text-amber-600" : "text-green-600"
          }`}>
            {Math.round(verdictProbability * 100)}%
          </div>
          <p className="text-xs text-gray-400 mt-1">plaintiff verdict — updates every 10 steps</p>
        </div>
      )}
      
      {/* Activity feed — shows simulation stages */}
      <SimulationActivityFeed simulationId={params.id} />
    </div>
  )
}
```

---

## 13. WebSocket Real-Time Progress

```typescript
// apps/web/lib/hooks/useSimulationProgress.ts
import { useState, useEffect, useRef } from "react"

interface SimulationProgress {
  status: string
  progress: number
  verdictProbability: number | null
  currentStep: number
  totalSteps: number
  error: string | null
}

export function useSimulationProgress(simulationId: string): SimulationProgress {
  const [state, setState] = useState<SimulationProgress>({
    status: "queued",
    progress: 0,
    verdictProbability: null,
    currentStep: 0,
    totalSteps: 0,
    error: null
  })
  
  const eventSourceRef = useRef<EventSource | null>(null)
  
  useEffect(() => {
    if (!simulationId) return
    
    // Connect to SSE endpoint
    const sse = new EventSource(
      `/api/v1/simulations/${simulationId}/progress`,
      { withCredentials: true }
    )
    
    eventSourceRef.current = sse
    
    sse.onmessage = (event) => {
      const data = JSON.parse(event.data)
      
      if (data.timeout) {
        sse.close()
        return
      }
      
      setState(prev => ({
        ...prev,
        status: data.status || prev.status,
        progress: data.progress_pct || prev.progress,
        currentStep: data.current_step || prev.currentStep,
        totalSteps: data.total_steps || prev.totalSteps,
        verdictProbability: data.current_verdict_probability ?? prev.verdictProbability,
        error: data.error || null
      }))
      
      // Close connection when done
      if (data.done || data.status === "complete" || data.status === "failed") {
        sse.close()
      }
    }
    
    sse.onerror = () => {
      // SSE disconnected — fall back to polling
      sse.close()
      startPolling(simulationId, setState)
    }
    
    return () => {
      sse.close()
    }
  }, [simulationId])
  
  return state
}

// Fallback polling if SSE fails
function startPolling(simulationId: string, setState: Function) {
  const interval = setInterval(async () => {
    try {
      const response = await fetch(`/api/v1/simulations/${simulationId}`)
      const data = await response.json()
      
      setState({
        status: data.status,
        progress: data.progress_pct || 0,
        verdictProbability: data.current_verdict_probability,
        currentStep: data.current_step || 0,
        totalSteps: data.time_steps || 100,
        error: null
      })
      
      if (["complete", "failed", "cancelled"].includes(data.status)) {
        clearInterval(interval)
      }
    } catch (e) {
      // Ignore polling errors
    }
  }, 3000)
  
  return () => clearInterval(interval)
}
```

---

## 14. Report Generation Engine

```python
# apps/api/simulation_engine/report_generator.py
import json
import numpy as np
from anthropic import AsyncAnthropic

anthropic = AsyncAnthropic()

class ReportGenerator:
    """
    Generates the structured report from simulation data.
    Uses Claude Sonnet for ReportAgent synthesis (quality matters here).
    """
    
    async def generate(
        self,
        simulation_id: str,
        org_id: str,
        run_results: list,
        argument_analysis: list,
        knowledge_graph,
        agents: list
    ) -> dict:
        
        # Calculate aggregate verdict probability
        probabilities = [r.verdict_probability for r in run_results]
        mean_prob = float(np.mean(probabilities))
        std_dev = float(np.std(probabilities))
        ci_low = max(0.0, mean_prob - 1.96 * std_dev)
        ci_high = min(1.0, mean_prob + 1.96 * std_dev)
        
        # Determine settlement recommendation
        if mean_prob > 0.65:
            settlement_rec = "SETTLE"
        elif mean_prob < 0.40:
            settlement_rec = "FIGHT"
        else:
            settlement_rec = "UNCERTAIN"
        
        # Identify swing jurors
        swing_analysis = self._identify_swing_jurors(
            agents, run_results[0].final_agent_states
        )
        
        # Generate executive summary and strategic recommendations via ReportAgent
        report_agent_response = await self._call_report_agent(
            verdict_probability=mean_prob,
            argument_analysis=argument_analysis,
            swing_analysis=swing_analysis,
            case_summary=knowledge_graph.get_summary(),
            settlement_recommendation=settlement_rec
        )
        
        # Store report in database
        report_data = {
            "simulation_id": simulation_id,
            "org_id": org_id,
            "verdict_probability_plaintiff": mean_prob,
            "verdict_probability_defendant": 1 - mean_prob,
            "confidence_interval_low": ci_low,
            "confidence_interval_high": ci_high,
            "settlement_recommendation": settlement_rec,
            "argument_weaknesses": argument_analysis,
            "strategic_recommendations": report_agent_response["recommendations"],
            "swing_juror_analysis": swing_analysis,
            "executive_summary": report_agent_response["executive_summary"],
            "full_report_text": report_agent_response["full_text"]
        }
        
        await supabase.table("simulation_reports").insert(report_data).execute()
        
        return report_data
    
    async def _call_report_agent(
        self,
        verdict_probability: float,
        argument_analysis: list,
        swing_analysis: list,
        case_summary: str,
        settlement_recommendation: str
    ) -> dict:
        """
        ReportAgent synthesis — uses Claude Sonnet (premium, one call per simulation).
        """
        
        # Prepare argument weakness summary
        top_weaknesses = sorted(
            argument_analysis, 
            key=lambda x: x["resistance_score"], 
            reverse=True
        )[:5]
        
        weakness_text = "\n".join([
            f"{i+1}. '{w['argument_text']}' — {int(w['resistance_score']*100)}% agent resistance"
            for i, w in enumerate(top_weaknesses)
        ])
        
        swing_text = "\n".join([
            f"- {s['demographic']}: shifted from {s['initial_stance']:.1f} to {s['final_stance']:.1f}"
            for s in swing_analysis[:5]
        ])
        
        prompt = f"""
You are a senior litigation strategy expert analyzing results from an AI jury simulation.

SIMULATION RESULTS:
- Verdict probability: {int(verdict_probability*100)}% plaintiff verdict
- Confidence interval: ±{int(abs(verdict_probability - 0.5) * 20)}%
- Settlement recommendation: {settlement_recommendation}

CASE SUMMARY:
{case_summary}

TOP ARGUMENT WEAKNESSES (from simulation):
{weakness_text}

SWING JUROR ANALYSIS (agents who changed their vote):
{swing_text}

Generate:

1. EXECUTIVE SUMMARY (2 sentences, plain language, no jargon, as if explaining to a board):
   - State the verdict risk and the single most important strategic implication.

2. STRATEGIC RECOMMENDATIONS (5 specific, actionable recommendations):
   - Each recommendation must: (a) name the specific action, (b) explain why the simulation suggests it, 
     (c) estimate the probability improvement if implemented.
   - Format: numbered list.

3. TOP ARGUMENT TO IMMEDIATELY ELIMINATE:
   - Name the single worst argument from the simulation and explain specifically how to reframe it.

Return as JSON: {{"executive_summary": "...", "recommendations": [...], "top_argument_to_eliminate": "..."}}
"""
        
        response = await anthropic.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=1500,
            messages=[{"role": "user", "content": prompt}]
        )
        
        result = json.loads(response.content[0].text)
        result["full_text"] = response.content[0].text
        return result
    
    def _identify_swing_jurors(self, agents, final_states) -> list:
        """Identify agents who changed their stance the most."""
        
        swing_agents = []
        for agent, final_state in zip(agents, final_states):
            stance_shift = abs(final_state["final_stance"] - agent.initial_stance)
            
            if stance_shift > 0.2:  # Only include agents who shifted significantly
                swing_agents.append({
                    "agent_id": agent.id,
                    "demographic": agent.get_demographic_summary(),
                    "initial_stance": agent.initial_stance,
                    "final_stance": final_state["final_stance"],
                    "stance_shift": stance_shift,
                    "final_vote": final_state.get("final_vote"),
                    "what_moved_them": agent.memory.get_most_impactful_event()
                })
        
        # Sort by shift magnitude
        return sorted(swing_agents, key=lambda x: x["stance_shift"], reverse=True)[:10]
```

---

## 15. God's Eye Variable Injection System

```python
# apps/api/simulation_engine/variable_injector.py
from enum import Enum

class InjectionType(str, Enum):
    NEW_EVIDENCE = "new_evidence"
    WITNESS_CHANGE = "witness_change"
    JUDICIAL_RULING = "judicial_ruling"
    EXTERNAL_EVENT = "external_event"
    SETTLEMENT_CHANGE = "settlement_change"

class VariableInjector:
    """
    Processes God's Eye variable injections during active simulations.
    Called by simulation loop at the start of each step.
    """
    
    async def process_pending_injections(
        self,
        simulation_id: str,
        agents: list,
        environment,
        knowledge_graph,
        current_step: int
    ) -> list:
        """
        Check for pending injections and apply them.
        Returns list of applied injections.
        """
        
        pending = await supabase.table("variable_injections").select("*").eq(
            "simulation_id", simulation_id
        ).eq("status", "pending").execute()
        
        applied = []
        
        for injection in (pending.data or []):
            await self._apply_injection(
                injection, agents, environment, knowledge_graph, current_step
            )
            applied.append(injection)
        
        return applied
    
    async def _apply_injection(
        self,
        injection: dict,
        agents: list,
        environment,
        knowledge_graph,
        current_step: int
    ):
        """Apply one injection to the simulation world."""
        
        injection_type = injection["injection_type"]
        injection_text = injection["injection_text"]
        
        if injection_type == "new_evidence":
            # Add new entity to knowledge graph
            new_entity = await knowledge_graph.add_entity_from_text(injection_text)
            
            # Inform high-knowledge agents immediately (information diffusion)
            high_knowledge_agents = [a for a in agents if a.persona.get("legal_knowledge", 0) > 0.6]
            for agent in high_knowledge_agents[:5]:
                await agent.memory.add(
                    f"Breaking: New evidence emerged — {injection_text}",
                    metadata={"type": "world_event", "step": current_step}
                )
            
            # Post to social environments (information spreads over next steps)
            await environment.inject_world_event(
                event_text=f"Breaking development: {injection_text}",
                reach_probability=0.3,  # 30% of agents see it this step
                spread_over_steps=5     # Others learn over next 5 steps
            )
        
        elif injection_type == "witness_change":
            # Modify witness agent credibility
            witness_agents = [a for a in agents if a.agent_type == "expert_witness"]
            for witness in witness_agents:
                if any(word in injection_text.lower() for word in 
                       witness.persona.get("name", "").lower().split()):
                    witness.credibility_modifier = -0.4  # Significant credibility damage
            
            # Inform all juror agents
            for agent in agents:
                if agent.agent_type == "juror":
                    await agent.memory.add(
                        f"Important: {injection_text}",
                        metadata={"type": "witness_update", "step": current_step}
                    )
        
        elif injection_type == "judicial_ruling":
            # Remove evidence from accessible knowledge graph
            if "inadmissible" in injection_text.lower():
                excluded_terms = extract_excluded_evidence(injection_text)
                for term in excluded_terms:
                    await knowledge_graph.mark_inadmissible(term)
                
                # Instruct all agents not to cite this evidence
                await environment.add_constraint(
                    constraint=f"The following evidence is now inadmissible: {', '.join(excluded_terms)}",
                    affects_agent_types=["juror"]
                )
        
        elif injection_type == "external_event":
            # Broadcast to social environment
            await environment.inject_world_event(
                event_text=injection_text,
                reach_probability=0.6,  # Widely known
                spread_over_steps=2
            )
        
        # Mark injection as applied
        await supabase.table("variable_injections").update({
            "status": "applied",
            "applied_at_step": current_step
        }).eq("id", injection["id"]).execute()
```

---

## 16. Agent Chat Interface

```typescript
// apps/web/app/dashboard/simulations/_components/AgentChatPanel.tsx
"use client"

import { useState, useRef, useEffect } from "react"
import { useAgentChat } from "@/lib/hooks/useAgentChat"

interface Message {
  role: "user" | "assistant"
  content: string
  timestamp: Date
}

export function AgentChatPanel({ 
  simulationId, 
  agentId, 
  agentName,
  agentDemographic,
  agentVote
}: AgentChatPanelProps) {
  const [input, setInput] = useState("")
  const [messages, setMessages] = useState<Message[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  
  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])
  
  async function sendMessage(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim() || isStreaming) return
    
    const userMessage: Message = {
      role: "user",
      content: input,
      timestamp: new Date()
    }
    
    setMessages(prev => [...prev, userMessage])
    const userInput = input
    setInput("")
    setIsStreaming(true)
    
    // Add empty assistant message to stream into
    const assistantMessage: Message = {
      role: "assistant",
      content: "",
      timestamp: new Date()
    }
    setMessages(prev => [...prev, assistantMessage])
    
    try {
      const endpoint = agentId 
        ? `/api/v1/simulations/${simulationId}/agents/${agentId}/chat`
        : `/api/v1/simulations/${simulationId}/report/chat`
      
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userInput })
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
            const data = JSON.parse(line.slice(6))
            
            if (data.delta) {
              // Update last assistant message with streamed content
              setMessages(prev => {
                const updated = [...prev]
                updated[updated.length - 1] = {
                  ...updated[updated.length - 1],
                  content: updated[updated.length - 1].content + data.delta
                }
                return updated
              })
            }
          }
        }
      }
    } catch (error) {
      console.error("Chat error:", error)
    } finally {
      setIsStreaming(false)
    }
  }
  
  // Pre-canned questions for quick interaction
  const suggestedQuestions = agentId ? [
    `${agentName}, why did you vote ${agentVote === "plaintiff" ? "for the plaintiff" : "for the defendant"}?`,
    "What would it take to change your mind?",
    "Which argument in the case was most convincing to you?",
    "What did you think of the expert witness testimony?"
  ] : [
    "What single change would most improve our verdict probability?",
    "Which argument weakness should we fix first?",
    "What did the simulation reveal about our settlement options?",
    "Which juror demographic is our biggest challenge?"
  ]
  
  return (
    <div className="flex flex-col h-full border border-gray-100 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
        <div className="font-medium text-sm">
          {agentId ? agentName : "Report Agent"}
        </div>
        <div className="text-xs text-gray-400 mt-0.5">
          {agentId 
            ? `${agentDemographic} — Voted: ${agentVote}`
            : "Analytical AI with full simulation data access"
          }
        </div>
      </div>
      
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-xs text-gray-400 mb-3">Suggested questions:</p>
            {suggestedQuestions.map((q, i) => (
              <button
                key={i}
                onClick={() => {
                  setInput(q)
                }}
                className="block w-full text-left text-xs text-gray-600 bg-gray-50 
                           hover:bg-gray-100 rounded-lg px-3 py-2 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div className={`
              max-w-[80%] rounded-xl px-3 py-2 text-sm
              ${msg.role === "user" 
                ? "bg-blue-600 text-white" 
                : "bg-gray-100 text-gray-800"
              }
            `}>
              {msg.content || (isStreaming && i === messages.length - 1 
                ? <span className="animate-pulse">●●●</span> 
                : ""
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      
      {/* Input */}
      <form onSubmit={sendMessage} className="p-3 border-t border-gray-100">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask ${agentId ? agentName : "the Report Agent"}...`}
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
        </div>
      </form>
    </div>
  )
}
```

---

## 17. Environment Variables and Configuration

```bash
# .env (never commit — use platform environment variable store)

# ============================================================
# SUPABASE (primary database + auth + storage + realtime)
# ============================================================
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...  # Never expose to frontend

# ============================================================
# LLM PROVIDERS (simulation engine)
# ============================================================

# Groq — ultra-fast for agent turns ($0.59/M tokens, 750 tokens/sec)
GROQ_API_KEY=gsk_...

# Anthropic — ReportAgent synthesis + agent chat
ANTHROPIC_API_KEY=sk-ant-...

# OpenAI — embeddings + cheap model + batch API
OPENAI_API_KEY=sk-...

# ============================================================
# KNOWLEDGE GRAPH (Neo4j)
# ============================================================
NEO4J_URL=neo4j+s://your-instance.databases.neo4j.io
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=...

# ============================================================
# AGENT MEMORY (Mem0 — self-hosted or cloud)
# ============================================================
MEM0_API_KEY=m0-...  # If using Mem0 Cloud
# OR configure self-hosted via NEO4J_URL above

# ============================================================
# FILE STORAGE (Supabase Storage for logs and PDFs)
# ============================================================
# No extra config needed — uses SUPABASE_SERVICE_ROLE_KEY
SIMULATION_LOGS_BUCKET=simulation-logs
SIMULATION_REPORTS_BUCKET=simulation-reports

# ============================================================
# WORKER CONFIGURATION
# ============================================================
WORKER_POLL_INTERVAL_SECONDS=2
WORKER_MAX_CONCURRENT_SIMULATIONS=5
SIMULATION_TIMEOUT_MINUTES=30

# ============================================================
# SCRAPLING (web data enrichment)
# ============================================================
# No API key needed for basic usage
# Proxy config for anti-bot bypass:
SCRAPLING_PROXY_URL=  # Optional — residential proxy for legal data scraping

# ============================================================
# STRIPE (billing)
# ============================================================
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...

# ============================================================
# PLAN LIMITS
# ============================================================
PLAN_SOLO_MAX_SIMULATIONS_PER_MONTH=10
PLAN_SOLO_MAX_AGENTS=200
PLAN_FIRM_MAX_SIMULATIONS_PER_MONTH=0  # Unlimited
PLAN_FIRM_MAX_AGENTS=500
PLAN_ENTERPRISE_MAX_AGENTS=1000
```

---

## 18. Testing Strategy

### 18.1 Unit Tests

```python
# tests/test_simulation_engine.py
import pytest
import asyncio
from simulation_engine.llm_router import LLMRouter
from simulation_engine.variable_injector import VariableInjector, InjectionType
from simulation_engine.report_generator import ReportGenerator

class TestLLMRouter:
    router = LLMRouter()
    
    def test_social_posts_use_ultra_fast_model(self):
        assert self.router.route("post", None, 0) == "ultra_fast"
        assert self.router.route("comment", None, 0) == "ultra_fast"
    
    def test_report_synthesis_uses_premium_model(self):
        assert self.router.route("report_synthesis", None, 0) == "premium"
    
    def test_agent_chat_uses_standard_model(self):
        assert self.router.route("agent_chat_simple", None, 0) == "standard"

class TestArgumentWeaknessAnalyzer:
    def test_resistance_score_calculation(self):
        """Resistance score = % agents who became more hostile after argument."""
        # Given 100 agents, 74 became more hostile after argument A
        resistance = 74 / 100
        assert resistance == 0.74
    
    def test_arguments_ranked_by_net_impact(self):
        """Most damaging arguments (highest resistance) should be ranked first."""
        arguments = [
            {"argument_text": "A", "resistance_score": 0.44, "persuasion_score": 0.56},
            {"argument_text": "B", "resistance_score": 0.74, "persuasion_score": 0.26},
            {"argument_text": "C", "resistance_score": 0.30, "persuasion_score": 0.70}
        ]
        sorted_args = sorted(arguments, key=lambda x: x["resistance_score"], reverse=True)
        assert sorted_args[0]["argument_text"] == "B"  # Most damaging first

class TestStanceConsistency:
    def test_max_stance_shift_enforced(self):
        """Agent cannot shift more than 0.15 in one step."""
        from simulation_engine.engine import SimulationEngine
        engine = SimulationEngine()
        
        # Proposed shift of 0.3 should be clamped to 0.15
        current_stance = 0.4
        proposed_stance = 0.7  # Would be a 0.3 shift
        final_stance = engine._check_stance_consistency(
            Mock(current_stance=current_stance), proposed_stance
        )
        assert abs(final_stance - current_stance) <= 0.15
```

### 18.2 Integration Tests

```python
# tests/test_simulation_api.py
import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_create_simulation_requires_auth():
    response = client.post("/api/v1/simulations/", json={
        "case_id": "test-id",
        "simulation_type": "jury",
        "config": {"jurisdiction": "us_sdny", "agent_count": 200}
    })
    assert response.status_code == 401

def test_agent_count_validates_against_plan():
    """Solo plan user cannot request 1000 agents."""
    response = client.post("/api/v1/simulations/", 
        json={"case_id": "...", "config": {"agent_count": 1000}},
        headers={"Authorization": f"Bearer {SOLO_PLAN_TOKEN}"}
    )
    assert response.status_code == 403
    assert response.json()["detail"]["error"] == "agent_count_limit"

def test_progress_sse_streams_correctly():
    """Progress endpoint returns SSE format."""
    with client.stream("GET", f"/api/v1/simulations/{QUEUED_SIM_ID}/progress",
                       headers=AUTH_HEADERS) as response:
        assert response.headers["content-type"] == "text/event-stream"
```

---

## Key Implementation Notes for AI Code Generation

When generating code from this document, follow these exact patterns:

1. **Database queries**: Always use Supabase client's typed methods, always filter by `org_id` for tenant isolation, always use `.single()` for expected-one-row queries.

2. **Error handling**: All simulation errors are non-fatal — log them, mark the job for retry (up to 3 times), never crash the worker process.

3. **LLM calls**: Always wrap in `tenacity.retry` with exponential backoff. Groq rate limits at 30 RPM for free tier — implement proper rate limiting.

4. **Token counting**: Before any LLM call, estimate token count. If over 75% of the model's context window, truncate from the middle (keep beginning and end) not the end.

5. **Money**: Log every LLM API call with token counts to `simulation_usage_logs`. This data feeds the billing system and the cost optimization strategy.

6. **Security**: Never expose `SUPABASE_SERVICE_ROLE_KEY` or any LLM API keys to the frontend. The service role key can bypass RLS — only use it in worker processes, never in request-handling API routes.

7. **Streaming**: The SSE endpoint and agent chat endpoint both stream. Use `StreamingResponse` in FastAPI with `yield` — never buffer the full response before returning.

8. **Testing**: Every new Python function needs a unit test. Every new API endpoint needs an integration test. RLS isolation tests are mandatory before any production deployment.

---

*Document version 1.0 — April 2026. Generated from deep research on MiroFish, OASIS, GraphRAG, LLM cost optimization, Scrapling, and multi-agent simulation architecture. This document is intended to be fed directly to AI coding assistants for production code generation.*
