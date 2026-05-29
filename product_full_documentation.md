# LexSim — Full Product Documentation
## System Design, Tech Stack, Features & Architecture

---

> **Version:** 1.0 | **Date:** April 2026 | **Status:** Pre-production Design Document

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [System Architecture — High-Level](#2-system-architecture--high-level)
3. [Tech Stack — Full Detail](#3-tech-stack--full-detail)
4. [Cost Optimization Strategy](#4-cost-optimization-strategy)
5. [System Design — Component by Component](#5-system-design--component-by-component)
6. [Database Design](#6-database-design)
7. [MiroFish Integration Layer](#7-mirofish-integration-layer)
8. [Security Architecture](#8-security-architecture)
9. [Scalability Design](#9-scalability-design)
10. [Criminal Defense Firms — All Features in Full Detail](#10-criminal-defense-firms--all-features-in-full-detail)
11. [Corporate Legal Departments — All Features in Full Detail](#11-corporate-legal-departments--all-features-in-full-detail)
12. [Insurance Companies — All Features in Full Detail](#12-insurance-companies--all-features-in-full-detail)
13. [Shared Core Features — All Features in Full Detail](#13-shared-core-features--all-features-in-full-detail)
14. [API Design](#14-api-design)
15. [DevOps & Infrastructure](#15-devops--infrastructure)
16. [Development Roadmap — Sprint by Sprint](#16-development-roadmap--sprint-by-sprint)

---

## 1. Product Overview

### 1.1 What LexSim Is

LexSim is an enterprise SaaS platform that uses swarm-intelligence AI (powered by the open-source MiroFish engine) to simulate how juries, judges, opposing counsel, journalists, and the public will respond to a legal case — before a single dollar is spent in court.

Users upload a case document. The system generates hundreds to thousands of AI agent personas. Those agents interact in simulated social environments — arguing, persuading, forming coalitions, shifting opinions — and the system delivers a structured prediction report with verdict probability, argument weakness analysis, and strategic recommendations.

The product serves three primary customer segments:
- **Criminal Defense Firms** — Pre-trial strategy, plea vs. trial decisions, argument testing
- **Corporate Legal Departments** — Litigation risk, regulatory strategy, PR simulation
- **Insurance Companies** — Claims triage, settle-vs-fight decisions, portfolio batch processing

### 1.2 Core Design Principles

**1. Cheapest to run, not cheapest to build.** Every architectural decision is made with an eye toward minimizing ongoing compute and API costs, not minimizing upfront engineering time. A system that costs $50/simulation at launch is not a business. A system that costs $3/simulation at launch and $0.80/simulation at scale is.

**2. Scalable from day one.** The architecture must support 1 customer and 10,000 customers without re-engineering. We use event-driven, queue-based simulation processing from day one — no synchronous simulation-in-a-request antipattern.

**3. Security is not a feature — it is the foundation.** Legal data is the most sensitive category of enterprise data. Zero data retention by default. End-to-end encryption everywhere. SOC 2 compliance built-in from the start, not bolted on after launch.

**4. Open-source where possible, proprietary where it creates moat.** MiroFish engine is open source — use it. OASIS simulation framework is open source — use it. Our moat comes from the legal domain layer: jurisdiction data, persona libraries, report formats, integrations. Build proprietary only where it creates competitive advantage.

**5. Multi-tenant from day one.** Every data model, every query, every API endpoint is designed for multi-tenancy with complete data isolation between organizations. There is no "v2 multi-tenant refactor" — it is built in from the beginning.

---

## 2. System Architecture — High-Level

### 2.1 Architecture Pattern: Event-Driven Microservices with Queue-Based Simulation

The architecture is designed around three insight: simulations are long-running, compute-intensive jobs (not synchronous API requests); legal data requires strict isolation; and costs must be managed carefully at the agent-interaction level.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                                     │
│   Web App (Next.js)  │  Mobile App (React Native)  │  API (REST/GraphQL) │
└──────────────────────────────┬──────────────────────────────────────────┘
                               │ HTTPS / WSS
┌──────────────────────────────▼──────────────────────────────────────────┐
│                          API GATEWAY (AWS API GW / Kong)                 │
│              Auth middleware │ Rate limiting │ Request routing           │
└──────────────────────────────┬──────────────────────────────────────────┘
                               │
         ┌─────────────────────┼──────────────────────┐
         │                     │                      │
┌────────▼────────┐  ┌─────────▼────────┐  ┌─────────▼────────┐
│  Core API       │  │  Simulation API  │  │  Report API      │
│  Service        │  │  Service         │  │  Service         │
│  (Node.js)      │  │  (Python/FastAPI)│  │  (Python/FastAPI)│
└────────┬────────┘  └─────────┬────────┘  └─────────┬────────┘
         │                     │                      │
         └──────────────┬──────┘                      │
                        │                             │
              ┌─────────▼──────────┐                  │
              │   MESSAGE QUEUE    │◄─────────────────┘
              │  (AWS SQS / Redis) │
              │  Simulation Jobs   │
              └─────────┬──────────┘
                        │
         ┌──────────────▼─────────────────┐
         │      SIMULATION WORKER POOL    │
         │   (Python workers, auto-scale) │
         │                                │
         │  ┌──────────────────────────┐  │
         │  │     MiroFish Engine      │  │
         │  │  (OASIS + GraphRAG)      │  │
         │  └──────────────────────────┘  │
         │                                │
         │  ┌──────────────────────────┐  │
         │  │   LLM Router             │  │
         │  │  Groq│Haiku│Sonnet│GPT4  │  │
         │  └──────────────────────────┘  │
         └──────────────┬─────────────────┘
                        │
         ┌──────────────▼─────────────────┐
         │        DATA LAYER              │
         │  ┌──────────┐ ┌─────────────┐  │
         │  │PostgreSQL│ │ Redis Cache │  │
         │  └──────────┘ └─────────────┘  │
         │  ┌──────────┐ ┌─────────────┐  │
         │  │  Neo4j   │ │   S3/Blobs  │  │
         │  │ (GraphDB)│ │  (Docs,PDFs)│  │
         │  └──────────┘ └─────────────┘  │
         └────────────────────────────────┘
```

### 2.2 Request Flow for a Simulation

This is the end-to-end flow when a user submits a new simulation:

**Step 1 — Document Upload**
User uploads PDF/DOCX case document via the frontend. The frontend sends it to Core API Service. Core API stores the document in S3 with server-side encryption (AES-256). A unique `document_id` is returned. The raw document is never stored in the primary database — only in S3 with strict org-level access controls.

**Step 2 — Document Processing**
Core API enqueues a document processing job to SQS queue `doc-processing`. A Python worker picks up the job: extracts text, runs legal entity recognition (NER), identifies parties, charges, evidence items, damages, and key legal arguments. Stores extracted entities in Neo4j (knowledge graph) and metadata in PostgreSQL. Sends status update via WebSocket to the frontend.

**Step 3 — Simulation Configuration**
User configures the simulation via the frontend (jurisdiction, agent count, case type, custom variables). Core API validates and stores the configuration. Enqueues a simulation job to SQS queue `simulation-jobs` with the `config_id` and `document_id`.

**Step 4 — Simulation Execution**
A simulation worker picks up the job. It:
- Retrieves the knowledge graph from Neo4j
- Initializes MiroFish engine with the graph and configuration
- Generates agent personas using the LLM Router (Groq + Haiku for bulk persona generation)
- Runs the OASIS simulation loop
- Streams agent interaction events to a WebSocket channel (for live dashboard updates)
- Stores all agent interaction logs in S3 (compressed, encrypted)
- On completion, enqueues a report generation job

**Step 5 — Report Generation**
A report worker picks up the report job. It:
- Retrieves all agent interaction data from S3
- Runs the ReportAgent (using Claude Sonnet — more expensive, used only once per simulation for quality output)
- Calculates verdict probability scores and confidence intervals
- Ranks argument weaknesses by agent resistance metrics
- Generates public opinion trajectory (if PR module enabled)
- Writes structured report data to PostgreSQL
- Generates PDF report (if requested) and stores in S3
- Sends completion notification via WebSocket + email

**Step 6 — Report Delivery**
Frontend receives WebSocket notification. User opens the report dashboard. All report data is served from PostgreSQL (fast reads). Agent interaction replay is served from S3 on demand (cost-efficient — not loaded by default).

**Total time from submission to report: 3–12 minutes depending on agent count and queue depth.**

---

## 3. Tech Stack — Full Detail

### 3.1 Frontend

**Framework: Next.js 14 (React, App Router)**

Why: Next.js provides server-side rendering for SEO (important for our content pages and public-facing simulation demos), API routes for BFF (backend-for-frontend) patterns, and a mature ecosystem. The App Router enables React Server Components which reduces JavaScript bundle size and improves performance for data-heavy report dashboards.

**UI Library: Shadcn/UI + Tailwind CSS**

Why: Shadcn/UI gives us high-quality, accessible, fully customizable components without the opinionated constraints of a full design system library like MUI. We own the component code, which means no breaking updates from upstream. Tailwind CSS enables rapid UI development and produces minimal CSS bundle size in production. This combination is the current industry gold standard for new SaaS products.

**State Management: Zustand (client state) + React Query / TanStack Query (server state)**

Why: Zustand is minimal, fast, and has no boilerplate. TanStack Query handles server state (API calls, caching, background refetching, optimistic updates) better than any custom hook approach and eliminates the need for Redux in most cases.

**Real-time Updates: Socket.io (client library)**

Why: Simulation progress, agent activity feeds, and report completion notifications all require real-time push. Socket.io provides reliable WebSocket communication with automatic fallback to long-polling for environments where WebSockets are blocked.

**PDF Rendering: React-PDF**

Why: For rendering report previews in the browser before download. Lightweight, pure JS, no native dependencies.

**Charts & Data Visualization: Recharts + D3.js**

Why: Recharts for standard charts (verdict probability over simulation time, argument weakness bar charts). D3.js for custom visualizations (agent opinion distribution networks, coalition formation graphs).

**Authentication: NextAuth.js**

Why: Supports OAuth (Google, Microsoft — critical for enterprise SSO), email/password, magic links, and JWT. Works natively with Next.js App Router. Saves 2–3 weeks of auth implementation.

### 3.2 Backend Services

**Core API Service: Node.js + Express + TypeScript**

Why: Node.js is ideal for the Core API because most operations are I/O bound (database reads, queue writes, S3 operations) rather than CPU bound. Node's async I/O model handles high concurrency efficiently. TypeScript ensures type safety across the entire API surface. Express is minimal and well-understood — no need for the complexity of NestJS at this stage.

Responsibilities:
- User authentication and session management
- Organization and team management
- Case/simulation CRUD operations
- Document upload handling (multipart form data → S3)
- Subscription and billing (Stripe integration)
- Webhook handling (Stripe, Guidewire, Duck Creek)
- WebSocket server for real-time simulation progress

**Simulation Service: Python + FastAPI**

Why: Python is mandatory for the simulation layer because MiroFish, OASIS, and the entire scientific Python ecosystem (NetworkX for graph operations, NumPy, Pandas) are Python-native. FastAPI is chosen over Flask because it provides async support, automatic OpenAPI documentation generation, and Pydantic-based request validation — all critical for a high-throughput simulation API.

Responsibilities:
- Document text extraction and processing
- Legal NER (Named Entity Recognition) using SpaCy with custom legal entity models
- GraphRAG knowledge graph construction (using LlamaIndex or custom implementation)
- MiroFish engine initialization and execution
- LLM Router (selects cheapest appropriate model for each interaction type)
- Agent persona generation
- OASIS simulation loop orchestration
- Simulation result processing and scoring

**Report Service: Python + FastAPI**

Why: Separate service from Simulation Service for independent scaling. Report generation is less frequent than simulation steps but more expensive (uses higher-quality LLM for ReportAgent synthesis). Separating it allows us to scale simulation workers without scaling report workers proportionally.

Responsibilities:
- ReportAgent synthesis (using Claude Sonnet or GPT-4)
- Verdict probability calculation
- Argument weakness ranking algorithm
- Confidence interval computation (statistical analysis of agent vote distribution)
- PR/social opinion trajectory calculation
- Structured report data writing to PostgreSQL
- PDF report generation (using WeasyPrint or ReportLab)

**Worker Processes: Python + Celery (or AWS Lambda for small jobs)**

Why: Celery is the de-facto standard for Python task queues. It integrates with Redis (as broker) and SQS seamlessly, provides robust retry logic, task prioritization, and monitoring (Flower dashboard). For short document processing tasks (<30 seconds), AWS Lambda provides a cheaper and simpler alternative with zero infrastructure management.

### 3.3 Databases

**Primary Database: PostgreSQL 15 (hosted on AWS RDS)**

Why: PostgreSQL is the correct choice for the primary datastore. It handles structured relational data (users, organizations, cases, simulations, reports, subscriptions) with ACID transactions, excellent JSON support for semi-structured data, row-level security (critical for multi-tenant data isolation), and a mature ecosystem. RDS provides managed backups, read replicas, and Multi-AZ failover without operational overhead.

Key tables and their purposes are detailed in Section 6 (Database Design).

**Graph Database: Neo4j (self-hosted on EC2 or Neo4j Aura)**

Why: The knowledge graph built from case documents is a true graph data structure — entities with relationships, not rows in a table. Neo4j's Cypher query language is purpose-built for graph traversal. MiroFish uses GraphRAG which is natively compatible with Neo4j. For the initial launch, Neo4j Aura (managed cloud) eliminates operational overhead at acceptable cost.

Alternative consideration: For cost optimization, we can use PostgreSQL with the Apache AGE extension (graph queries in PostgreSQL) to eliminate Neo4j entirely. This saves ~$200/month in infrastructure but adds engineering complexity. Recommended approach: launch with Neo4j Aura, migrate to AGE at 100+ customers if cost pressure justifies it.

**Cache: Redis (AWS ElastiCache)**

Why: Redis serves three roles: (1) Session store for authenticated users, (2) Celery task broker and result backend, (3) Application cache for frequently accessed data (organization settings, jurisdiction profiles, plan limits). ElastiCache provides managed Redis with automatic failover.

**Blob Storage: AWS S3**

Why: All uploaded documents, agent interaction logs, and generated PDF reports are stored in S3. S3 is infinitely scalable, extremely cheap ($0.023/GB/month), and integrates natively with all AWS services. Server-side encryption (SSE-KMS) with per-organization encryption keys ensures complete data isolation. Pre-signed URLs allow secure time-limited direct access from the frontend without proxying through the API.

**Search: Meilisearch (self-hosted) or Typesense**

Why: For searching across case history, report archives, and agent logs. Both are fast, open-source, and significantly cheaper than Elasticsearch for our use case. Meilisearch is easier to deploy and maintain at small scale.

### 3.4 Infrastructure & Cloud

**Cloud Provider: AWS (primary)**

Why AWS over GCP/Azure: (a) The majority of enterprise insurance and legal clients have existing AWS infrastructure and security approval processes for AWS-hosted SaaS. (b) SQS + Lambda + RDS + S3 form a proven, cost-effective architecture for exactly this type of workload. (c) AWS has the most mature compliance certification ecosystem (SOC 2, HIPAA, ISO 27001) which is critical for our enterprise sales.

Core AWS Services Used:
- **EC2:** Simulation worker fleet (auto-scaling group, c5.xlarge instances — optimized for CPU-intensive Python workloads)
- **ECS Fargate:** Core API and Simulation API services (containerized, auto-scaling, no EC2 management)
- **RDS PostgreSQL:** Primary database (db.t3.medium for launch, db.r6g.large for production)
- **ElastiCache Redis:** Session and task queue (cache.t3.micro for launch)
- **SQS:** Simulation job queue, document processing queue, report generation queue
- **S3:** Document storage, agent logs, report PDFs
- **API Gateway:** External API routing, rate limiting
- **CloudFront:** CDN for frontend static assets and public-facing report sharing
- **Lambda:** Short document processing tasks, webhook handlers
- **Secrets Manager:** All API keys, database credentials, encryption keys
- **CloudWatch:** Logs, metrics, alarms
- **Certificate Manager:** TLS certificates
- **WAF:** Web Application Firewall protecting the API Gateway

**Container Orchestration: Amazon ECS with Fargate**

Why ECS over Kubernetes: At our initial scale, Kubernetes is massive operational overhead for the engineering benefit. ECS Fargate gives us containerized deployment, auto-scaling, and service discovery without managing a Kubernetes control plane. We can migrate to EKS (managed Kubernetes) when operational complexity justifies it (100+ microservices, or 5+ engineers).

**Infrastructure as Code: Terraform**

Why: Terraform allows us to define all infrastructure as code, version-controlled in Git, reproducible across environments (dev/staging/production), and auditable. This is critical for SOC 2 compliance (infrastructure change control) and for disaster recovery.

**Container Registry: AWS ECR**

All application Docker images are stored in ECR. Integrated with ECS, IAM, and automated scanning for security vulnerabilities.

### 3.5 LLM Integration

**LLM Router — The Heart of Cost Optimization**

The single biggest variable cost in our system is LLM API calls. A naive implementation using GPT-4 or Claude Sonnet for all 1,000 agent interactions in a simulation would cost $50–200/simulation, making the economics impossible. The LLM Router solves this by matching each interaction type to the cheapest model capable of handling it acceptably.

**Model Tiers:**

| Tier | Model | Cost (est.) | Use Case |
|------|-------|-------------|----------|
| Ultra-fast | Groq (Llama 3.1 70B) | $0.00027/1k tokens | Individual agent social media posts, reactions, opinion updates. High volume, low quality requirement. |
| Fast | Claude Haiku | $0.00025/1k tokens | Agent-to-agent argument responses, coalition formation, stance updates. Medium volume, medium quality. |
| Standard | GPT-4o-mini | $0.00015/1k tokens | Agent deliberation in courtroom simulation. Medium quality, need for legal reasoning. |
| Premium | Claude Sonnet | $0.003/1k tokens | ReportAgent synthesis (one call per simulation), argument weakness analysis, strategic recommendation generation. Low volume, high quality required. |
| Top | Claude Opus | $0.015/1k tokens | Complex regulatory/IP analysis in Enterprise tier only. Very low volume. |

**Token Budget by Simulation Tier:**

| Simulation Size | Agents | Total Interactions | Estimated Tokens | LLM Cost |
|----------------|--------|-------------------|-----------------|----------|
| Solo (200 agents) | 200 | 2,000 | 4M tokens | $2.80 |
| Firm (500 agents) | 500 | 8,000 | 16M tokens | $7.20 |
| Enterprise (1000 agents) | 1,000 | 20,000 | 40M tokens | $18.50 |
| Insurance Batch (per case) | 500 | 8,000 | 16M tokens | $7.20 |

At these costs, gross margins are:
- Solo plan ($99/month, 10 sims): Revenue $99, COGS $28 → 72% gross margin
- Firm plan ($299/month, unlimited but avg 20 sims): Revenue $299, COGS $144 → 52% gross margin (acceptable for land-and-expand; improves with token optimization)
- Enterprise plan ($999/month, avg 40 sims): Revenue $999, COGS $740 → 26% gross margin (but capped at 40 sims in contract; above 40 is pay-per-simulation)

**Token Optimization Techniques:**
1. **Agent persona caching:** Generate 500 juror personas once per jurisdiction configuration. Reuse across simulations with minor variation. Saves 40% of persona generation cost.
2. **Interaction batching:** Instead of one API call per agent action, batch 10 agent responses into a single API call with a multi-output prompt. Reduces API overhead cost by ~60%.
3. **Truncated context windows:** Agents only "remember" the last 5 interactions in their context window (not the full simulation history). Dramatically reduces tokens per interaction while maintaining behavioral coherence.
4. **Compressed memory:** Use a cheap model (Haiku) to summarize an agent's simulation history every 10 steps into a compact "memory summary" that replaces the raw history. Keeps context window small.

### 3.6 MiroFish / OASIS Stack

**MiroFish:** Open-source AI prediction engine (Python, MIT license). We run our own fork with legal-specific modifications. Deployed as part of the Simulation Service.

**OASIS (Open Agent Social Interaction Simulations):** The underlying simulation framework from CAMEL-AI. Handles up to 1 million agent interactions with 23 social action types (posting, commenting, liking, following, muting, searching, etc.). We run this on our simulation worker EC2 instances.

**GraphRAG (Graph Retrieval-Augmented Generation):** Used by MiroFish to extract knowledge graphs from input documents. We use Microsoft's GraphRAG library as the implementation base, modified for legal document structure.

**Zep Cloud:** Long-term agent memory management. Each agent in a simulation maintains persistent memory through Zep, allowing agents to retain context across simulation steps. Free tier supports our initial volume; paid tier kicks in at enterprise scale. Alternative: self-hosted memory management using PostgreSQL + pgvector for cost optimization.

**SpaCy + custom legal NER model:** Named entity recognition for legal documents. We fine-tune a SpaCy model on legal text to extract: parties (plaintiff, defendant, counsel), charges/claims, evidence items, damages claims, jurisdiction references, citations, statutes. This is proprietary and a genuine technical moat — the legal entity extraction quality directly affects simulation accuracy.

---

## 4. Cost Optimization Strategy

### 4.1 Infrastructure Cost Breakdown (Monthly at Launch vs. Scale)

| Component | Launch (0–100 customers) | Scale (500–1000 customers) |
|-----------|------------------------|--------------------------|
| EC2 Simulation Workers (2× c5.xlarge) | $340/mo | $1,200/mo (auto-scaled) |
| RDS PostgreSQL (db.t3.medium) | $60/mo | $240/mo (db.r6g.large) |
| ECS Fargate (API services) | $80/mo | $280/mo |
| ElastiCache Redis (cache.t3.micro) | $20/mo | $80/mo |
| Neo4j Aura (free tier → Growth) | $0 → $200/mo | $200/mo |
| S3 + CloudFront | $15/mo | $120/mo |
| SQS (simulation queues) | $5/mo | $40/mo |
| API Gateway | $10/mo | $75/mo |
| CloudWatch, WAF, misc | $30/mo | $120/mo |
| **Total Infrastructure** | **~$560/mo** | **~$2,355/mo** |

At 500 customers with $185 average ARPU, monthly revenue is $92,500. Infrastructure cost is $2,355 (2.5% of revenue). This is an excellent infrastructure cost ratio.

### 4.2 LLM Cost Reduction Roadmap

**Phase 1 (Launch):** Use Groq + Haiku + Sonnet router as described. Target $3–8/simulation average.

**Phase 2 (50+ customers):** Implement agent persona caching and interaction batching. Target $2–5/simulation.

**Phase 3 (200+ customers):** Fine-tune a small open-source model (Llama 3.1 8B or Mistral 7B) specifically on legal agent interaction patterns. Deploy self-hosted on reserved EC2 instances. Replace Groq for the cheapest tier with this fine-tuned model at near-zero marginal cost. Target $1–3/simulation.

**Phase 4 (Enterprise customers with on-premise option):** Provide an on-premise deployment where the customer runs the simulation workers on their own infrastructure. Our cost for Enterprise on-premise customers: $0 in LLM API costs. We charge only for the software license.

### 4.3 Database Cost Optimization

- **Archive agent logs to S3 Glacier** after 30 days. Agent interaction logs are large (50–500MB per simulation) but rarely accessed after the report is delivered. S3 Glacier storage costs $0.004/GB/month vs. $0.023/GB for standard S3. This reduces storage cost by 80% for historical data.
- **Read replicas for reports:** Add a PostgreSQL read replica for report queries. All report dashboard reads hit the replica, reducing load on the primary. Adds $60/month but prevents read-write contention as customer count grows.
- **Cache hot jurisdiction data:** Jurisdiction-specific agent persona templates, judge profiles, and demographic data are read frequently and change rarely. Cache aggressively in Redis with 24-hour TTL. Reduces PostgreSQL reads for this data by 90%.

---

## 5. System Design — Component by Component

### 5.1 Document Ingestion Pipeline

The document ingestion pipeline converts raw uploaded legal documents into structured knowledge graphs that the simulation engine uses to generate informed agent personas.

**Pipeline Steps:**

```
Upload (PDF/DOCX/TXT)
    ↓
S3 Storage (encrypted)
    ↓
Text Extraction
    [PDF → PyMuPDF | DOCX → python-docx | TXT → direct]
    ↓
Legal NER (SpaCy + custom model)
    Entities: Party Names, Charges/Claims, Evidence Items,
    Damages, Dates, Statutes, Precedents, Key Arguments
    ↓
Semantic Chunking
    [Split document into logical sections preserving context]
    ↓
Embedding Generation
    [OpenAI text-embedding-3-small or local model via sentence-transformers]
    [Store in pgvector extension on PostgreSQL]
    ↓
Knowledge Graph Construction (GraphRAG)
    [Extract entity relationships → Neo4j]
    [Nodes: Parties, Evidence, Arguments, Events]
    [Edges: Supports, Contradicts, Caused, Involves, Cites]
    ↓
Memory Injection Preparation
    [Generate initial individual agent memories from document summary]
    [Generate collective/group memory seeds for agent initialization]
    ↓
Document processing complete → Simulation config enabled
```

**Key Design Decision: Chunking Strategy**

Legal documents have a specific structure (complaint → counts → facts → prayer for relief). We use legal-aware semantic chunking that respects document section boundaries rather than fixed-size chunking. This produces higher-quality knowledge graph nodes because each chunk corresponds to a complete legal concept rather than an arbitrary text window.

### 5.2 Agent Generation System

The Agent Generation System creates the cast of personas that will populate the simulation. This is one of LexSim's most valuable proprietary components.

**Agent Types and Their Generation:**

**Juror Agents:**
- Generated using a jurisdiction-specific demographic distribution (US Census data for the district; High Court demographic data for India)
- Each juror has: age, occupation, education level, income bracket, prior jury experience, case-relevant life experiences (e.g., "had a family member harmed by pharmaceutical drugs"), political leanings, personality type (Big Five OCEAN model: Openness, Conscientiousness, Extraversion, Agreeableness, Neuroticism)
- The OCEAN personality traits directly influence how the agent responds to different argument styles: high-Agreeableness jurors respond to appeals to fairness; high-Openness jurors are more persuaded by expert witnesses; high-Neuroticism jurors are more influenced by emotional appeals
- Initial stance on the case is derived from the demographic profile and case-relevant experiences: a juror with prior experience of pharmaceutical harm starts with a strong prior for the plaintiff

**Judge Agent:**
- Built from a known judge profile (if the judge is identified in the document and has public case history) or from a jurisdiction archetype (e.g., "US SDNY — Conservative proceduralist," "Delhi High Court — Reformist commercial bench")
- Judge personality includes: procedural strictness (likelihood to sustain/overrule objections), statutory interpretation style (textualist/purposivist), sentencing philosophy (rehabilitative/punitive), attitude to expert testimony
- The Judge agent influences the simulation's courtroom environment, not just the verdict — a strict judge changes how lawyer agents present arguments

**Opposing Counsel Agent:**
- If the opposing firm is known and has a public case history database entry, personas are built from analysis of their filing patterns, argument styles, and historical outcomes
- If unknown, a default opposing counsel archetype is generated based on case type and jurisdiction

**Media/Journalist Agents:**
- For simulations with the PR module enabled, journalist agents are generated representing different media categories: legal beat reporter, general press, tabloid/sensationalist, industry trade press, social media influencer
- Each journalist agent has editorial bias parameters, sensationalism tendency, and audience type — determining how they frame and amplify case developments

**Public Opinion Agents:**
- For PR module simulations, large-scale public agents (up to 500) represent the general population
- Demographic distribution mirrors the relevant geography
- These agents react to media agent output (sharing, amplifying, or dismissing news about the case)

**Persona Library and Caching:**

We maintain a Persona Library in PostgreSQL: a catalog of pre-generated agent persona templates for all major jurisdictions. When a simulation is configured for "US Federal — SDNY, Civil Liability, 500 jurors," the system retrieves 500 pre-generated juror persona templates from the library, applies case-specific modifications (initial stance based on case document content), and initializes the simulation. This eliminates the need to generate personas from scratch for every simulation, reducing simulation start time from 5 minutes to 30 seconds for standard configurations.

New jurisdictions are added to the Persona Library as customer demand indicates. India-specific libraries are built out for all 24 High Courts and the Supreme Court of India.

### 5.3 Simulation Execution Engine

The simulation execution engine is essentially a wrapped MiroFish + OASIS deployment with LexSim-specific orchestration.

**Simulation Loop Architecture:**

```
Initialization
├── Load knowledge graph from Neo4j
├── Generate/load agent personas
├── Initialize OASIS environment
│   ├── Twitter-like platform (for public opinion agents)
│   ├── Courtroom deliberation environment (for juror/judge agents)
│   └── Press room environment (for journalist agents, if PR module enabled)
├── Inject initial agent memories (from document processing)
└── Set simulation parameters (time steps, action probabilities)

Simulation Loop (N time steps, typically 50–200)
├── For each time step:
│   ├── Activate scheduled agents (each agent has an activation probability per step)
│   ├── For each activated agent:
│   │   ├── Build context (current environment state + agent memory)
│   │   ├── Select action via LLM Router (post, comment, react, update stance, deliberate)
│   │   ├── Execute action in OASIS environment
│   │   └── Update agent memory via Zep Cloud
│   ├── Process environmental events
│   │   ├── Check for "God's Eye" variable injection queue
│   │   ├── If variable injected: update relevant agent memories + environment state
│   │   └── Apply recommendation engine's time engine (simulate passage of trial days)
│   ├── Calculate intermediate metrics (opinion distribution, coalition size)
│   ├── Stream progress event to WebSocket channel
│   └── Store step snapshot to S3 (compressed)

Completion
├── Final opinion distribution snapshot
├── Enqueue report generation job
└── Mark simulation as complete in PostgreSQL
```

**OASIS Action Types Used:**

From OASIS's 23 social action types, we use 15 that are relevant to legal simulation:
- `post` — Agent publishes an argument or opinion
- `comment` — Agent responds to another agent's post
- `like` / `dislike` — Agent expresses agreement/disagreement
- `share` / `repost` — Agent amplifies another agent's content (important for media dynamics)
- `follow` / `unfollow` — Agent forms/breaks social relationships (coalition formation)
- `search` — Agent retrieves specific information from the case knowledge graph
- `update_stance` — Agent explicitly changes their position (the core metric we track)
- `form_coalition` — Agent explicitly aligns with a group position
- `deliberate` — Courtroom-specific: agent makes a formal deliberation argument
- `vote` — Agent casts a verdict vote (only in final deliberation phase)
- `cite_evidence` — Agent references a specific piece of evidence
- `challenge_argument` — Agent directly rebuts another agent's argument

**God's Eye Variable Injection:**

The variable injection feature is implemented as a special OASIS environment event:

1. User submits a variable injection via the frontend: "New witness testimony reveals the defendant knew about the side effects in 2019."
2. Core API writes the injection to a `variable_injections` queue in Redis, tagged with the simulation ID.
3. The simulation worker checks this queue at the start of each time step.
4. When an injection is found, the worker:
   - Generates a "breaking news" event in the simulation environment
   - Updates the knowledge graph in Neo4j with the new entity/relationship
   - Writes a "forced memory update" to all relevant agents via Zep Cloud: agents whose role or background makes them likely to encounter this information receive it immediately; others receive it over subsequent time steps (simulating information diffusion)
   - Recalculates the environment state
5. The simulation continues. The impact of the injected variable emerges organically from agent reactions — we never force agents to respond a specific way. The swarm's natural response to new information is the output.

### 5.4 Report Generation Engine

The report generation engine synthesizes simulation output into structured, actionable intelligence.

**Report Components:**

**1. Verdict Probability Score**
Calculated from the final distribution of agent votes across all simulation runs. We run each simulation 3 times with different random seeds (to account for stochasticity) and average the results for the base score. Confidence interval is calculated from the variance across runs.

Formula: `P(plaintiff_verdict) = (sum of weighted plaintiff votes) / (total weighted votes)` where weights are derived from agent influence scores (agents who formed larger coalitions have higher influence weight — simulating how opinion leaders in a real jury disproportionately influence outcomes).

**2. Argument Weakness Report**
For each distinct argument identified in the case document (by the Legal NER pipeline), we measure:
- Percentage of agents who showed increased resistance to this argument (measured by stance update actions following this argument's introduction)
- Percentage of agents who were persuaded by this argument
- Which demographic segments drove the resistance
- Which counter-arguments generated the most effective rebuttals

Arguments are ranked by `resistance_score = (% resistant) / (% persuaded)`. A high resistance score means the argument is a liability and should be reconsidered.

**3. Juror Swing Analysis**
Identifies the agents who changed their stance the most during the simulation — the "swing jurors." For each swing juror:
- What was their initial stance and final stance?
- What specific events/arguments caused the stance change?
- What demographic profile does this juror represent?

This tells attorneys: "The population segment most likely to swing is middle-income women 35–50 with professional backgrounds. They were moved by argument X and resistant to argument Y. Your closing argument should be optimized for this profile."

**4. Public Opinion Trajectory (PR Module)**
A timeline visualization showing:
- When during the trial the media narrative turned negative
- Which specific events or evidence disclosures drove the negative trajectory
- What the predicted social media sentiment curve looks like over the course of the trial
- The PR Risk Score (0–100) representing the probability of significant brand damage regardless of verdict

**5. Strategic Recommendations**
The ReportAgent (using Claude Sonnet) synthesizes all the above data and generates 3–7 specific actionable recommendations. The ReportAgent prompt is carefully engineered to produce:
- Concrete actions (not vague observations)
- Ranked by expected impact on verdict probability
- With the supporting simulation evidence for each recommendation
- In language appropriate for a legal professional (no unnecessary AI jargon)

**6. Settlement Recommendation**
For insurance and corporate customers, the final report component is a clear settlement recommendation: `SETTLE`, `FIGHT`, or `UNCERTAIN — ADDITIONAL DISCOVERY RECOMMENDED`. This is accompanied by:
- Estimated settlement range (based on verdict probability × damages simulation)
- Estimated litigation cost to fight
- Net expected value comparison: E(settle) vs. E(fight)
- This makes the decision calculus explicit and defensible to claims supervisors or the General Counsel

---

## 6. Database Design

### 6.1 PostgreSQL Schema (Simplified)

```sql
-- Multi-tenant organization model
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    plan_tier TEXT NOT NULL CHECK (plan_tier IN ('solo', 'firm', 'enterprise', 'india_solo', 'india_firm')),
    stripe_customer_id TEXT UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    settings JSONB DEFAULT '{}',
    -- Row-level security enforced by org_id on all related tables
    is_active BOOLEAN DEFAULT TRUE
);

-- Users with role-based access
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'attorney', 'analyst', 'client_view')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login_at TIMESTAMPTZ
);

-- Cases - the top-level object representing a legal matter
CREATE TABLE cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id),
    name TEXT NOT NULL,
    case_type TEXT NOT NULL, -- 'criminal_defense', 'civil_corporate', 'insurance_liability', etc.
    jurisdiction TEXT NOT NULL, -- 'US_SDNY', 'US_9TH_CIRCUIT', 'IN_DELHI_HC', etc.
    status TEXT DEFAULT 'active',
    matter_ref TEXT, -- External matter management system reference
    created_at TIMESTAMPTZ DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'
);

-- Documents uploaded for a case
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    s3_key TEXT NOT NULL UNIQUE, -- Encrypted in S3, key stored here
    content_type TEXT,
    doc_type TEXT, -- 'brief', 'complaint', 'evidence', 'deposition', 'policy_doc'
    processing_status TEXT DEFAULT 'pending', -- 'pending', 'processing', 'complete', 'failed'
    extracted_entities JSONB, -- Summary of NER results (full graph in Neo4j)
    uploaded_at TIMESTAMPTZ DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);

-- Simulation configurations and state
CREATE TABLE simulations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID REFERENCES cases(id) ON DELETE CASCADE,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id),
    name TEXT,
    status TEXT DEFAULT 'queued', -- 'queued', 'processing', 'complete', 'failed'
    config JSONB NOT NULL, -- Full simulation configuration
    -- config includes: agent_count, jurisdiction, case_type, modules_enabled,
    --                   judge_profile, opposing_counsel_profile, custom_variables
    agent_count INTEGER NOT NULL,
    modules_enabled TEXT[] DEFAULT ARRAY['jury'], -- 'jury', 'judge', 'media', 'opposing_counsel'
    queued_at TIMESTAMPTZ DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    -- Simulation run tracking (we run 3× for confidence intervals)
    run_count INTEGER DEFAULT 3,
    cost_tokens_used BIGINT, -- For usage tracking and billing
    s3_log_prefix TEXT -- Prefix for all simulation log files in S3
);

-- Variable injections submitted during a simulation
CREATE TABLE variable_injections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID REFERENCES simulations(id) ON DELETE CASCADE,
    submitted_by UUID REFERENCES users(id),
    injection_text TEXT NOT NULL,
    injection_type TEXT, -- 'evidence', 'witness', 'ruling', 'external_event'
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    applied_at_step INTEGER, -- Which simulation step this was applied at
    impact_delta FLOAT -- Change in verdict probability after injection (calculated post-hoc)
);

-- Simulation reports (structured output)
CREATE TABLE reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID REFERENCES simulations(id) ON DELETE CASCADE,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    verdict_probability JSONB NOT NULL,
    -- {plaintiff: 0.68, defendant: 0.32, confidence_interval: {low: 0.58, high: 0.78}}
    argument_weaknesses JSONB NOT NULL,
    -- [{argument_text, resistance_score, persuasion_score, key_demographic_segments, recommended_action}]
    swing_juror_analysis JSONB,
    pr_risk_score INTEGER, -- null if PR module not enabled
    pr_trajectory JSONB, -- Timeline of sentiment across simulation steps
    settlement_recommendation TEXT, -- 'SETTLE', 'FIGHT', 'UNCERTAIN'
    estimated_settlement_range JSONB, -- {low, median, high} in USD
    strategic_recommendations JSONB NOT NULL, -- Array of recommendation objects
    report_agent_synthesis TEXT, -- Full text output of ReportAgent (stored for audit)
    pdf_s3_key TEXT, -- If PDF was generated
    generated_at TIMESTAMPTZ DEFAULT NOW(),
    viewed_at TIMESTAMPTZ,
    shared_token TEXT UNIQUE -- For generating read-only share links
);

-- Audit log for compliance (SOC 2 requirement)
CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    org_id UUID REFERENCES organizations(id),
    user_id UUID REFERENCES users(id),
    action TEXT NOT NULL, -- 'simulation.created', 'report.viewed', 'document.uploaded', etc.
    resource_type TEXT,
    resource_id UUID,
    ip_address INET,
    user_agent TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Subscription management
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES organizations(id) UNIQUE,
    stripe_subscription_id TEXT UNIQUE,
    plan_tier TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    current_period_start TIMESTAMPTZ,
    current_period_end TIMESTAMPTZ,
    simulation_count_this_period INTEGER DEFAULT 0,
    simulation_limit_this_period INTEGER, -- null = unlimited
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 6.2 Row-Level Security Policy

Every table with `org_id` enforces row-level security in PostgreSQL, preventing any query from accessing another organization's data even if the application layer has a bug:

```sql
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
CREATE POLICY cases_org_isolation ON cases
    USING (org_id = current_setting('app.current_org_id')::UUID);
```

The `app.current_org_id` setting is set by the API service at the start of every database connection, derived from the authenticated user's JWT. This is defense-in-depth: even a SQL injection vulnerability cannot access cross-tenant data.

---

## 7. MiroFish Integration Layer

### 7.1 Fork Strategy

We maintain a fork of MiroFish at `github.com/[org]/mirofish-legal`. The fork adds:

- Legal-specific seed material processors (for court documents, unlike MiroFish's default news/novel/financial report handlers)
- Extended agent type system (juror, judge, opposing_counsel, journalist, public) beyond MiroFish's default social media agent types
- Courtroom deliberation environment (OASIS environment plugin) in addition to MiroFish's default Twitter-like and Reddit-like environments
- Verdict calculation module (post-simulation aggregation of juror agent final votes)
- Integration adapters for Zep Cloud and Neo4j Aura (matching MiroFish's existing integration points)

We track the upstream MiroFish repository and merge updates quarterly, reviewing each update for compatibility with our legal layer extensions.

### 7.2 OASIS Configuration for Legal Simulation

OASIS is configured with custom parameters for legal use:

```python
oasis_config = {
    "environment_type": "legal_trial",  # Custom environment type
    "platforms": [
        {
            "type": "courtroom_deliberation",  # Custom platform
            "max_agents": 16,  # Jurors + judge
            "action_types": ["deliberate", "vote", "cite_evidence", "challenge_argument"]
        },
        {
            "type": "social_public_opinion",  # Twitter-like
            "max_agents": 500,
            "action_types": ["post", "comment", "like", "share", "update_stance"]
        },
        {
            "type": "press_room",  # For journalist agents (PR module)
            "max_agents": 20,
            "action_types": ["post", "share", "cite_evidence", "form_narrative"]
        }
    ],
    "time_steps": 100,
    "memory_backend": "zep_cloud",
    "llm_router": "lexsim_router",  # Our custom LLM router
    "recommendation_engine": True,
    "dynamic_variable_injection": True
}
```

---

## 8. Security Architecture

### 8.1 Data Classification

All data in LexSim is classified into three tiers:

**Tier 1 — Highly Confidential (Maximum Protection)**
- Case documents (uploaded PDFs, briefs, evidence)
- Agent interaction logs containing case content
- Simulation configurations and inputs

Protection: AES-256 encryption at rest using per-organization KMS keys. No data sharing between organizations under any circumstances. Zero retention: deleted within 24 hours of simulation completion (configurable to immediate deletion for Enterprise customers). Never used in model training.

**Tier 2 — Confidential (Strong Protection)**
- Report data (verdict probabilities, argument analysis, recommendations)
- Case metadata (case name, jurisdiction, parties involved)
- User PII (email addresses, names)

Protection: AES-256 encryption at rest using shared KMS key. Row-level security in PostgreSQL. Access logged in audit trail. Retained for contract duration + 30 days after cancellation, then purged.

**Tier 3 — Internal (Standard Protection)**
- Platform analytics (simulation count, feature usage, performance metrics)
- Aggregated and anonymized accuracy benchmarks

Protection: Standard encryption at rest. Not subject to client data deletion requirements.

### 8.2 Network Security Architecture

```
Internet
    ↓
AWS WAF (SQL injection, XSS, rate limiting, IP allowlisting for Enterprise)
    ↓
CloudFront (DDoS protection, TLS termination)
    ↓
Public Subnet
    [API Gateway → ECS API Services (public-facing only)]
    ↓
Private Subnet (no direct internet access)
    [Simulation Workers | Report Workers | Databases | Redis]
    ↓
Outbound via NAT Gateway only
    [LLM API calls | Zep Cloud | Neo4j Aura | Email]
```

All simulation workers, databases, and internal services run in a private VPC subnet with no inbound internet access. They can only be reached via the API Gateway and internal service mesh. This eliminates the entire class of direct database compromise attacks.

### 8.3 Authentication and Authorization

**Authentication:**
- JWT tokens with 1-hour expiry, refresh tokens with 30-day expiry
- JWT tokens contain: user_id, org_id, role, plan_tier
- All JWT tokens are verified on every API request (no session-based auth)
- Enterprise customers: SAML 2.0 SSO integration (Okta, Azure AD, Google Workspace)
- MFA enforced for all Enterprise plan users (TOTP via Google Authenticator / Authy)

**Authorization:**
Role-based access control with four roles:

| Role | Can Do |
|------|--------|
| Owner | All actions, billing management, user management |
| Admin | All actions except billing |
| Attorney | Create/run simulations, view reports, upload documents |
| Analyst | View reports and simulations only (cannot create) |
| Client View | View specific shared reports only (read-only, no org access) |

### 8.4 SOC 2 Type II Compliance

SOC 2 Type II is mandatory for enterprise sales (insurance companies and Fortune 500 corporations will require it before contract signature). We architect for SOC 2 compliance from Day 1 rather than retrofitting.

Key SOC 2 controls implemented:

- **CC6.1:** Logical access controls (RBAC + row-level security)
- **CC6.2:** Multi-factor authentication enforced for privileged accounts
- **CC6.3:** Encryption at rest (AES-256) and in transit (TLS 1.3)
- **CC6.6:** Security event logging via CloudWatch (audit trail for all data access)
- **CC7.1:** Change management (all infrastructure changes via Terraform, peer-reviewed)
- **CC8.1:** Vulnerability management (automated ECR image scanning, Dependabot)
- **A1.1:** System availability monitoring (CloudWatch alarms, PagerDuty on-call)
- **A1.2:** Data backup (RDS automated backups, 30-day retention, tested restoration quarterly)

Audit initiation: Month 9 (after product is stable). Target certification: Month 15.

---

## 9. Scalability Design

### 9.1 Horizontal Scaling Points

Every major component in the architecture scales horizontally:

**Simulation Workers:** Auto-scaling group on EC2. When SQS queue depth exceeds 10 jobs, CloudWatch triggers scale-out (add 2 workers). When queue is empty for 15 minutes, scale-in (remove idle workers). This means we pay for exactly the compute we need, never more. During business hours with active enterprise batch processing, we might run 10 workers. At 2am, we might run 1.

**API Services (ECS Fargate):** ECS auto-scaling based on CPU and memory utilization. Target 60% CPU utilization; add tasks when above, remove when below. No management overhead.

**Database Read Load:** PostgreSQL read replicas for report queries. As read load grows, add read replicas. Write load (simulation completion, report writes) scales to much higher levels on RDS before requiring any architecture change.

**Neo4j:** Neo4j Aura's managed service scales automatically. If we hit knowledge graph performance limits, we can migrate to Neo4j Enterprise on EC2 with a custom cluster configuration.

### 9.2 Queue-Based Decoupling

The SQS queues are the critical scaling mechanism. Because simulations are asynchronous (user submits, gets a job ID, checks back for results), the API service and the simulation workers are completely decoupled. This means:

- A sudden spike of 100 simultaneous simulations does not crash the API — they queue in SQS
- Workers process at their own rate and auto-scale to meet demand
- API response times remain <50ms regardless of simulation queue depth
- If a worker fails mid-simulation, the job is automatically retried (SQS visibility timeout)

### 9.3 Multi-Region Architecture (Phase 3, 500+ customers)

For India launch and enterprise availability SLAs, we deploy a second region:

- **Primary region:** us-east-1 (US and global)
- **Secondary region:** ap-south-1 Mumbai (India customers, latency optimization)

Data residency: Indian customers are assigned to the ap-south-1 region. All their data stays in India (important for Indian data localization regulations). Cross-region data never flows — each region is fully independent.

---

## 10. Criminal Defense Firms — All Features in Full Detail

### 10.1 Segment Overview

Criminal defense attorneys face uniquely high-stakes decisions: whether to accept a plea deal, how to structure trial strategy, how to select and challenge jurors, and how to frame arguments for the specific jury composition they face. The consequences of a wrong decision are not financial — they are measured in years of their client's freedom.

LexSim for Criminal Defense is built around the premise that every defendant deserves data-backed representation, regardless of the size of their case or their ability to afford a $50,000 mock trial.

### 10.2 Feature: Plea Deal vs. Trial Analyzer

**What it does:** The attorney enters the offered plea deal terms (charge, sentence, conditions) and the case facts. LexSim simulates a jury trial with the current evidence and argument framework. The output is a direct comparison: E(plea deal) vs. E(trial outcome) with probability-weighted sentencing ranges.

**Why it matters:** The single most consequential decision in criminal defense is whether to accept a plea deal. This decision is currently made based on the attorney's experience, intuition, and negotiating leverage — without quantitative modeling of how a real jury would receive the case. Studies show that defendants systematically over-accept plea deals in cases where the evidence would have produced acquittals. LexSim quantifies this.

**How it works technically:** The attorney describes the plea terms and the evidence in plain text. LexSim runs a jury simulation with the current evidence base. The ReportAgent calculates: (a) probability of conviction at trial, (b) expected sentence if convicted at trial (based on jurisdiction-specific sentencing guidelines applied to the likely verdict), (c) net expected sentencing comparison. The attorney sees: "If you take the plea deal, your client serves 3 years. If you go to trial with the current evidence, there is a 38% chance of acquittal and a 62% chance of conviction with an expected sentence of 4.2 years. Expected value of going to trial: 2.6 years. Going to trial is statistically better — but only if you strengthen argument X first."

**Output format:** Side-by-side comparison card with probability bars, expected sentence ranges, and a clear strategic recommendation.

**Plan availability:** Solo, Firm, Enterprise.

### 10.3 Feature: Juror Selection Intelligence (Voir Dire Assistant)

**What it does:** Before voir dire (juror selection), the attorney uploads the jury pool questionnaires or demographic profiles. LexSim generates agent personas for each potential juror and runs a rapid mini-simulation to identify which jurors are likely to be hostile, neutral, or favorable — and crucially, which jurors are likely to lead deliberations.

**Why it matters:** Voir dire is currently done based on intuition, demographic assumptions, and whatever the attorney can read in a 5-minute juror interview. A hostile juror who becomes the de facto foreperson can single-handedly drive a conviction regardless of the evidence. Identifying and removing this person is worth more than any argument refinement.

**How it works technically:** Juror questionnaire responses are fed into the agent generation system. Each potential juror becomes an agent. A short (15-step) mini-simulation runs just the deliberation environment (no social media). The output shows each potential juror's predicted: initial stance (plaintiff/defendant lean), influence score (how much they move other agents), persuasibility (how much their stance can be moved), and key sensitivity triggers (which types of arguments shift their position). Attorneys can filter by all these dimensions and export a ranked list of challenge recommendations.

**Output format:** Table of juror profiles with predicted stance, influence score, and recommended challenge/keep action. Drill down on any juror to see full simulated behavior.

**Plan availability:** Firm, Enterprise. (Computationally lighter mini-simulation, included in Firm plan.)

### 10.4 Feature: Argument Weakness Finder

**What it does:** The attorney uploads their current argument outline or brief. LexSim identifies which specific arguments will face the strongest resistance from a simulated jury and ranks all arguments from most to least effective.

**Why it matters:** Attorneys often discover in the middle of a trial that an argument they believed was powerful is actually backfiring — the jury is visibly hostile. By then, it is too late to adapt. The Argument Weakness Finder identifies these landmines before the attorney steps into the courtroom.

**How it works technically:** The Legal NER pipeline extracts all distinct legal arguments from the uploaded document. Each argument is treated as an OASIS environment event introduced at a specific simulation step. Agent reactions to each argument are measured: stance updates toward hostile, neutral, or favorable positions. For each argument, we calculate: resistance score (% agents who became more hostile), persuasion score (% agents who became more favorable), and net impact score. Arguments with high resistance scores are flagged as weaknesses.

**Output format:** Ranked list of arguments with resistance/persuasion percentages, the demographic segments most resistant, and specific recommended modifications to each weak argument. Each recommendation is grounded in specific agent behavior from the simulation ("Jurors with professional backgrounds consistently reacted negatively to argument X because it implied the victim had partial responsibility — consider reframing to avoid this inference.")

**Plan availability:** Solo, Firm, Enterprise.

### 10.5 Feature: Expert Witness Credibility Simulator

**What it does:** The attorney plans to call an expert witness. LexSim simulates how jurors will respond to the expert's background, methodology, and testimony style — before the attorney commits to calling them at trial.

**Why it matters:** Expert witnesses are expensive ($5,000–$50,000 for forensic experts) and their testimony can backfire badly if the jury finds them arrogant, confusing, or partisan. Discovering this before the trial rather than during it saves money and wins cases.

**How it works technically:** The attorney inputs the expert witness profile: credentials, methodology, past testimony history, communication style. A set of juror agents interacts with a simulated version of the expert's testimony (provided by the attorney as a transcript or summary). Agent reactions measure: credibility score (do agents find the expert believable?), comprehension score (do agents understand the testimony?), bias detection (do agents perceive the expert as advocate rather than neutral expert?), and cross-examination vulnerability (which lines of cross-examination are most likely to damage credibility?). The output helps attorneys: (a) choose between multiple potential expert witnesses, (b) coach the selected expert on their presentation weaknesses, (c) prepare for the most effective cross-examination approaches the opposing counsel will likely use.

**Output format:** Expert credibility scorecard with dimension breakdowns and specific coaching recommendations.

**Plan availability:** Firm, Enterprise.

### 10.6 Feature: Opening Statement Tester

**What it does:** The attorney uploads or types their planned opening statement. LexSim runs a jury simulation where the opening statement is the first environmental event, and measures how the initial jury composition responds — specifically, how many jurors' initial stances shift toward the defense.

**Why it matters:** The opening statement sets the narrative frame for the entire trial. Research shows that jurors who form a strong initial impression during the opening are much harder to move later. Testing and optimizing the opening statement before trial is one of the highest-leverage activities in trial preparation.

**How it works technically:** The opening statement text is segmented into themes and arguments. Each theme is introduced as a sequential OASIS event. Agent reactions to each theme are tracked in real time. The simulation identifies: (a) which themes in the opening most effectively shifted juror stances toward the defense, (b) which themes were ignored or produced hostility, (c) the optimal ordering of themes for maximum first-impression impact, (d) which demographic groups responded best/worst to specific themes.

**Output format:** Opening statement heat map (color-coded by agent response strength per segment), theme-by-theme effectiveness ranking, and a revised structure recommendation.

**Plan availability:** Firm, Enterprise.

### 10.7 Feature: Closing Argument Optimizer

**What it does:** Functions the same way as the Opening Statement Tester but specifically modeled for closing arguments — where the jury has already absorbed all trial evidence. The simulation has the full case evidence context, so agent responses to the closing reflect the evolved state of their opinions after a full trial.

**Why it matters:** Closing arguments are the last chance to move undecided jurors. Most attorneys write their closing before they see how the jury responded to trial testimony. LexSim lets attorneys write the closing *informed by* how simulated jurors responded to every piece of evidence and testimony, not before.

**How it works technically:** Requires the full simulation to be run first (with all evidence and testimony events included). The closing argument test is run as a final simulation module that activates the jury's post-evidence opinion states and then introduces the closing argument themes.

**Plan availability:** Firm, Enterprise.

### 10.8 Feature: Witness Preparation Intelligence

**What it does:** Simulates how opposing counsel might cross-examine a witness and identifies the questions and sequences most likely to damage their credibility. Provides a witness preparation brief.

**Why it matters:** Surprise cross-examination destroys witnesses and trials. Preparing a witness for the most dangerous lines of cross-examination is standard practice in BigLaw — and completely unavailable to most criminal defense attorneys.

**How it works technically:** The opposing counsel agent (generated from opposing firm profile or case type archetype) runs a cross-examination simulation against the witness profile. The agent selects the most damaging lines of attack based on the case facts and witness background. Output is a ranked list of expected cross-examination questions and recommended witness preparation responses.

**Plan availability:** Firm, Enterprise.

---

## 11. Corporate Legal Departments — All Features in Full Detail

### 11.1 Segment Overview

Corporate Legal Departments face a fundamentally different challenge from law firms: they are not primarily trying to win cases — they are trying to manage legal risk across the entire organization while minimizing cost. A General Counsel's primary deliverable is a board-level risk assessment, not a trial victory.

LexSim for Corporate Legal is designed around this reality. Every feature produces output that a General Counsel can share with the board, the CFO, or the CEO — in clear, non-technical language, with quantified risk levels and dollar-denominated recommendations.

### 11.2 Feature: Public Perception Risk Simulator

**What it does:** In parallel with the courtroom simulation, LexSim runs a separate simulation of how journalists, social media users, and the general public will respond to the case becoming public — including how the media narrative will evolve over the course of the litigation.

**Why it matters:** Corporations do not only lose in court — they lose in the press. A product liability case that a company is 80% likely to win at trial may nonetheless destroy their brand if the media frames it as "company knew and hid the risk." This dual risk (legal + reputational) is what keeps GCs awake at night. No existing tool measures both simultaneously. LexSim is the only one.

**How it works technically:** The PR Module adds three additional agent populations to the simulation:

*Journalist Agents (15–20):* Each represents a different media category (legal beat reporter, general business press, tabloid/sensationalist, industry trade publication, legal analyst blogger). Each journalist agent monitors the courtroom simulation for newsworthy events (new evidence disclosed, witness testimony, adverse rulings) and generates news coverage in their editorial style. Journalist behavior is modeled on: publication type bias, editorial agenda, audience demographics, sensationalism tendency.

*Social Media Amplifier Agents (200–500):* Represent the general public on platforms like Twitter/X. They react to journalist agent output — sharing, commenting, amplifying or ignoring different news frames. These agents create the viral dynamics of public opinion.

*Brand Sentiment Tracking:* A separate tracking layer monitors mentions of the company/defendant across all agent interactions and calculates a brand sentiment score (0–100) at each simulation step. This produces the PR Trajectory: a timeline of how brand sentiment evolves from case filing through verdict.

**Output format:** PR Risk Score (0–100, where 80+ indicates serious reputational risk regardless of verdict), Brand Sentiment Timeline visualization, top 3 narrative frames most likely to emerge, and recommended proactive PR response strategies.

**Plan availability:** Enterprise only (computationally intensive; adds significant agent count).

### 11.3 Feature: Regulatory Investigation Simulator

**What it does:** Simulates how a regulatory investigation by bodies like the SEC (US), CCI (India), FCA (UK), or SEBI (India) will evolve — and how different cooperation strategies (full cooperation, limited cooperation, contest everything) affect the outcome.

**Why it matters:** Regulatory investigations are a distinct legal category from civil litigation. The decision of whether to cooperate proactively or contest regulatory charges is enormously consequential and involves complex game theory: cooperating reduces fines but may create admissions that fuel parallel civil litigation; contesting may preserve the civil position but triggers longer investigation timelines and larger penalties. Currently this decision is made entirely on attorney experience and regulatory relationships.

**How it works technically:** The regulatory investigation module adds regulator agent personas: a lead investigator agent, a regulatory enforcement committee agent, and (for public company investigations) an SEC/SEBI press release agent. These agents evaluate the company's cooperation strategy and respond according to the regulatory agency's known enforcement philosophy (modeled from public enforcement precedents in each jurisdiction). Multiple cooperation strategy scenarios can be run back-to-back and compared side-by-side.

**Output format:** Strategy comparison matrix: Cooperation Level × Expected Outcome (fine amount, investigation duration, enforcement action probability, parallel civil litigation risk). Includes a recommended strategy based on the company's specific risk profile.

**Plan availability:** Enterprise only.

### 11.4 Feature: Opposing Counsel Strategy Predictor

**What it does:** Given the opposing law firm's known case history and the case facts, LexSim predicts what arguments they will lead with, what motions they will file, what their settlement floor is likely to be, and which witnesses they are likely to focus on.

**Why it matters:** BigLaw litigation teams spend thousands of hours researching opposing counsel. A solo GC at a mid-size company with one external firm doesn't have those resources. LexSim democratizes opposition research by automating the analysis of public case records.

**How it works technically:** The opposing counsel agent is built from a database of publicly available case filings, verdicts, and settlements associated with the opposing firm and specific attorneys named. If the opposing firm is a known national firm, the system has pre-built persona templates with real behavioral parameters. The opposing counsel agent is then run in a litigation strategy simulation (separate from the jury simulation) and observed across multiple scenario runs. Key output: their most-likely motion filing sequence, their likely opening argument themes, their historical settlement behavior (do they typically push to trial or settle mid-discovery?), and their most effective tactics from past similar cases.

**Output format:** Opposing Counsel Profile card with predicted strategy timeline, settlement behavior analysis, and recommended counter-strategy for each predicted move.

**Plan availability:** Firm, Enterprise.

### 11.5 Feature: Multi-Jurisdiction Scenario Planner

**What it does:** For multinational corporations facing a dispute that could potentially be litigated in multiple jurisdictions (US federal, UK High Court, Singapore International Arbitration, India commercial court), LexSim runs parallel simulations for each jurisdiction and outputs a comparison of expected outcomes.

**Why it matters:** Forum selection is one of the highest-leverage early decisions in international commercial litigation. The choice of where to fight can determine the outcome. Corporations with globally-traded supply contracts, IP portfolios, or multinational operations routinely face this choice and currently have to rely on local counsel opinions from each jurisdiction — expensive, time-consuming, and hard to compare apples-to-apples.

**How it works technically:** Parallel simulation runs, each initialized with jurisdiction-specific agent configurations: US federal court (12-person jury + district judge), UK High Court (single judge, no jury), Singapore SIAC (3-arbitrator panel), India commercial court (single judge). The same case facts are used for all runs, with jurisdiction-specific legal standards applied (different evidence admissibility rules, different damages calculation methods, different legal doctrines). The ReportAgent synthesizes cross-jurisdiction output into a comparative analysis.

**Output format:** Side-by-side comparison table: Jurisdiction × Expected Outcome (win probability, damages exposure, timeline, cost). Recommendation: which jurisdiction gives the defendant the best combination of likely outcome and process characteristics.

**Plan availability:** Enterprise only.

### 11.6 Feature: Appeal Outcome Simulator

**What it does:** After an adverse first-instance verdict, simulates the appeal — with different judicial panel compositions, different argument strategies, and the modified evidence base that emerges after a full trial.

**Why it matters:** The decision to appeal is consequential in multiple ways: it costs money, it delays resolution, it keeps the company in continued PR exposure, and it may or may not change the outcome. Currently this decision is made with limited ability to model the actual probability of reversal.

**How it works technically:** The appeal simulation uses a different agent configuration from the trial simulation: instead of jurors, the primary agents are appellate judge panel members (3–5 judges depending on the appellate court). Appellate judges have different behavioral parameters than trial jurors — they are legally trained, focused on points of law rather than facts, and bound by specific appellate standards of review (de novo, clearly erroneous, abuse of discretion). The simulation evaluates the specific grounds for appeal identified by counsel and models how the appellate panel responds to each ground.

**Output format:** Appeal probability breakdown by ground (e.g., "Evidentiary error — 65% chance of reversal; Jury instruction challenge — 22% chance; Damages challenge — 45% chance"). Overall reversal probability and recommended grounds to pursue vs. abandon.

**Plan availability:** Firm, Enterprise.

### 11.7 Feature: Settlement Negotiation Leverage Report

**What it does:** Before entering mediation or direct settlement negotiations, generates a comprehensive briefing on negotiation leverage: your strongest arguments, your opponent's likely walk-away number, the settlement range most likely to close, and the arguments that will most effectively frame your position in mediation.

**Why it matters:** Settlement negotiations are one of the least data-supported activities in corporate legal practice. Both sides come to mediation with anchor numbers derived from intuition and posturing. LexSim gives the corporate legal team a data-backed anchor derived from simulation.

**How it works technically:** The simulation runs a three-party scenario: plaintiff agent, defendant agent, and mediator agent. The plaintiff and defendant agents are given realistic mandates (plaintiff wants $5M+, defendant has authority to $1.5M). The mediator agent uses standard facilitation techniques. The simulation models the negotiation dance — opening demands, counteroffers, reality-testing — and identifies the settlement zone (ZOPA: Zone of Possible Agreement) most likely to produce a signed deal. It also identifies which plaintiff arguments the defendant should address proactively to move the plaintiff's anchor number down.

**Output format:** Settlement Range Analysis (predicted ZOPA), Opening Position Recommendation, Top 3 Arguments to Concede vs. Hold Firm On, Expected Mediation Timeline.

**Plan availability:** Firm, Enterprise.

### 11.8 Feature: Board-Level Risk Report

**What it does:** Generates a one-to-two page executive summary of all simulation findings in completely non-technical language, formatted for presentation to a corporate board, audit committee, or C-suite.

**Why it matters:** The General Counsel's most important audience is not the litigation team — it is the board. Legal risk quantification in board-reportable format is a major gap in current legal tools. Most tools produce legal-professional output that the GC then has to manually translate into board language. LexSim automates this translation.

**How it works technically:** The ReportAgent is given a specialized prompt for the board-level output mode. It receives all simulation data and generates: an executive summary paragraph, a risk level assessment (Low / Medium / High / Critical), a key findings bullet list (3–5 items, no legal jargon), a recommended board-level decision, and a financial exposure summary. The output is formatted for direct insertion into a board deck (single slide format with supporting page).

**Output format:** PDF export formatted as a board slide + supporting page. All numbers in dollar terms. Risk level displayed prominently. Actionable recommendation clear and unambiguous.

**Plan availability:** Firm, Enterprise (for own use); Enterprise only for white-label to board.

---

## 12. Insurance Companies — All Features in Full Detail

### 12.1 Segment Overview

Insurance companies are the highest-value customer segment in LexSim. They manage thousands of liability claims simultaneously, each requiring a settle-vs-fight decision. The economic stakes per decision range from $50,000 to $50,000,000+. Even a 10% improvement in decision accuracy across a portfolio of 1,000 annual claims can represent $10M–$100M in improved outcomes.

Insurance companies have enterprise procurement processes, defined technology budgets (within claims operations departments), and are accustomed to paying for software that delivers measurable ROI. The product-market fit signal is the strongest of any segment.

### 12.2 Feature: Batch Case Simulation Engine

**What it does:** The core feature for insurance companies. Upload an entire claims portfolio (via CSV or API) and receive simulation results for every case overnight. Each case gets an individual verdict probability, settlement recommendation, and exposure estimate.

**Why it matters:** Individual case-by-case simulation is not how insurance companies work. They manage portfolios of hundreds to thousands of active litigation claims. A tool that processes one case at a time is a research instrument, not an operational tool. Batch processing is what turns LexSim from "interesting demo" to "production deployment."

**How it works technically:**

*Upload methods:* (a) CSV upload via the web UI with a defined column schema (claim_id, description, charge_type, jurisdiction, claimant_info, existing_settlement_offer, current_reserve), (b) REST API with JSON payload for direct integration with claims management systems, (c) Native webhook connector for Guidewire ClaimCenter (pull claim data directly from Guidewire — no CSV export needed).

*Batch processing pipeline:* Each claim in the batch is parsed and queued as an individual simulation job in SQS. Simulation workers process the queue in parallel (at our maximum worker scaling, we can process ~50 claims/hour per worker, with auto-scaling handling burst demand). The batch job tracks progress in PostgreSQL (claims processed / total). Users can monitor progress in real time on the batch dashboard.

*Batch optimization:* For claims with similar characteristics (same claim type, same jurisdiction, similar damage ranges), we use a "simulation template" approach: run one full simulation for the archetype, then use statistical variation modeling to generate results for the similar cases at 80% reduced compute cost. This is disclosed to users as "Template Mode" and is optional (users can require full simulation for all claims if preferred).

*Overnight batch scheduling:* Enterprise customers can schedule batch jobs to run overnight (8pm–6am) when simulation worker capacity is dedicated to their batch. Morning report ready before the claims team arrives. This is marketed as "Morning Intelligence Briefing."

**Output format:** Downloadable batch report in Excel format with one row per claim: Claim ID, Verdict Probability, Recommended Action (SETTLE / FIGHT / UNCERTAIN), Settlement Range (Low/Median/High), Risk Level (Low/Medium/High/Critical), Top Argument Weakness. Can be filtered, sorted, and exported. Also available as a push to Guidewire (update claim record with simulation outputs).

**Plan availability:** Enterprise only (computational scale required).

### 12.3 Feature: Settle vs. Fight Calculator with Dollar Estimates

**What it does:** For each simulated claim (or batch), produces a clear economic comparison: expected value of settling now vs. expected value of fighting at trial. The output is a specific recommended action with dollar justification.

**Why it matters:** Claims adjusters face this decision every day and are typically operating with imprecise tools — internal guidelines based on case type, rule-of-thumb settlement ratios, experienced judgment. LexSim replaces the rule of thumb with simulation-backed expected value calculation.

**How it works technically:**

The calculator takes the simulation verdict probability and combines it with:
- Existing settlement offer (from claim data)
- Jurisdiction-specific damages distribution (from our historical damages database)
- Litigation cost estimate (configurable per organization based on their actual outside counsel rates)
- Nuisance value floor (the minimum cost to defend even a winning case, including management time and outside counsel fees)

Expected Value Calculation:
```
E(Settle) = Settlement Offer Amount
E(Fight) = P(Win) × Nuisance Cost + P(Lose) × (Expected Damages + Litigation Cost)
```

Where P(Win) and P(Lose) come from the verdict probability simulation, and Expected Damages come from the damages simulation (a separate OASIS module where financial analyst agents debate the likely damages award given the evidence and jurisdiction).

If E(Settle) < E(Fight), recommendation is SETTLE. If E(Fight) × 0.8 < E(Settle) (fight is clearly better), recommendation is FIGHT. If the comparison is within 20% margin, recommendation is UNCERTAIN (additional discovery recommended before deciding).

**Output format:** Side-by-side comparison card (clean visual, suitable for claim file documentation). All numbers in dollar terms. Recommendation in large, bold text. Exportable as PDF for claim file attachment.

**Plan availability:** Enterprise only.

### 12.4 Feature: Jury Demographics and Risk Profile by Jurisdiction

**What it does:** For claims in specific geographic jurisdictions, provides a pre-built jury risk profile: how plaintiff-favorable are juries in this venue, what types of arguments and plaintiff characteristics most inflame local juries, and what the venue's historical damages awards look like.

**Why it matters:** "Venue risk" is a well-known concept in insurance litigation management — some jurisdictions (the "nuclear verdict" jurisdictions like Philadelphia, Chicago, South Florida) produce massive plaintiff verdicts that bear little relationship to the underlying facts. This venue risk is currently assessed by claims teams based on memory and crude historical averages. LexSim quantifies it.

**How it works technically:** We maintain a Venue Risk Database built from: publicly available verdict data, our own simulation calibration data (we run simulations for standard case types in each venue and compare to actual verdict outcomes), and jurisdiction-specific demographic data from US Census and voter registration records. This database is updated quarterly.

For any claim, the user sees: Venue Plaintiff Score (0–100, where 80+ indicates a "plaintiff friendly" or "nuclear verdict" jurisdiction), Historical Average Damages (by case type), Recommended Reserve Adjustment Factor (multiply standard reserve by 1.4× in high-risk venues), and Top 3 Local Jury Sensitivities (e.g., "Philadelphia personal injury juries respond very negatively to large corporation defendants who appear to prioritize profit over safety — any evidence of internal communications about cost will be extremely damaging").

**Output format:** Venue Risk Profile card integrated into the claim simulation report. Includes a US map heat visualization showing venue risk scores for all major trial venues.

**Plan availability:** Enterprise only.

### 12.5 Feature: Mass Tort Portfolio Modeling

**What it does:** For mass tort situations (pharmaceutical liability, product recall, environmental contamination) where many similar claims arise from the same underlying event, run a single representative simulation and apply statistical modeling to project outcomes across the entire portfolio.

**Why it matters:** Mass tort situations represent the most extreme exposure for insurers. A pharmaceutical company with 5,000 similar product liability claims faces a fundamentally different actuarial challenge than 5,000 independent liability claims. The correlation structure matters: if the evidence in one case is found to be particularly damaging, all 5,000 cases shift. Mass tort portfolio modeling lets insurers understand and quantify this correlation risk.

**How it works technically:** The attorney/adjuster selects a "representative claim" and runs a full simulation. They then define the claim population parameters: total count, variation in injury severity, variation in plaintiff characteristics. The mass tort modeling engine applies Monte Carlo simulation (1,000 iterations) to the verdict probability distribution, varying the individual claim characteristics across their defined ranges. Output is a distribution of aggregate portfolio loss, not just a point estimate.

**Output format:** Portfolio Loss Distribution chart (histogram of total loss across 1,000 Monte Carlo scenarios). Key statistics: Expected Loss, 95th percentile loss (VaR), Conditional VaR (average loss in worst 5% of scenarios), Tail scenario narrative (what would have to happen for the worst-case scenario to materialize). All numbers formatted for actuarial/reserving reporting.

**Plan availability:** Enterprise only.

### 12.6 Feature: Guidewire ClaimCenter Native Integration

**What it does:** A bidirectional integration with Guidewire ClaimCenter — the dominant claims management system in the US insurance industry. LexSim can pull claim data directly from ClaimCenter and push simulation results back as claim notes and reserve recommendations.

**Why it matters:** Without a Guidewire integration, using LexSim requires claims adjusters to manually export claim data to CSV, upload it to LexSim, receive results, and manually update claim records. This workflow friction is the #1 reason enterprise tools fail to achieve adoption. The Guidewire integration eliminates all friction and makes LexSim part of the natural claim handling workflow.

**How it works technically:** Guidewire ClaimCenter has a published REST API (ClaimCenter API). We build an authorized integration plugin that:
- Subscribes to a ClaimCenter webhook for new claims meeting defined criteria (e.g., liability claims above $50k reserve, all bodily injury claims)
- On webhook trigger, pulls the relevant claim data fields via the ClaimCenter API
- Submits a simulation job to LexSim's API
- On simulation completion, pushes a structured note to the ClaimCenter claim record with the verdict probability, recommendation, and settlement range
- Updates the claim reserve field with the LexSim-recommended adjusted reserve (requires claims handler approval before updating — no automatic reserve changes)

**Setup requirements:** Guidewire system administrator installs the LexSim plugin from the Guidewire Marketplace (we submit for marketplace listing as part of enterprise launch). Configuration takes 2–4 hours.

**Plan availability:** Enterprise only. Implementation project fee: $10,000–$25,000 for custom configuration.

### 12.7 Feature: Reserve Adequacy Report

**What it does:** Generates an actuarial-style report analyzing whether the current reserves set for a claim or portfolio are adequate given the simulation-projected outcomes.

**Why it matters:** Under-reserving is a major financial risk for insurance companies. Over-reserving ties up capital unnecessarily and distorts reported profitability. Reserve accuracy is a regulatory and financial reporting requirement. Claims teams set reserves based on rule-of-thumb estimates and limited case analysis. LexSim enables reserve recommendations driven by simulation of the specific case evidence and jury dynamics.

**How it works technically:** For each simulated claim, LexSim compares:
- Current reserve (from claim data)
- LexSim-projected exposure: P(plaintiff verdict) × Expected Damages distribution

Where current reserve < LexSim projected 75th percentile exposure, the claim is flagged as "potentially under-reserved" with a recommended reserve adjustment. The reserve adequacy report aggregates all claims in a portfolio and calculates: total current reserves, total LexSim-recommended reserves, aggregate reserve gap (or surplus), and the 5 claims most urgently needing reserve review.

**Output format:** PDF report formatted for CFO/Chief Actuary presentation. Portfolio summary + individual claim table. Color-coded adequacy indicators. Exportable to Excel for actuarial model integration.

**Plan availability:** Enterprise only.

---

## 13. Shared Core Features — All Features in Full Detail

These features are available across all customer segments (with some plan restrictions) and form the foundational product experience.

### 13.1 Feature: Case Document Upload and Processing

**What it does:** Accepts uploaded legal documents in PDF, DOCX, or plain text format and processes them into the knowledge graph that powers the simulation.

**Supported document types and their processing:**
- **Complaint/Petition:** Extracts cause of action, parties, damages claims, jurisdiction
- **Brief/Motion:** Extracts legal arguments, cited precedents, evidence referenced
- **Deposition:** Extracts witness testimony, key admissions, timeline of events
- **Evidence Summary:** Extracts physical evidence, expert opinions, documents referenced
- **Policy Document (insurance):** Extracts coverage terms, exclusions, limit amounts
- **Expert Report:** Extracts expert's opinions, methodology, credentials

**Processing quality indicators:** After processing, users see a "Processing Quality Score" (0–100) indicating how much information the system was able to extract. Low scores (below 60) prompt the user to upload additional supporting documents. This prevents simulations from running on insufficient information and producing low-confidence outputs.

**Plan availability:** All plans. File size limits: Solo (10MB/document, 3 documents per simulation), Firm (25MB, 10 documents), Enterprise (100MB, unlimited documents).

### 13.2 Feature: God's Eye Variable Injection

**What it does:** Allows the user to inject a new fact, event, or variable into a running simulation mid-way through, and observe how the agent population responds and how verdict probability shifts.

**Variable types and their effects:**

- **New Evidence:** "A previously unknown internal memo is discovered showing the defendant knew about the defect." — Updates the knowledge graph with the new evidence node, forces all agents with legal knowledge to update their memories, and triggers an information diffusion cascade through the agent population (not all agents learn simultaneously — information spreads realistically).
- **Witness Change:** "The plaintiff's key expert witness has been discredited by a prior false testimony conviction." — Modifies the expert witness agent's credibility parameters. All juror agents who interacted with this expert during simulation re-evaluate their positions.
- **Judicial Ruling:** "The judge rules that evidence of prior similar incidents is inadmissible." — Removes the specified evidence from the knowledge graph accessible to juror agents. Simulates the real-world impact of an in limine ruling.
- **External Event:** "The defendant company issues a public statement apologizing for the harm caused." — Introduces a sentiment event in both the courtroom and social media environments. Models real-world scenarios where corporate communications influence jury perception.
- **Settlement Offer Change:** "Defendant increases settlement offer from $1M to $2.5M." — Affects negotiation dynamics in settlement simulation scenarios.

**Impact measurement:** After each variable injection, LexSim tracks the change in verdict probability over the subsequent simulation steps and calculates the "injection impact delta" — how much the variable moved the outcome. This lets users understand which external developments matter most to their case.

**Plan availability:** All plans. Variable injection count limits: Solo (2 per simulation), Firm (10 per simulation), Enterprise (unlimited).

### 13.3 Feature: Agent Chat Interface

**What it does:** After a simulation completes, allows users to have a direct text conversation with any individual agent — asking them about their reasoning, their reaction to specific arguments, or what evidence would change their mind. Also enables conversation with the ReportAgent for deeper analysis questions.

**Why it matters:** A verdict probability score tells you the outcome. The agent chat tells you the *why* — which is what lawyers need to change their strategy. "Juror 7, you voted for the plaintiff — what specific argument convinced you?" "What would the defendant have to prove to change your vote?" These conversations with simulated humans produce the qualitative insights that make the quantitative scores actionable.

**Agent personas in chat:** Each agent maintains full coherence in the chat — their responses are informed by their entire simulation history, personality profile, and the case facts as they understand them. They do not have access to information from outside their persona's knowledge (a juror agent cannot know legal precedents that a trained attorney would know, unless they have a legal background in their persona). This coherence makes the conversations genuinely informative rather than hallucinated.

**ReportAgent chat:** The ReportAgent has access to all simulation data and can answer analytical questions: "Which 3 changes to our argument structure would have the biggest impact on verdict probability?" / "What is the specific reason the jury split on count 2 but not count 1?" / "If we remove argument X entirely, does our verdict probability improve?" The ReportAgent can run mini-analyses on the simulation data in response to questions.

**Plan availability:** Solo (chat with up to 5 agents), Firm (unlimited agent chat, ReportAgent included), Enterprise (all the above + unlimited ReportAgent queries).

### 13.4 Feature: Simulation History and Version Control

**What it does:** Saves every simulation run with full metadata, and allows users to compare runs against each other — tracking how verdict probability changes as arguments are refined over time.

**Why it matters:** A simulation at the start of case preparation (when only the complaint is available) will give a different result from a simulation run after depositions are complete. Tracking these changes over time builds a strategic decision audit trail and shows which argument improvements are actually moving the needle.

**Version comparison view:** Side-by-side comparison of any two simulation runs for the same case: verdict probability comparison, argument weakness change (which weaknesses improved, which worsened), PR risk score change, and strategic recommendation changes. The delta view makes progress visible and validates that preparation work is having the intended effect.

**Plan availability:** Solo (last 5 simulations stored), Firm (unlimited history, comparison available), Enterprise (unlimited history, comparison, full audit trail export for compliance).

### 13.5 Feature: PDF Export — Presentation-Grade Format

**What it does:** Generates a branded, professionally formatted PDF report that can be shared with clients, presented to boards, attached to claim files, or submitted to external stakeholders.

**Report sections:**
- Executive summary (1 page, non-technical language)
- Verdict Probability with confidence interval visualization
- Argument Weakness Analysis (ranked list with explanations)
- Swing Juror Profile Analysis
- PR Risk Assessment (if module enabled)
- Settlement Recommendation with dollar analysis
- Strategic Recommendations (numbered, actionable)
- Methodology Disclosure (how the simulation works, appropriate limitations disclaimer)
- Appendix: Agent Population Demographics

**Customization:** Enterprise customers can upload their firm or company logo for inclusion in the report header. White-label customers get full brand replacement (firm name, colors, logo throughout).

**Disclaimer language:** All PDF reports include a standard disclaimer: "This report is generated by AI simulation for strategic planning purposes only. It does not constitute legal advice and does not predict actual case outcomes. All strategic decisions should be made in consultation with qualified legal counsel." This disclaimer is required, non-removable, and protects both LexSim and our customers from misuse.

**Plan availability:** All plans (basic format), Firm/Enterprise (customized format with branding).

### 13.6 Feature: Team Collaboration and Multi-User Access

**What it does:** Allows multiple users within an organization to access the same cases, simulations, and reports, with role-based access control determining what each user can do.

**Role-based permissions detail:**

| Permission | Owner | Admin | Attorney | Analyst | Client View |
|-----------|-------|-------|----------|---------|-------------|
| Create/edit cases | ✓ | ✓ | ✓ | ✗ | ✗ |
| Upload documents | ✓ | ✓ | ✓ | ✗ | ✗ |
| Run simulations | ✓ | ✓ | ✓ | ✗ | ✗ |
| View reports | ✓ | ✓ | ✓ | ✓ | Specific only |
| Inject variables | ✓ | ✓ | ✓ | ✗ | ✗ |
| Share reports | ✓ | ✓ | ✓ | ✗ | ✗ |
| Manage users | ✓ | ✓ | ✗ | ✗ | ✗ |
| Billing | ✓ | ✗ | ✗ | ✗ | ✗ |

**Comment threads:** Users can add comments directly to simulation reports — annotating specific findings, assigning follow-up actions to team members, and building a shared strategic record. Comments are preserved in the audit trail.

**@-mentions and notifications:** Attorneys can @-mention colleagues in comments. Tagged users receive email notifications. Useful for: senior partner review of simulation before client presentation, claims supervisor sign-off on settlement recommendation, GC review of board report before submission.

**Plan availability:** Solo (single user only), Firm (up to 10 users, 3 roles), Enterprise (unlimited users, all roles including Client View, SSO integration).

### 13.7 Feature: White-Label Mode

**What it does:** Allows Enterprise customers (primarily large law firms) to offer LexSim to their own clients under the firm's brand — completely replacing all LexSim branding with the firm's visual identity.

**White-label elements replaced:**
- Product name (clients see "Smith & Partners Litigation Intelligence" not "LexSim")
- Logo throughout the application
- Color scheme and typography
- PDF report header and footer branding
- Email notifications (sent from firm's domain)
- Report URL (reports accessible at app.smithpartners.com not app.lexsim.ai)

**Business model for law firms:** Law firms using white-label can charge their clients for simulation access as a premium service (e.g., $500/simulation as a disbursement on the client's invoice, while the firm pays us $50–150/simulation through the Enterprise plan). This creates a revenue stream for the firm and an adoption incentive — they're paying for LexSim while making margin on it.

**Technical implementation:** White-label is implemented via a tenant configuration system: each white-label tenant has a custom domain (configured via CNAME), a custom theme (color/logo uploaded in the admin panel), and custom email templates. The core application is shared; only the presentation layer is customized.

**Plan availability:** Enterprise plan only. One-time white-label setup fee: $2,000. Included in Enterprise subscription. Up to 3 white-label domains per Enterprise account.

---

## 14. API Design

### 14.1 API Architecture

LexSim provides a REST API for Enterprise customers and integration partners. The API follows RESTful conventions with JSON request/response bodies.

**Base URL:** `https://api.lexsim.ai/v1`

**Authentication:** Bearer token (JWT). All requests require `Authorization: Bearer <token>` header. Tokens are obtained via the `/auth/token` endpoint using API key credentials.

**Rate limits:**
- Solo/Firm plans: 100 requests/minute
- Enterprise plans: 1,000 requests/minute
- Batch endpoints: not rate-limited, but queue depth limits apply

### 14.2 Core Endpoints

```
# Cases
POST   /cases                     Create a new case
GET    /cases                     List all cases for organization
GET    /cases/:id                 Get case details
PATCH  /cases/:id                 Update case
DELETE /cases/:id                 Archive case

# Documents
POST   /cases/:case_id/documents  Upload document (multipart/form-data)
GET    /cases/:case_id/documents  List documents for case
GET    /documents/:id/status      Check processing status

# Simulations
POST   /simulations               Create and queue a simulation
GET    /simulations               List all simulations
GET    /simulations/:id           Get simulation status and metadata
POST   /simulations/:id/inject    Inject a variable into running simulation
DELETE /simulations/:id           Cancel a queued simulation

# Reports
GET    /simulations/:id/report    Get structured report data (JSON)
GET    /simulations/:id/report/pdf Download PDF report
POST   /simulations/:id/share     Generate a shareable read-only link

# Batch (Insurance Enterprise)
POST   /batch/simulations         Submit a batch of cases (array of case configs)
GET    /batch/:batch_id/status    Check batch progress
GET    /batch/:batch_id/results   Download batch results (JSON or Excel)

# Webhooks
POST   /webhooks                  Register a webhook URL
GET    /webhooks                  List registered webhooks
DELETE /webhooks/:id              Unregister webhook

# Agents
GET    /simulations/:id/agents    List all agents in a completed simulation
POST   /simulations/:id/agents/:agent_id/chat  Chat with an agent
POST   /simulations/:id/report/chat             Chat with the ReportAgent
```

### 14.3 Webhook Events

For real-time integration, LexSim sends webhook events to registered URLs:

```json
{
  "event": "simulation.completed",
  "simulation_id": "uuid",
  "case_id": "uuid",
  "org_id": "uuid",
  "timestamp": "2026-04-03T14:32:00Z",
  "data": {
    "verdict_probability": {"plaintiff": 0.68, "defendant": 0.32},
    "settlement_recommendation": "SETTLE",
    "report_url": "https://api.lexsim.ai/v1/simulations/uuid/report"
  }
}
```

Event types: `simulation.queued`, `simulation.started`, `simulation.completed`, `simulation.failed`, `batch.completed`, `report.generated`, `variable.injected`.

---

## 15. DevOps & Infrastructure

### 15.1 CI/CD Pipeline

```
Developer pushes code to feature branch
    ↓
GitHub Actions CI pipeline:
├── Lint (ESLint + Prettier for TS, Ruff for Python)
├── Type check (tsc --noEmit)
├── Unit tests (Jest for TS, Pytest for Python)
├── Integration tests (test containers with real PostgreSQL + Redis)
├── Security scan (Snyk, Semgrep)
└── Docker build (fails fast if build breaks)
    ↓
Pull Request created → Code review required (1 approval minimum)
    ↓
Merge to main branch
    ↓
GitHub Actions CD pipeline:
├── Build and push Docker images to ECR
├── Run database migrations (Flyway)
├── Deploy to staging (ECS rolling update)
├── Run E2E tests against staging (Playwright)
└── If all pass: Deploy to production (ECS rolling update, 0 downtime)
    ↓
CloudWatch monitors deployment health
If error rate spikes → Automatic rollback to previous image
```

### 15.2 Environment Strategy

**Development:** Local Docker Compose setup. Developers run all services locally with docker-compose up. Uses LocalStack for AWS services (S3, SQS, Lambda). Real Neo4j and PostgreSQL in containers. No cloud costs for development.

**Staging:** Full AWS replica of production at reduced scale (smaller EC2 instances, single-AZ). Used for integration testing and pre-release verification. Costs approximately 30% of production infrastructure.

**Production:** Full high-availability deployment. Multi-AZ RDS, auto-scaling simulation workers, CloudFront CDN. Production data never accessed directly — all changes go through CI/CD pipeline.

### 15.3 Monitoring and Alerting

**Application Monitoring:** CloudWatch for AWS service metrics. Datadog APM (or open-source Grafana + Prometheus) for application-level metrics: simulation queue depth, average simulation time, API latency percentiles, error rates by endpoint.

**Key Metrics Tracked:**
- Simulation queue depth (alert if > 50 jobs waiting > 10 minutes)
- Simulation success rate (alert if < 95% success rate in 30-minute window)
- API p95 latency (alert if > 500ms)
- LLM API error rate (alert if > 2% of calls fail)
- Database connection pool utilization (alert if > 80%)

**Error Tracking:** Sentry for both Node.js and Python services. All unhandled exceptions captured with full context (request, user, organization). Slack alerts for new error types.

**Uptime Monitoring:** Pingdom or Better Uptime for external availability monitoring. PagerDuty on-call rotation for Severity 1 incidents (service down or data exposure risk).

**SLA targets:**
- API availability: 99.5% (allows 3.6 hours downtime/month)
- Simulation completion: p95 < 15 minutes for standard simulations
- Report generation: p95 < 5 minutes after simulation completes

---

## 16. Development Roadmap — Sprint by Sprint

All sprints are 2 weeks. Team size: 2 engineers.

### Sprint 1–2 (Weeks 1–4): Foundation
- Set up monorepo (Node.js API + Python simulation service)
- Terraform all AWS infrastructure (RDS, ElastiCache, SQS, S3, ECS)
- Basic authentication (email/password, JWT, org creation)
- Document upload → S3 storage
- Basic PDF text extraction pipeline (PyMuPDF)

### Sprint 3–4 (Weeks 5–8): Core Simulation
- MiroFish fork and legal document integration
- Legal NER with SpaCy (basic entity extraction)
- Knowledge graph construction in Neo4j
- Basic jury simulation running (200 agents, US generic jurisdiction)
- Verdict probability calculation (basic version)
- WebSocket progress streaming to frontend

### Sprint 5–6 (Weeks 9–12): Report and UX
- Argument weakness ranker algorithm
- ReportAgent integration (Claude Sonnet)
- Basic report dashboard UI (Next.js)
- PDF report generation (basic format)
- Argument weakness display with demographic breakdown

### Sprint 7–8 (Weeks 13–16): Beta Launch
- LLM Router implementation (Groq + Haiku + Sonnet)
- 5 US jurisdiction profiles built (SDNY, 9th Circuit, SDFL, NDCA, SDTX)
- Stripe billing integration (Solo and Firm plans)
- Multi-user team access (basic RBAC)
- Public beta launch → target 10 paying customers

### Sprint 9–10 (Weeks 17–20): God's Eye and Agent Chat
- Variable injection system (frontend + backend)
- Agent chat interface
- ReportAgent chat mode
- Simulation history and version comparison
- India jurisdiction mode (Delhi HC, Bombay HC, Supreme Court)
- India pricing and payment (Stripe + Razorpay for INR)

### Sprint 11–12 (Weeks 21–24): Corporate Module
- Public perception / PR simulation module
- Journalist and public opinion agents
- PR Risk Score calculation
- Board-level report format
- Opposing counsel strategy predictor
- Multi-jurisdiction parallel simulation (3 jurisdictions)

### Sprint 13–14 (Weeks 25–28): Insurance Module
- Batch processing pipeline (CSV upload)
- Settle vs. fight calculator with dollar estimates
- Venue risk database (top 50 US venues)
- Reserve adequacy report format
- Guidewire ClaimCenter integration (phase 1 — pull data via API)

### Sprint 15–16 (Weeks 29–32): Enterprise and Security
- SOC 2 Type II audit preparation (documentation, controls audit)
- SSO integration (SAML 2.0 — Okta, Azure AD)
- On-premise deployment documentation
- White-label configuration system
- REST API v1 with documentation
- Webhook system

### Sprint 17–18 (Weeks 33–36): Scale and Optimization
- Agent persona library (caching, pre-generation)
- LLM cost optimization (batching, context truncation, caching)
- Auto-scaling simulation worker configuration
- Mass tort portfolio modeling
- Guidewire integration (phase 2 — push simulation results back)

### Post-Sprint: Ongoing
- Monthly jurisdiction profile updates
- Quarterly accuracy benchmarking against real verdict data
- Enterprise custom integrations (Duck Creek, Legal Tracker, TeamConnect)
- Fine-tuned local LLM model for cost reduction
- Mobile app (React Native)

---

*This document is the authoritative product and system design specification for LexSim v1.0. It should be updated whenever significant architectural or feature decisions are made. Last updated: April 2026.*

---
**LexSim — Built on MiroFish. Built for the Courtroom. Built to Scale.**
