# Atlas · Revenue Intelligence Dashboard

A data-heavy revenue intelligence dashboard for mid-market RevOps teams, with an
operator-facing panel for reviewing AI agent workflows (human-in-the-loop).

Full slice: a React + TypeScript + Vite frontend and a Python (FastAPI) backend that
serves the revenue data and powers an AI assistant. Built to mirror the two surfaces a
RevOps operator lives in — a metrics-and-accounts overview, and an agent action queue
they approve or dismiss — plus an AI analyst that narrates the numbers and answers
questions, grounded in the same data the dashboard renders.

## AI assistant

- **Atlas Briefing** — on the Overview, an AI-written executive summary of the current
  state, streamed token-by-token (`/api/narrative`).
- **Ask Atlas** — a streaming chat (top-right button) that answers questions about
  accounts, churn, renewals, pipeline, and the forecast (`/api/ask`). It's grounded in
  a factual snapshot of the dashboard, so it cites real accounts and figures instead of
  guessing.
- **Field explanations** — hover the ⓘ on any KPI or table column for a plain-English
  definition (mirrored from the backend glossary).

Powered by OpenAI (`gpt-4o`) via streaming chat completions. See
[backend/README.md](backend/README.md) to run it — the dashboard works without a key;
the AI features need `OPENAI_API_KEY`.

## Stack

- **React 18 + TypeScript** (strict mode)
- **Vite 5** for dev/build
- **Recharts** for the MRR-movement chart and KPI sparklines
- **lucide-react** for icons
- No CSS framework — a small hand-rolled design system in `src/index.css` (CSS variables)

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check (tsc -b) + production build
npm run preview    # serve the production build
```

Requires Node 18+.

## What's in it

- **KPI strip** — ARR, NRR, gross churn, active accounts, each with a sparkline and
  direction-aware deltas (down is good for churn).
- **MRR Movement** — composed bar + line chart: new and expansion MRR stacked against
  net MRR, with a custom tooltip.
- **Open Pipeline** — weighted funnel by stage.
- **Accounts table** — 24 accounts, client-side sorting (click any numeric header),
  health-band filtering, and free-text search across name/owner/segment. Health,
  churn-risk, usage, and renewal-countdown are rendered as inline visual cells.
- **Agent Workflows** — operator queue of AI-recommended plays (churn-save, expansion,
  renewal prep, onboarding). Each card shows the agent's reasoning trace, confidence,
  projected ARR impact, and recommended action. Approve / dismiss updates state and
  the step trace in place.

## Project layout

```
src/
  App.tsx                 # page composition
  types.ts                # domain model (Account, AgentWorkflow, …)
  data/mockData.ts        # all mock data, pinned to a fixed "today"
  lib/format.ts           # currency / percent / date helpers
  components/
    Sidebar.tsx  Topbar.tsx
    KpiCard.tsx  RevenueChart.tsx  PipelineFunnel.tsx
    AccountsTable.tsx     # sort + filter + search
    AgentWorkflowPanel.tsx
```

## Notes / next steps

- Mock data lives behind the same types a real API would return, so swapping in a
  FastAPI/data backend is a matter of replacing `data/mockData.ts` with fetch calls.
- The agent panel is intentionally human-in-the-loop: the UI is the operator's review
  and approval surface, not an autonomous executor.
- Production bundle is a single chunk; Recharts is the bulk of it and is the obvious
  first code-split if/when routing is added.
