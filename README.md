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

## Authentication

Supabase-backed auth gates the whole dashboard: email/password **sign-up → email
OTP verification → login**, plus **forgot / reset password**. Sessions persist and
auto-refresh via `supabase-js`; `react-router-dom` handles routing with
`RequireAuth` / `RedirectIfAuthed` guards, and the auth screens are animated with
`framer-motion`.

Setup is a one-time Supabase + email/SMTP configuration — see
[docs/SUPABASE_AUTH.md](docs/SUPABASE_AUTH.md) for the full walkthrough (project
keys, custom SMTP, domain verification, the confirmation-email template, and
matching the OTP length). The two required env vars are `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` (see `.env.example`).

## Stack

- **React 18 + TypeScript** (strict mode)
- **Vite 5** for dev/build
- **react-router-dom** for routing + protected routes
- **@supabase/supabase-js** for auth and session management
- **framer-motion** for the animated auth screens
- **Recharts** for the MRR-movement chart and KPI sparklines
- **lucide-react** for icons
- No CSS framework — a small hand-rolled design system in `src/index.css` (CSS variables)

## Run

```bash
npm install
cp .env.example .env.local   # then fill in VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm run dev        # http://localhost:5173
npm run build      # type-check (tsc -b) + production build
npm run preview    # serve the production build
```

Requires Node 18+. Auth needs the Supabase env vars above — see
[docs/SUPABASE_AUTH.md](docs/SUPABASE_AUTH.md).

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
  main.tsx                # BrowserRouter + AuthProvider mount
  App.tsx                 # routes: auth screens + protected dashboard
  DashboardShell.tsx      # the authenticated app shell (view composition)
  types.ts                # domain model (Account, AgentWorkflow, …)
  lib/
    supabase.ts           # Supabase client
    auth.tsx              # AuthProvider + useAuth (session management)
    api.ts                # backend client
    format.ts             # currency / percent / date helpers
  components/
    auth/                 # Login, Signup, VerifyOtp, Forgot/Reset, guards, OtpInput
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
- Routing is now in place (`react-router-dom`); the production bundle is still a single
  chunk, so lazy-loading the dashboard routes (and Recharts, the bulk of it) is the
  obvious first code-split.
