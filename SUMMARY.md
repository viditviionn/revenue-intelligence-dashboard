# Atlas · Revenue Intelligence Dashboard — Codebase Summary

> A prep-oriented, end-to-end walkthrough of the project for interview readiness.
> Pair this with `INTERVIEW_QA.md` for question/answer practice.

---

## 1. One-line pitch

Atlas is a **full-stack revenue-intelligence dashboard** for mid-market RevOps teams.
A **React + TypeScript + Vite** frontend renders KPIs, accounts, deals, signals, and
forecasts; a **Python FastAPI** backend serves the dataset and powers an **LLM assistant**
that narrates the numbers and answers questions — grounded in the exact same data the
dashboard renders, so it never invents figures the operator can't see.

The recurring design theme is **human-in-the-loop AI**: deterministic Python computes the
facts (risk scores, anomalies, sentiment trajectories), and the LLM only *prioritizes and
explains* them. The operator approves or dismisses every recommended action.

---

## 2. Tech stack

### Frontend
| Concern | Choice |
|---|---|
| Framework | React 18.3 (function components + hooks) |
| Language | TypeScript 5.5 (strict mode) |
| Build/dev | Vite 5 (`tsc -b && vite build`) |
| Charts | Recharts 2 (ComposedChart, sparklines, funnel) |
| Icons | lucide-react |
| Styling | Hand-rolled design system in `src/index.css` using CSS variables — **no CSS framework** |
| Data fetching | Native `fetch` + `AbortController`; SSE parsed manually |

> Note: `package.json` also lists `@supabase/supabase-js`, `framer-motion`, and
> `react-router-dom`, but the code does **not** currently import them — they're
> dependencies that aren't wired in (a good honesty point to raise in an interview).

### Backend
| Concern | Choice |
|---|---|
| Framework | FastAPI 0.115 + uvicorn |
| Validation | Pydantic 2 |
| LLM | OpenAI SDK (`AsyncOpenAI`), model `gpt-4o` (override via `OPENAI_MODEL`) |
| Streaming | Server-Sent Events (SSE) via `StreamingResponse` |
| Data | In-memory Python dicts/lists in `app/data.py` (no database) |

---

## 3. Repository layout

```
revenue-intelligence-dashboard/
├── README.md                    # frontend-facing overview
├── package.json / vite.config.ts / tsconfig*.json
├── index.html                   # Vite entry
├── src/
│   ├── main.tsx                 # React root
│   ├── App.tsx                  # top-level view switch + providers
│   ├── types.ts                 # the shared domain model (Account, Deal, …)
│   ├── index.css                # entire design system (CSS variables)
│   ├── lib/
│   │   ├── api.ts               # thin backend client (fetch + SSE + snake→camel mapping)
│   │   ├── dashboard.tsx        # DashboardProvider context (loads /api/dashboard once)
│   │   ├── derive.ts            # pure client-side derivations (health drivers, activity)
│   │   ├── forecast.ts          # client-side what-if forecast model
│   │   ├── format.ts            # currency/percent/date formatting (Intl)
│   │   └── glossary.ts          # tooltip text, mirrors backend glossary
│   └── components/              # ~24 presentational + view components
│       ├── Sidebar / Topbar
│       ├── OverviewView (KPIs, RevenueChart, PipelineFunnel, NeedsAttention,
│       │                 NarrativeCard, AnomalyCard)
│       ├── AccountsView / AccountsTable / AccountDrawer
│       ├── DealsView / DealDrawer
│       ├── SentimentView / SignalsView / ForecastView
│       ├── AgentWorkflowPanel
│       ├── AskAtlas (streaming chat drawer)
│       └── KpiCard, InfoTip, StreamingBrief, NarrativeCard, AnomalyCard, …
└── backend/
    ├── requirements.txt
    ├── .env.example             # OPENAI_API_KEY, OPENAI_MODEL, CORS_ORIGINS
    └── app/
        ├── main.py              # FastAPI app + all routes + SSE wrapper
        ├── data.py              # single source of truth: KPIs, accounts, deals, forecast…
        ├── analytics.py         # deterministic risk/anomaly/sentiment/signal engines
        └── ai.py                # LLM grounding context + prompts + streaming
```

---

## 4. Architecture & data flow

