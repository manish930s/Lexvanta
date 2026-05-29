# LexSim — AI-Powered Legal Outcome Simulator
## Investor Pitch Deck

---

> **"We give lawyers, insurers, and corporations a rehearsal room for the future — powered by swarm intelligence, not guesswork."**

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [The Problem](#2-the-problem)
3. [The Solution](#3-the-solution)
4. [How It Works — Technology](#4-how-it-works--technology)
5. [Product Demo Walkthrough](#5-product-demo-walkthrough)
6. [Market Opportunity](#6-market-opportunity)
7. [Business Model & Pricing](#7-business-model--pricing)
8. [Competitive Landscape](#8-competitive-landscape)
9. [Go-To-Market Strategy](#9-go-to-market-strategy)
10. [Customer Segments & Pain Points](#10-customer-segments--pain-points)
11. [Traction & Validation](#11-traction--validation)
12. [Financial Projections](#12-financial-projections)
13. [Team](#13-team)
14. [The Ask](#14-the-ask)
15. [Appendix — Risk & Mitigation](#15-appendix--risk--mitigation)

---

## 1. Executive Summary

**Company Name:** LexSim (working title — Legal Simulation Intelligence Platform)

**One-Line Pitch:** LexSim is the world's first swarm-intelligence legal simulation platform — we spawn 1,000+ AI agents to predict how juries, judges, media, and the public will react to a case, before a single dollar is spent in court.

**What We Built:** A SaaS product built on top of MiroFish — the open-source AI prediction engine that went #1 on GitHub global trending in March 2026, secured $4.1M in 24 hours, and runs simulations with up to 1 million agents. We have wrapped it in a clean, enterprise-grade legal product with segment-specific features for Insurance Companies, Corporate Legal Departments, and Criminal Defense Firms.

**Why Now:**
- MiroFish reached #1 on GitHub trending March 2026 — first-mover window is open right now
- Every existing legal AI tool (Courtroom.ai, SyntheticJuror.ai) has raised less than $1M and runs only 12–20 agents. We scale to 1,000,000.
- Legal tech market is growing at 9.4% CAGR, projected to reach $63.5B by 2032
- Zero competitors are targeting Insurance Companies with batch portfolio simulation — the highest-LTV customer in the space
- Zero competitors have any India or Southeast Asia presence — our home market

**Funding Ask:** $500,000 seed round (pre-revenue, early product stage)

**Use of Funds:** 60% engineering, 20% GTM/sales, 10% legal & compliance, 10% operations

**Projected ARR at Month 18:** $900,000 (conservative) — $2.1M (optimistic)

---

## 2. The Problem

### 2.1 The $30,000 Question Every Lawyer Faces

Before any major trial, attorneys face a critical strategic question: *How will this jury actually respond to our arguments?*

The traditional answer is a **mock jury** — hire a consulting firm, recruit 12–24 real people, rent a conference room with one-way mirrors, run a fake trial, and observe. The process takes 3–6 weeks to organize and costs $30,000 to $100,000 per engagement. The biggest firms in the US (DecisionQuest, NJP, MAGNA) have been selling this service for 30+ years.

**This model has four catastrophic flaws:**

1. **Cost is prohibitive** — Only BigLaw cases justify a $50k mock trial. The vast majority of litigation in the world — including all of India, Southeast Asia, and SME law in the US — never gets pre-trial research at all. Lawyers go in blind.

2. **Speed is disqualifying** — A 3-week setup timeline means mock trial research often can't happen at all when cases move fast. In commercial litigation, discovery deadlines, injunction hearings, and settlement windows don't wait for focus group scheduling.

3. **You only get one run** — After spending $50,000 on a single mock trial, you have one data point. You cannot ask "what if we change this argument?" without spending another $50,000. Strategic iteration is impossible at that price point.

4. **You cannot test scenarios that haven't happened yet** — A mock trial is frozen in time. You cannot inject a new variable — a surprise witness, a new piece of evidence, an unexpected ruling — and see how the jury world recalibrates.

### 2.2 The Hidden Cost: Decisions Made Without Data

The deeper problem is not the cost of mock trials — it's the cost of decisions made without them.

- An insurance company settles a case for $2M because their adjuster *feels* the jury will side with the plaintiff — without simulation data to know that the evidence actually favors the defendant, where a fight would have cost $200k and won.
- A corporation fights a lawsuit to trial because their legal team is confident in their arguments — without simulation data showing that the public narrative around the case will destroy their brand mid-trial, even if they eventually win the verdict.
- A criminal defense attorney makes a plea deal because the client can't afford a $50k mock trial — without simulation data that might have shown a jury would have acquitted.

**These are not edge cases. These are the daily reality of legal decision-making at every level.**

### 2.3 The Indian and Asian Market: Completely Unserved

India has 1.5 million registered advocates. India's insurance industry manages over $150 billion in annual premiums. India's corporate sector faces millions of commercial disputes every year. And there is exactly zero AI-powered legal simulation infrastructure serving this market.

Every single AI legal tool — Courtroom.ai, SyntheticJuror.ai, Jury Analyst, DecisionQuest — is US-only, US-priced, and built around US courtroom conventions (12-person juries, voir dire, etc.).

India's legal system is different: judge-only trials for most civil and commercial matters, a different standard of evidence, different public opinion dynamics, entirely different socioeconomic demographics for judges and arbitrators. A US-trained jury model is not just suboptimal for India — it is completely inapplicable.

**The India-specific legal simulation market is completely wide open. Nobody is building for it. We are.**

---

## 3. The Solution

### 3.1 LexSim — What It Is

LexSim is an enterprise SaaS platform that wraps MiroFish's swarm-intelligence simulation engine in a legal-specific product. Users upload a case document — a brief, evidence summary, complaint, policy document, or argument draft — and the system:

1. Extracts all entities, relationships, and key facts using GraphRAG (graph-based retrieval-augmented generation)
2. Builds a knowledge graph of the case
3. Generates hundreds to thousands of AI agent personas — jurors, judges, opposing counsel, journalists, social media users — each with unique personality, background, memory, and behavioral logic
4. Runs the simulation on dual-platform environments (Twitter-like and Reddit-like social environments, plus a courtroom deliberation environment)
5. Delivers a structured prediction report: verdict probability, argument weaknesses, public opinion trajectory, and strategic recommendations
6. Enables deep interaction: chat with any agent, interrogate the ReportAgent, inject new variables mid-simulation via "God's Eye View"

### 3.2 Why MiroFish Changes Everything

MiroFish is not a chatbot. It is not a single LLM making a judgment call. It is a swarm intelligence engine where:

- **Agents have persistent memory** — They remember what happened earlier in the simulation and update their positions accordingly
- **Agents influence each other socially** — Opinion leaders form, coalitions emerge, herd behavior develops — exactly as in real human groups
- **Emergent behavior is the output** — No programmer told the agents what conclusion to reach. The conclusion emerges from 1,000 independent entities interacting with each other and with the case facts
- **Scale is unprecedented** — Powered by the OASIS engine from the CAMEL-AI research community, capable of up to 1 million simultaneous agents with 23 social action types

When Courtroom.ai simulates 12 AI jurors, they are asking 12 single LLM calls to vote. When we simulate 1,000 agents, we are running a social world. The difference is not quantitative — it is qualitative.

### 3.3 What Makes LexSim Uniquely Defensible

**Data network effects:** Every simulation run produces outcome data. Over time, we build a proprietary dataset of simulation-to-outcome correlations in specific jurisdictions. This improves model accuracy and becomes a moat no new entrant can replicate.

**First-mover in insurance segment:** No competitor is building for insurers. The moment we sign the first two or three insurance company contracts with Guidewire/Duck Creek integrations, we create switching costs that compound over time.

**India market leadership:** We will be the first and only legal simulation platform with India-specific judge profiles, High Court persona models, Indian socioeconomic demographic data, and Indian law firm partnerships. Once we own that market, no US competitor can unseat us — they don't have the cultural or legal data.

**Open-source core, proprietary wrapper:** MiroFish is open source and free. Our moat is not the engine — it is the legal domain data, the UX, the integrations, the jurisdiction-specific personas, and the enterprise-grade security layer. This is the same model Redis/Elastic used: open source engine, commercial product on top.

---

## 4. How It Works — Technology

### 4.1 The MiroFish Engine (Our Foundation)

MiroFish is a swarm-intelligence prediction engine built by Guo Hangjiang, a 20-year-old student at Beijing University of Posts and Telecommunications. It went #1 on GitHub global trending in March 2026 and received $4.1M investment in 24 hours from Shanda Group founder Chen Tianqiao.

The engine workflow:
- **Input:** Any document (news, policy draft, legal brief, financial report, novel)
- **Step 1 — Knowledge Graph Construction:** GraphRAG extracts entities, relationships, and memories from the seed document. Builds individual and collective agent memory at initialization.
- **Step 2 — Environment Setup:** Agent personas are generated with unique personalities, backgrounds, stances, social relationships, and behavioral logic. An environment configuration agent sets simulation rules.
- **Step 3 — Simulation:** Dual-platform parallel simulation (Twitter-like + Reddit-like). Agents post, reply, argue, form coalitions, change opinions. The OASIS engine handles up to 1 million agents with 23 social action types.
- **Step 4 — Report Generation:** A dedicated ReportAgent synthesizes all simulation outputs into a structured prediction report.
- **Step 5 — Deep Interaction:** Users can query any agent or the ReportAgent directly. Variables can be injected mid-simulation.

### 4.2 LexSim's Legal Layer on Top

What LexSim adds to MiroFish:

- **Legal-specific agent templates:** Juror personas calibrated by jurisdiction demographics, psychometric data, and case type. Judge personas modeled on court record analysis. Opposing counsel personas built from public case history.
- **Case document processing pipeline:** Specialized ingestion for legal documents (complaints, depositions, expert reports, evidence summaries, briefs). Legal entity extraction (parties, charges, damages, evidence).
- **Verdict probability scoring:** Post-simulation analytics that converts agent behavior into a structured probability score with confidence interval.
- **Argument weakness ranker:** Identifies which specific arguments generated the most agent resistance and ranks them by impact.
- **Social media / PR simulation module:** Parallel simulation of journalist agents, Twitter/X users, and public opinion agents — separate from but linked to the courtroom simulation.
- **Insurance-specific features:** Batch processing pipeline, settle-vs-fight calculator, reserve adequacy output, Guidewire/Duck Creek connectors.
- **Enterprise security layer:** SOC 2 Type II compliance architecture, zero data retention post-simulation, end-to-end encryption, on-premise deployment option.

---

## 5. Product Demo Walkthrough

*This section describes the user experience as it would be shown in a live investor demo.*

### Step 1: Case Upload (30 seconds)

The user lands on a clean dashboard. They click "New Simulation." They upload a PDF — in this demo, it's a product liability case brief: a pharmaceutical company being sued for side effects from a drug. They give the simulation a name and select "Civil Litigation — Corporate Defendant" as the case type.

### Step 2: Simulation Configuration (2 minutes)

The system pre-populates configuration based on the case type:
- Jurisdiction: US Federal — Southern District of New York
- Jury composition: 12 jurors + 4 alternates (1,200 total agents)
- Judge personality: Strict proceduralist (based on judge profile database)
- Opposing counsel: Aggressive plaintiff's attorney (user types the law firm name; system pulls their case history)
- Media agents: 15 journalist personas (legal beat reporters, general press)
- Social agents: 500 public opinion agents with NYC demographic distribution

The user can adjust any of these. They click "Run Simulation."

### Step 3: Simulation Runs (2–8 minutes depending on agent count)

A progress screen shows the simulation running. Animated feed shows agent activity: agents posting in the Twitter-like environment, deliberating in the courtroom environment, forming coalitions, changing opinions. This is the most powerful demo moment — watching a world think.

### Step 4: Report Delivered

The simulation completes. The dashboard shows:

**Verdict Summary Card:**
- Liability: 68% probability of plaintiff verdict (moderate-high risk)
- Damages if liable: $4.2M median, $11.8M at 90th percentile
- Recommendation: SETTLE — exposure too high relative to litigation cost

**Argument Weakness Report (Top 5):**
1. "The drug was extensively tested" — 74% of agents rejected this argument due to selective trial data framing
2. "FDA approval implies safety" — 61% of agents found this argument deflective and unpersuasive
3. "Plaintiff had pre-existing conditions" — 58% of agents viewed this as victim-blaming; backfired significantly
4. "Industry-standard dosage was followed" — 52% of agents found this insufficiently concrete
5. "Causation is not proven" — 44% of agents were persuaded; this is your strongest defense argument

**Public Opinion Risk Score: 78/100 (HIGH)**
The media simulation shows a significant risk of negative press coverage framing this as "corporation hiding drug dangers." Even a defense verdict may result in sustained brand damage.

**Strategic Recommendations:**
- Settle before discovery completes — discovery will expose internal communications agents found compelling for plaintiff
- If fighting, lead with causation-not-proven argument and eliminate the FDA-approval defense entirely
- Consider proactive PR response to manage the media simulation's predicted narrative

### Step 5: God's Eye Variable Injection (Live Demo Moment)

The presenter clicks "Inject Variable." A dialog appears: "New key witness has been deposed and supports the defendant's causation argument." They click Apply.

In real time, the dashboard updates:
- Liability probability drops from 68% to 51%
- Recommendation changes from SETTLE to UNCERTAIN — run discovery first
- Argument weakness #5 ("causation not proven") strengthens from 44% persuasion to 67%

The audience sees a living simulation world recalibrate in response to a new fact. No other product in the world shows this. This moment closes deals.

### Step 6: Agent Chat

The presenter clicks on "Juror #7 — Maria, 34, Registered Nurse, Queens NY." A chat interface opens. They type: "Maria, why did you initially vote for the plaintiff?" Maria responds in character, explaining her reasoning based on her nursing background and personal skepticism of pharmaceutical companies. The presenter then asks: "What would change your mind?" Maria explains the specific evidence she would need to see.

This is legal intelligence that a $50,000 mock trial can provide — and we provide it for $299/month.

---

## 6. Market Opportunity

### 6.1 Total Addressable Market (TAM)

The global legal technology market was valued at $31.59 billion in 2024 and is projected to reach $63.59 billion by 2032, growing at 9.4% CAGR. Within this, the litigation analytics and predictive intelligence segment is the fastest-growing sub-category, driven by law firms and corporate legal departments demanding data-driven decision support.

The traditional mock jury industry in the US alone represents $2–3 billion in annual spend across dedicated jury consulting firms (DecisionQuest, NJP, MAGNA, etc.) and law firm internal research budgets.

**TAM = $32B (global legal tech) + $2B (mock jury/litigation consulting) = $34B**

### 6.2 Serviceable Addressable Market (SAM)

Our SAM focuses on the segments where AI-powered simulation provides a clear, quantifiable ROI:

- **US Insurance Companies:** There are approximately 5,900 insurance companies in the US. Large carriers (top 500 by premium volume) collectively manage millions of liability claims annually. Even at $999/month per carrier for the top 200, that is $24M ARR from this segment alone.
- **US Corporate Legal Departments:** Fortune 1000 companies each have a legal department. General counsels at companies facing active litigation — approximately 70% of Fortune 1000 at any given time — are viable customers. At $999/month × 500 enterprise customers = $6M ARR.
- **India Legal Market:** 1.5 million advocates, 24 High Courts, a fast-growing insurance sector, and zero competition. India-specific pricing at $49–$199/month still generates significant revenue at scale.
- **US/UK Law Firms:** 40,000+ law firms in the US. The 5,000+ mid-to-large firms (10+ attorneys) are our target. At $299/month × 2,000 firms = $7.2M ARR.

**SAM = ~$37M ARR (reachable within 5 years)**

### 6.3 Serviceable Obtainable Market (SOM) — Year 1–3

Realistic capture rate in a competitive but fragmented early market:

- Year 1: 150 paying customers across all segments → $18k MRR → $216k ARR
- Year 2: 500 paying customers, mix of SMB and enterprise → $75k MRR → $900k ARR
- Year 3: 1,500 customers, 3–5 insurance enterprise deals → $250k MRR → $3M ARR

**SOM = $3M ARR by Year 3 (conservative)**

---

## 7. Business Model & Pricing

### 7.1 Revenue Streams

**Primary: Subscription SaaS**

All plans are monthly with a 20% discount for annual commitment.

| Tier | Target Customer | Monthly Price | Annual Price | Key Limits |
|------|----------------|---------------|--------------|------------|
| Solo | Independent attorney / law school | $99 | $950 | 10 simulations/mo, 200 agents/run |
| Firm | 5–50 attorney firms | $299 | $2,875 | Unlimited sims, 500 agents/run, 5 team seats |
| Enterprise | BigLaw, corporates, insurers | $999 | $9,590 | 1000+ agents, batch processing, API, white-label |
| India Solo | Indian advocate / firm | ₹1,999 | ₹19,199 | 10 simulations/mo, 200 agents |
| India Firm | Indian law firm / CA firm | ₹5,999 | ₹57,599 | Unlimited, 3 seats |

**Secondary: Per-Report Pricing (Non-subscribers)**

For customers who need one simulation without a subscription:
- Standard Report (200 agents): $149 per report
- Professional Report (500 agents, full analysis): $299 per report
- Enterprise Report (1000+ agents, PDF export, board format): $499 per report

**Tertiary: White-Label Licensing**

For law firms that want to offer LexSim to their clients under their own brand:
- White-label setup fee: $2,000 one-time
- White-label monthly license: $1,999/month
- Revenue share option: 30% of client payments in lieu of monthly fee

**Quaternary: Insurance API Access**

For insurance companies that want to integrate simulation directly into their claims management systems (Guidewire, Duck Creek):
- API access: included in Enterprise plan
- Custom integration project fee: $10,000–$25,000 one-time implementation
- Per-simulation API pricing for batch: $15–$50 per simulation depending on volume

### 7.2 Unit Economics

**Customer Acquisition Cost (CAC) estimates:**
- Law firm (inbound/content): $200–$400
- Law firm (outbound sales): $600–$1,200
- Insurance company (enterprise sales): $3,000–$8,000
- India market (digital): $30–$80

**Lifetime Value (LTV) estimates:**
- Solo plan: $99 × 18 months average = $1,782 LTV. LTV:CAC = 4–9×
- Firm plan: $299 × 24 months average = $7,176 LTV. LTV:CAC = 6–12×
- Enterprise plan: $999 × 36 months average = $35,964 LTV. LTV:CAC = 4–12×

**Gross Margin:** 75–85% (primary cost is LLM API calls for agent simulation; scales down per-token cost as volume grows and as we optimize agent count vs. quality)

**Payback period:** 3–6 months at target CAC and conversion rates

### 7.3 Why This Pricing Works

The pricing is anchored to the value delivered, not to our costs. A single insurance claim settled correctly saves $500,000–$2,000,000. A single corporate lawsuit decided with better strategic information saves $1M–$10M+. Even if LexSim's annual Enterprise contract costs $12,000, the ROI from a single improved decision pays back the subscription 100× over. We are selling $100 bills for $1.

For law firms, the comparison is a $50,000 traditional mock trial vs. a $299/month subscription. We are 99% cheaper for the same core output. This is not a hard sell — it is math.

---

## 8. Competitive Landscape

### 8.1 Competitive Map

**AI Startups (Direct Competitors):**

| Company | Founded | Funding | Agents | Key Weakness |
|---------|---------|---------|--------|--------------|
| Courtroom.ai | 2025 | $1M | ~12–20 | 3 employees, no insurance, no India |
| SyntheticJuror.ai | 2023 | $0 | ~12 | Unfunded solo founder, US-only |
| Juries.ai | April 2025 | $0 | Unknown | Active legal dispute with ex-founder |
| Jury Analyst | 2015 | Unknown | Hundreds | US-only, no social sim, no batch |

**Traditional Offline Competitors (Indirect):**

| Company | Model | Cost | Key Weakness |
|---------|-------|------|--------------|
| DecisionQuest | Real mock jury | $30k–$100k | Slow, expensive, one-run |
| NJP | Focus groups + mock trial | $40k–$80k | Can't iterate |
| MAGNA | Virtual + in-person | $20k–$60k | No AI depth |
| Fieldwork | Venue + recruitment | $15k–$40k | Infrastructure only |

### 8.2 Our Moat: Six Competitive Advantages

**1. Agent Scale Supremacy:** Every competitor runs 12–20 agents. We run 1,000–1,000,000. The difference is qualitative, not quantitative. Emergent social dynamics, coalition formation, and herd behavior only appear at scale. Nobody else has this.

**2. The Only Dual Simulation (Court + Media):** No competitor simulates the parallel public/media narrative. For corporate clients, this is their #1 fear. We are the only product that answers: "What happens to our brand during this trial?"

**3. God's Eye Variable Injection:** No competitor allows mid-simulation variable injection. This single feature is the most powerful sales demo in any meeting. It is patentable and deeply differentiated.

**4. Insurance-First Architecture:** We are the only legal simulation company building specifically for insurance companies — the highest-value, lowest-churn enterprise customer in the legal ecosystem.

**5. India Market First-Mover:** Every competitor is US-only. We are launching in India simultaneously. We will own the India market before any US competitor realizes it exists.

**6. Open-Source Engine, Proprietary Data:** MiroFish is open source — our moat is the legal domain data, jurisdiction-specific personas, integrations, and enterprise UX. This model is proven by Redis, Elastic, and countless others.

---

## 9. Go-To-Market Strategy

### 9.1 Phase 1: Validation (Month 1–3) — $0 Marketing Budget

**Goal:** 10 paying customers, product-market fit signal

**Actions:**
- Identify 30 criminal defense attorneys with active high-stakes cases on LinkedIn and legal directories
- Offer free simulation of their current active case in exchange for a 30-minute feedback call
- Run simulations, deliver reports, document feedback obsessively
- Ask directly: "Was this useful?" and "Would you pay $99/month?"
- From feedback, identify the single output format they find most actionable (the report shape that makes them say "I would have paid for this")
- Iterate the report design until 7 out of 10 lawyers say yes to $99/month

**Success metric:** 10 paying customers at end of month 3

### 9.2 Phase 2: Law Firm Traction (Month 3–8)

**Goal:** 100 paying customers, first enterprise conversation

**Actions:**
- Partner with 2–3 law schools (offer free student plan — seeds future attorney customers)
- Write one detailed case study per month: "How [Firm Type] used LexSim to [specific outcome]"
- Post actively in: ABA Tech Committee LinkedIn group, Above The Law, Lawyerist community, Indian Bar Association forums
- Build a public "Demo Simulation" page: famous ongoing case → simulate it publicly → share results → get traffic
- Start cold email outreach to 50 litigation partners at mid-size US firms ($10–100M revenue)
- Present at one legal tech conference (LegalWeek, LTNY, or CLOC)

**Success metric:** 100 paying customers, $12k MRR, 1 enterprise demo booked

### 9.3 Phase 3: Insurance Enterprise Push (Month 6–12)

**Goal:** First 3 insurance enterprise contracts signed

**Actions:**
- Map all 50 top US insurance companies by claims volume. Identify head of litigation / chief claims officer at each.
- Build a specific demo for insurance: upload a real (anonymized) personal injury claim → show overnight batch triage → demonstrate $X settlement savings
- Hire one enterprise sales rep with insurance industry background (commission-based initially)
- Attend: RIMS (Risk & Insurance Management Society), CLM (Claims & Litigation Management) annual conference
- Cold outreach to insurance law firm panels (the law firms insurance companies hire for litigation — a B2B2B channel)
- Build Guidewire integration (opens door to every Guidewire customer automatically)

**Success metric:** 3 insurance enterprise contracts at $999/month each = $35,964 ARR from 3 customers

### 9.4 Phase 4: India Launch (Month 6–9 parallel)

**Goal:** 200 Indian paying customers within 6 months of India launch

**Actions:**
- Partner with one top-tier Indian law school (NLS Bangalore, NALSAR, NLU Delhi) for free academic access
- LinkedIn content strategy targeting Indian advocates: post about AI and law
- Partner with 1–2 Indian legal tech publications (Bar and Bench, LiveLaw) for feature coverage
- Attend: FICCI Legal summit, CII Legal Conclave
- Offer first 3 months at 50% discount for early Indian customers
- Build India-specific: High Court judge profiles, Indian jury/arbitrator simulation mode, Indian company law scenarios

**Success metric:** 200 Indian paying customers at average ₹3,000/month = ₹600k MRR ($7,200/month USD)

### 9.5 Content & SEO Strategy (Ongoing)

Content marketing compounds over time and generates the highest-quality inbound leads in legal tech:

- **Weekly:** One LinkedIn post on AI + legal strategy (case study, insight, simulation result)
- **Monthly:** One long-form article: "We simulated the [Famous Case]. Here's what our AI predicted."
- **Quarterly:** One deep research report: "AI-Predicted Legal Outcomes vs. Actual Verdicts — Quarterly Analysis"
- **Target keywords:** "jury simulation software," "legal outcome prediction," "AI mock trial," "settlement vs trial analysis," "litigation risk software"

---

## 10. Customer Segments & Pain Points

### 10.1 Insurance Companies

**Size of opportunity:** 5,900 insurance companies in the US; top 200 by premium volume collectively manage $500B+ in liability claims annually.

**Core pain point:** Claims adjusters make settle-vs-fight decisions based on intuition, partial data, and conservative risk-aversion. They over-settle cases they would win and occasionally fight cases they should have settled. Each wrong decision costs $100k–$2M in unnecessary expense or lost recovery.

**How they budget for us:** Insurance companies have defined technology budgets within their claims operations departments. Legal tech SaaS with a demonstrable ROI (settlement savings > subscription cost) gets approved in weeks, not months.

**What makes them stay:** Batch integration with claims management systems creates deep workflow dependency. Once simulation outputs flow into Guidewire claim records, removing LexSim requires a re-implementation project. Churn approaches zero.

### 10.2 Corporate Legal Departments

**Size of opportunity:** Fortune 1000 companies spend $9.8M on external legal on average per year. Top companies spend $100M+. General Counsels are under constant pressure to reduce legal costs while managing escalating litigation risk.

**Core pain point:** Corporations face litigation on multiple fronts simultaneously — consumer lawsuits, regulatory investigations, IP disputes, employment claims. They need to prioritize: which cases to fight, which to settle early, which regulatory matters to cooperate on vs. contest. They currently make these decisions with imperfect information and significant reputational risk if they get it wrong.

**How they budget for us:** Legal operations (LegalOps) has become a dedicated function at Fortune 500 companies. LegalOps teams evaluate and procure technology to improve legal efficiency. This is an established buyer with a defined budget category.

**What makes them stay:** The PR/social media simulation layer is unique to us and addresses a pain point (reputational risk from litigation) that no other tool addresses. Once integrated into their risk assessment workflow, this becomes operationally critical.

### 10.3 Criminal Defense Firms

**Size of opportunity:** 450,000+ defense attorneys in the US. India has 1.5 million total advocates with significant criminal defense practice.

**Core pain point:** Criminal defense attorneys make pivotal decisions throughout a case: accept plea deal or go to trial, which arguments to emphasize in opening, how to structure cross-examination, which jurors to challenge. These decisions directly impact client outcomes — including whether someone goes to prison. Currently made on experience and intuition alone.

**How they budget for us:** Solo and small-firm criminal defense attorneys are price-sensitive but understand technology adoption. The $99/month Solo plan is priced at 1/5 of a single billable hour — easy to justify. For public defenders (a massive under-served market), we plan a grant-funded or subsidized model.

**What makes them stay:** The argument weakness report directly improves case outcomes. Any attorney who uses LexSim and gets a better result (whether acquittal, better plea deal, or reduced sentence) will never stop using it. Outcome-driven retention is the strongest possible.

---

## 11. Traction & Validation

### 11.1 Current Status

*Note: Product is in pre-revenue development stage. The following represents validation evidence and development milestones, not revenue.*

- MiroFish (the underlying engine) reached #1 on GitHub global trending March 2026, validating the technical approach
- Open-source simulation of legal case type scenarios has been demonstrated successfully
- Early conversations with 3 Indian law firms and 1 insurance litigation manager have confirmed strong purchase intent
- University of North Carolina School of Law published research (February 2026) validating AI jury simulation accuracy — three AI platforms achieved human-like deliberation and reasoning in a real criminal case simulation

### 11.2 Market Validation Evidence

- One developer using MiroFish with a Polymarket trading bot reported $4,266 profit over 338 trades — demonstrating the engine's prediction accuracy in adversarial real-world conditions
- UNC Law experiment (February 2026): AI platforms simulating juries "engaged in discussions with each other and even changed their opinions about the evidence based upon each other's reasoning" — confirming that swarm deliberation produces genuinely human-like outputs
- Jury Analyst (an established competitor) reports that lawyers who use simulation tools "can run focus groups instantaneously" and have seen measurably improved case outcomes — validating customer willingness to pay for AI-powered simulation

### 11.3 Development Roadmap

**Month 1–2 (Pre-seed phase):**
- [ ] Core MiroFish integration complete
- [ ] Legal document ingestion pipeline built
- [ ] Basic jury simulation working (200 agents)
- [ ] Verdict probability scoring algorithm developed
- [ ] Basic report output designed

**Month 3–4:**
- [ ] Argument weakness ranker deployed
- [ ] US jurisdiction profiles for top 20 federal districts
- [ ] Team collaboration features (multi-user)
- [ ] PDF export (board-quality format)
- [ ] First 10 paying beta customers

**Month 5–6:**
- [ ] God's Eye variable injection UI
- [ ] Agent chat interface
- [ ] India jurisdiction mode (High Court profiles)
- [ ] Social media / PR simulation module
- [ ] India launch (₹ pricing)

**Month 7–9:**
- [ ] Insurance batch processing pipeline
- [ ] Settle-vs-fight calculator with dollar estimates
- [ ] Guidewire integration (phase 1)
- [ ] SOC 2 Type II audit initiated

**Month 10–12:**
- [ ] Corporate Legal module (regulatory investigation, opposing counsel predictor)
- [ ] White-label licensing feature
- [ ] API documentation for enterprise integration
- [ ] 100 paying customers milestone

---

## 12. Financial Projections

### 12.1 Revenue Model Assumptions

- Average revenue per user (ARPU): $185/month across all plans (mix of Solo, Firm, Enterprise, India)
- Monthly customer growth rate: 20% in early months, declining to 8% by month 18
- Enterprise deal average: $999/month, 3-month sales cycle
- India ARPU: $35/month equivalent
- Annual churn: 15% (law firm), 8% (enterprise/insurance), 25% (solo)
- Gross margin: 80% (decreasing with scale as per-token LLM costs decline)

### 12.2 Monthly Revenue Projection

| Month | Total Customers | MRR | Notes |
|-------|----------------|-----|-------|
| 1 | 5 | $495 | Beta customers (free or near-free) |
| 2 | 12 | $1,480 | Early adopters |
| 3 | 25 | $3,200 | First 10 paying validated |
| 4 | 40 | $5,800 | Content marketing kicks in |
| 5 | 60 | $9,200 | India launch |
| 6 | 85 | $13,800 | First enterprise conversation |
| 7 | 115 | $19,500 | First insurance demo |
| 8 | 150 | $26,000 | |
| 9 | 190 | $33,000 | |
| 10 | 230 | $41,000 | First insurance contract |
| 11 | 275 | $50,000 | |
| 12 | 320 | $62,000 | $744k ARR run rate |
| 15 | 430 | $85,000 | 3 insurance enterprise deals |
| 18 | 570 | $112,000 | $1.34M ARR run rate |

### 12.3 Cost Structure

**COGS (20–25% of revenue):**
- LLM API costs (OpenAI / Claude / Groq): Primary simulation cost. At 1,000 agents × average 500 tokens per interaction × 10 simulation steps = 5M tokens per simulation. At $0.003/1k tokens = $15/simulation. At $299/month plan with 20 simulations = $300/month revenue, $300 cost → 0% margin on this plan alone without optimization.
- **Optimization:** Use Groq (fastest, cheapest) for agent interactions. Use Claude Haiku for simple agent turns, Claude Sonnet only for ReportAgent synthesis. Target $3–5/simulation through model optimization → 70–80% gross margin achieved.

**Operating Expenses:**
- Engineering (2 FTE): $120k/year
- Sales/Marketing: $60k/year (Month 6+)
- Infrastructure (AWS): $18k/year (scales with usage)
- Legal & compliance: $24k/year
- Operations/tools: $12k/year
- **Total OpEx:** ~$234k/year

**Break-even at ~$235k ARR / ~$20k MRR (projected Month 10–11)**

### 12.4 3-Year Financial Summary

| Year | ARR | Customers | Gross Profit | Net Income |
|------|-----|-----------|-------------|------------|
| Year 1 | $744k | 320 | $595k | -$120k |
| Year 2 | $2.1M | 950 | $1.68M | $480k |
| Year 3 | $5.2M | 2,300 | $4.16M | $1.9M |

---

## 13. Team

### Founding Team Requirements

*The ideal founding team for LexSim needs three core competencies. This section describes the roles that need to be filled:*

**CTO / Lead Engineer**
Background in AI/ML engineering, preferably with experience in multi-agent systems or LLM applications. Comfortable working with Python, GraphRAG, LLM APIs, and distributed systems. Has shipped production products before.

**CEO / Product**
Background in legal tech, legal practice, or B2B SaaS sales. Ideally has relationships with law firms or insurance companies. Understands legal workflows at a practitioner level — not just conceptually.

**Legal Domain Advisor (Part-time / Advisory role)**
A practicing attorney (ideally with trial or litigation background) who can validate simulation outputs, guide jurisdiction-specific persona development, and provide credibility with law firm customers.

### Advisors Sought

- **India Legal Market Advisor:** Senior advocate at a top Indian law firm with relationships across the Bar
- **Insurance Industry Advisor:** Claims director or Head of Litigation at a major US insurer
- **LegalTech Advisor:** Someone with successful exits or senior roles at established legaltech companies

---

## 14. The Ask

### 14.1 Funding Request

**Raising:** $500,000 seed round

**Structure:** SAFE note at $3M post-money cap (negotiable)

**Investor Profile We Are Seeking:**
- Pre-seed / seed stage focus
- Interest in legal tech, AI/ML applications, or emerging markets (India)
- Ability to add value through introductions to insurance companies, law firms, or enterprise legal buyers
- Comfortable with the risk/return profile of a solo or small founding team at pre-revenue stage

### 14.2 Use of Funds

| Category | Amount | % | What It Buys |
|----------|--------|---|-------------|
| Engineering | $300,000 | 60% | 2 engineers for 12 months (contract + equity) to build the full V1 product including all three segment modules, batch processing, API, and integrations |
| Sales & Marketing | $100,000 | 20% | Content creation, conference attendance (2–3 legal tech events), LinkedIn advertising, and sales tooling (CRM, outreach) |
| Legal & Compliance | $50,000 | 10% | SOC 2 Type II audit initiation, terms of service and privacy policy (legal work), IP protection, data processing agreements |
| Operations | $50,000 | 10% | Infrastructure (AWS/GCP), monitoring tools, customer success tooling, team equipment |

### 14.3 What We Will Achieve With This Capital

- Full V1 product live with all three customer segments
- First 100 paying customers
- First insurance enterprise deal signed (or in active closing stage)
- India launch complete with 50+ Indian paying customers
- SOC 2 Type II in progress (critical for enterprise sales)
- $60k+ MRR at capital deployment (Month 12) — enabling Series A conversation or self-sustainability

### 14.4 Exit Potential

**Acquisition targets:**
- **Thomson Reuters:** Spent $200M+ on AI in 2025. Acquiring a litigation simulation platform with proven enterprise customers would complete their analytics offering.
- **LexisNexis (RELX):** Launched a new analytics platform in 2025. A simulation layer would be a natural bolt-on.
- **Guidewire:** An insurance-specific claims simulation tool that natively integrates with their platform would be highly strategic — potentially acqui-hire + product integration.
- **Major Insurance Groups (Berkshire Hathaway Specialty, Zurich, AIG):** Building internally or acquiring a litigation simulation tool is consistent with their technology investment direction.

**IPO path:** At $20M+ ARR with insurance enterprise contracts and India market leadership, a standalone IPO or SPAC in the legal tech category is realistic within 5–7 years.

---

## 15. Appendix — Risk & Mitigation

### Risk 1: "AI can't really predict jury outcomes"

**Reality:** This is a fair skepticism. No AI system can predict any specific verdict with certainty. Human behavior is inherently stochastic. However: (a) LexSim is a *strategy* tool, not an oracle. We help lawyers identify argument weaknesses and strategic risks — not predict exact outcomes. (b) Jury Analyst (a competitor with 10 years of data) reports measurably improved case outcomes for attorneys who use simulation. (c) The UNC Law School experiment validated that AI juries deliberate in genuinely human-like ways. (d) The entire insurance actuarial industry is built on probabilistic prediction of human behavior — this is exactly what we are doing.

**Mitigation:** Frame the product as "strategy rehearsal" not "outcome prediction." Disclaim clearly in all marketing. Build in accuracy benchmarking against historical verdicts to demonstrate and improve calibration over time.

### Risk 2: Bar Association / Ethical Rules

**Reality:** Some bar associations are developing guidance on AI use in legal practice. ABA Formal Opinion 517 (July 2025) addresses AI in jury selection and emphasizes avoiding unlawful bias.

**Mitigation:** LexSim is explicitly a *preparation and strategy tool*, not an AI replacing attorney judgment. The attorney makes all decisions; LexSim provides information. This is the same category as legal research software (Westlaw, LexisNexis). We will proactively engage with bar associations and publish ethics compliance documentation.

### Risk 3: Data Privacy and Privilege

**Reality:** Legal matters contain the most sensitive possible information. Attorneys have strict confidentiality obligations. If our system stores case data, we become a liability.

**Mitigation:** Zero data retention by default (all simulation data deleted post-report). End-to-end encryption in transit and at rest. On-premise deployment option for Enterprise customers. SOC 2 Type II compliance. Attorney-client privilege protection language in all contracts. This is not optional — it is core architecture.

### Risk 4: LLM Cost Scaling

**Reality:** At scale, running 1,000-agent simulations with premium LLM APIs could be expensive. If our cost per simulation exceeds our revenue per simulation, unit economics break.

**Mitigation:** (a) Model selection optimization — use cheap/fast models (Groq, Haiku) for simple agent interactions, reserve expensive models only for report synthesis. Target: $3–5/simulation at scale. (b) Caching — many agent persona interactions are similar across simulations; cache common patterns. (c) On-premise option for Enterprise customers — they run on their own compute, reducing our cost to zero for those customers.

### Risk 5: MiroFish Dependency

**Reality:** Our core engine is open source. If the MiroFish team pivots, restricts licensing, or a competitor forks it before us and patents a legal wrapper, we face engine risk.

**Mitigation:** (a) MiroFish is MIT-licensed open source — it cannot be restricted. (b) We will fork and maintain our own version with legal-specific modifications. (c) The OASIS engine (the underlying simulation framework from CAMEL-AI) is separately open source and independently viable. (d) Our moat is not the engine — it is the legal data layer, integrations, and enterprise UX. Even if someone else builds a better simulation engine, our customer relationships and data assets are not easily replicated.

### Risk 6: Courtroom.ai Raises Capital and Outbuilds Us

**Reality:** Courtroom.ai has $1M, 3 employees, and is currently primarily US-focused on individual case simulation.

**Mitigation:** (a) We have MiroFish's superior simulation scale — they would need to rebuild their entire engine to match us. (b) Our insurance-specific and India-specific segments are completely uncontested by them. (c) We have a faster development advantage by building on open-source infrastructure rather than building proprietary simulation from scratch. (d) First customer relationships and jurisdiction data create compounding moats they cannot quickly replicate.

---

*This pitch deck was prepared in April 2026. All financial projections are forward-looking estimates based on market research and competitive analysis. Actual results may differ materially.*

*For questions, due diligence requests, or to schedule a live product demo, contact: [founder@lexsim.ai]*

---
**LexSim — Rehearse the Future. Win in the Present.**