```
                         ┌───────────────────────────────────────────┐
   Browser (React)       │            FastAPI backend                 │
 ┌──────────────────┐    │  ┌─────────┐   ┌────────────┐   ┌────────┐ │
 │ DashboardProvider│──GET /api/dashboard │ data.py    │   │        │ │
 │  (React Context) │◀───┼──│ main.py │──▶│ (facts)    │   │        │ │
 └──────────────────┘    │  └─────────┘   └────────────┘   │ OpenAI │ │
 ┌──────────────────┐    │  ┌─────────┐   ┌────────────┐   │  API   │ │
 │ Views (Overview, │──GET /api/deals,   │ analytics  │   │        │ │
 │  Deals, Signals, │◀───┼──│ signals,│──▶│ (rule-based│   │        │ │
 │  Sentiment, …)   │    │  │ etc.    │   │  engines)  │   │        │ │
 └──────────────────┘    │  └─────────┘   └─────┬──────┘   │        │ │
 ┌──────────────────┐    │  ┌─────────┐   ┌─────▼──────┐   │        │ │
 │ AskAtlas / briefs│──POST /api/ask,    │ ai.py      │──▶│ stream │ │
 │  (SSE consumers) │◀SSE┼──│ narrative│  │ build_ctx  │◀──│        │ │
 └──────────────────┘    │  └─────────┘   └────────────┘   └────────┘ │
                         └───────────────────────────────────────────┘
```

Key points:
- **Single source of truth.** `data.py` holds the dataset. The dashboard renders it AND
  it becomes the LLM's grounding context (`ai.build_context()`), so the assistant can't
  describe numbers the operator can't see.
- **Deterministic first, LLM second.** `analytics.py` computes risk scores, anomalies,
  sentiment, and signals with plain Python rules. The LLM only *prioritizes and writes
  prose* about those facts.
- **Dev proxy.** `vite.config.ts` proxies `/api/*` → `http://localhost:8000`, so the
  frontend always uses same-origin relative paths (nginx does the same in prod).
- **AI is optional.** JSON endpoints work with no key; AI endpoints return a clean error
  until `OPENAI_API_KEY` is set (`/api/health` reports `ai_enabled`).

---

## 5. Backend deep dive

### `data.py` — the dataset
- `TODAY = date(2026, 6, 17)` is **pinned** so renewal countdowns are deterministic.
- `KPIS`, `MRR_TREND`, `PIPELINE`, `FORECAST`, `SCENARIOS`, `WORKFLOWS`, `DEALS`, `GLOSSARY`.
- `_ACCOUNT_SEEDS` is 24 tuples expanded by `_build_accounts()` into dicts with derived
  fields (`health` band from score via `_band()`, `renewal_in_days` via `_days_until()`).
- `dashboard_payload()` returns everything in one call.

### `analytics.py` — deterministic engines
- **`detect_anomalies()`** — 7 rules: high-value churn concentration, renewal cliff,
  engagement collapse, NRR contraction, seat under-activation, score/risk divergence, and
  a trend-level "gross churn accelerating" check. Sorted by severity.
- **`deal_risk(deal)`** — additive 0–100 risk score from factors (no activity, no next
  step, single-threaded, competitor, slipped close date, overdue, aging in early stage);
  banded high/medium/low. `deals_enriched()` sorts riskiest-first.
- **Sentiment early-warning** — synthesizes a 4-point comms tone trajectory per account,
  weights recent comms higher, classifies trend (declining/stable/improving). Flags
  **leading indicators**: sentiment sliding while usage still looks healthy — churn's
  early signal.
- **`signal_feed()`** — aggregates typed signals (usage_drop, sponsor_change, expansion_intent,
  renewal_approaching, nps_promoter, …) into one polarity-coded chronological stream.
- **`*_context()` helpers** produce compact text blocks for the LLM prompt.

### `ai.py` — LLM layer
- **`build_context()`** turns the live dataset into a compact, model-readable snapshot
  (headline KPIs, portfolio rollup, renewals ≤45d, all accounts, workflows, forecast,
  anomalies, glossary).
- **`_GUARDRAILS`** system prompt: *answer only from the snapshot; say "I don't have that"
  rather than guess; lead with the headline; define unfamiliar metrics in one clause.*
- **Lazy client** (`get_client()`): the app boots without a key; only AI calls require it.
- Endpoints: `stream_narrative`, `stream_answer` (Ask Atlas, with conversation history),
  `stream_anomaly_recommendation`, `stream_signals_brief`, `stream_sentiment_brief`,
  `stream_deal_assessment`, and `analyze_call_notes` (**non-streaming, JSON mode** —
  returns structured sentiment/risks/opportunities/next-steps/health-delta).

### `main.py` — routing
- CORS from `CORS_ORIGINS` env (local dev + deployed subdomain).
- `_sse()` wraps any async text generator as SSE, emitting `{text}`, `{error}`, `{done}`
  frames — errors are surfaced cleanly to the client rather than crashing the stream.
- GET endpoints return JSON; POST endpoints (AI) return `StreamingResponse`.

---

## 6. Frontend deep dive

### Data loading pattern
- `DashboardProvider` (React Context) fetches `/api/dashboard` **once**, gates children
  behind loading/error UI, and exposes the data via `useDashboard()`. Uses `AbortController`
  for cleanup and a `reloadKey` for retry.
- `api.ts` is the single client. It maps the backend's **snake_case → frontend camelCase**
  and converts `today` to a `Date`. AI endpoints stream via `streamPost()`, which reads the
  `ReadableStream`, buffers, splits on `\n\n`, parses `data:` lines, and forwards text deltas.

### Streaming chat (`AskAtlas`)
- Optimistically appends a user turn + an empty streaming assistant turn, then appends each
  SSE delta to the last message. Sends prior confirmed turns as `history`. `AbortController`
  cancels in-flight requests when the drawer closes. Friendly error if the API key is missing.

### Client-side computation
- **`forecast.ts`** — `computeWhatIf()` recomputes the ARR path from three operator levers
  (win rate, save rate, expansion capture) against live portfolio data; drives the What-if
  planner sliders in `ForecastView`.
- **`derive.ts`** — pure functions that synthesize health drivers and an activity timeline
  from an account's own fields (works regardless of data source).

### Notable components
- `AccountsTable` — client-side sort (numeric high→low by default, text A→Z), health-band
  filter, free-text search across name/owner/segment; inline visual cells (health dot,
  churn/usage bars, renewal countdown). Defaults to sorting by churn risk descending.
- `AgentWorkflowPanel` — operator queue; Approve marks all steps done + flips status;
  Dismiss logs "for model feedback"; toast confirmation. Local `useState`, not persisted.
- `AccountDrawer` — stats, seat adoption, health drivers, activity, and **Call Intelligence**
  (paste notes → structured LLM extraction).
- `ForecastView` — Recharts ComposedChart with actual/projected/what-if lines + a confidence
  band drawn as two stacked Areas (`high` filled, `low` filled with background color).

---

## 7. The "grounded AI" idea (the project's centerpiece)

The single most important talking point:

1. Numbers live in `data.py`.
2. The dashboard renders them.
3. `ai.build_context()` serializes the *same* numbers into the LLM's system prompt.
4. `_GUARDRAILS` instructs the model to answer **only** from that snapshot.
5. For risk/anomalies, deterministic Python computes the facts first; the LLM only
   prioritizes and phrases them.

Result: the assistant cites real accounts and dollars, and can't hallucinate a metric that
isn't on screen. This is a lightweight, prompt-based form of **RAG / grounding**.

---

## 8. Running it

```bash
# Frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api → :8000)
npm run build      # tsc -b + vite build
npm run typecheck

# Backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env      # paste OPENAI_API_KEY
uvicorn app.main:app --reload --port 8000
```

---

## 9. Known gaps / honest caveats (great interview material)

- **No persistence.** All data is in-memory; approvals/dismissals are local React state and
  reset on refresh. No database, no auth.
- **Unused dependencies.** `@supabase/supabase-js`, `framer-motion`, `react-router-dom` are
  in `package.json` but not imported. View switching is a `useState` in `App.tsx`, not a router.
- **Doc drift.** Root `README.md` references `src/data/mockData.ts` (the frontend now fetches
  from the API instead) and the backend `README.md` title says "FastAPI + Claude" while the
  code uses the **OpenAI** SDK. Worth calling out proactively.
- **Synthetic data.** Sentiment trajectories and the activity timeline are synthesized from
  account fields, not real comms.
- **No tests.** No test suite in the repo.
- **Single bundle.** Recharts dominates the bundle; code-splitting is the obvious next step
  if routing is added.
- **SSE over fetch, not EventSource.** Because the streams are `POST` with a JSON body,
  `EventSource` (GET-only) can't be used, so the client parses the stream manually.

---

## 10. Possible improvements to propose

- Add a database (Postgres/Supabase) + persist workflow decisions and call insights.
- Real auth + multi-tenant accounts.
- Move the what-if/forecast math server-side for consistency, or share it via a typed contract.
- Add tests (Pytest for analytics rules; Vitest/RTL for components).
- Code-split Recharts; add `react-router` for real URLs per view.
- Tool-calling / function-calling so the LLM can query live data instead of a snapshot dump,
  and prompt-caching to cut cost on the large system prompt.
- Wire up the "Open in CRM" / "Edit play" / "Run agent play" buttons that are currently stubs.
```
