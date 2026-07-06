# Atlas Backend (FastAPI + Claude)

Python API that serves the revenue dataset and powers the AI assistant. The AI is
grounded in the exact same data the dashboard renders, so it narrates and answers
questions without inventing numbers.

## Stack
- **FastAPI** + **uvicorn**
- **OpenAI SDK** — `gpt-4o` (set `OPENAI_MODEL` to override), streaming chat completions
- Streams AI responses as **Server-Sent Events**

## Endpoints
| Method | Path | Purpose |
|---|---|---|
| GET  | `/api/health` | Liveness + whether the AI key is configured |
| GET  | `/api/dashboard` | Full dashboard dataset (KPIs, accounts, workflows, forecast…) |
| GET  | `/api/glossary` | Plain-English metric definitions |
| POST | `/api/narrative` | AI executive briefing (SSE stream) |
| POST | `/api/ask` | Grounded Q&A; body `{ "question": "...", "history": [...] }` (SSE stream) |

## Run

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then paste your OPENAI_API_KEY into .env
set -a; source .env; set +a
uvicorn app.main:app --reload --port 8000
```

The dashboard JSON endpoints work without a key. `/api/narrative` and `/api/ask`
return a clean error until `OPENAI_API_KEY` is set.

## Data

The dataset lives in a local **SQLite** database (`atlas.db`, gitignored) via a
small SQLAlchemy ORM. It's created and seeded automatically on first boot — no
setup step.

- `app/db.py` — engine/session (override with `DATABASE_URL`).
- `app/models.py` — one model per dataset (accounts, deals, workflows, …).
- `app/seed.py` — canonical seed data + `init_db()` (create + seed-if-empty).
- `app/data.py` — the read layer: `get_accounts()`, `get_deals()`, … returning
  the exact dict shapes the API and AI grounding expect. `TODAY` is dynamic so
  the dashboard always reads as current.

### Importing real CRM data

`data_import/` swaps the synthetic seed for a real, CRM-shaped dataset. Sources
are pluggable; the risk model, endpoints, and frontend are untouched.

```bash
# From backend/ — loads the open Maven opportunities into accounts + deals.
python -m data_import.run --source maven                 # top 60 open deals
python -m data_import.run --source maven --deals-limit 0 # all open deals
```

- `source_maven.py` — [Maven Analytics CRM Sales Opportunities](https://mavenanalytics.io/data-playground/crm-sales-opportunities)
  CSVs (in `data_import/maven/`). Deal facts are real; the SaaS relationship
  signals (health/usage/seats/renewals) Maven doesn't carry are synthesized
  deterministically in `synth.py`. 2016–2017 deal dates are compressed into a
  recent window so the pipeline looks live.
- `source_telco.py` — [IBM Telco Customer Churn](https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv)
  (in `data_import/telco/`). Supplies the real `churn_risk` attached to each
  account by `source_maven` (it's a helper, not a standalone `--source`).
- `source_ghl.py` — GoHighLevel API v2 stub (endpoints + field mapping ready;
  set `GHL_API_TOKEN` + `GHL_LOCATION_ID` and fill in the HTTP calls to enable).

On import, `accounts` and `deals` are replaced and the **headline KPIs are
recomputed** from the real data: ARR (Σ account ARR), Active Accounts (count),
NRR (ARR-weighted), and Gross Churn (the real overall churn rate from the IBM
Telco dataset, 26.5%). The KPI **deltas** are real quarter-over-quarter movement
from Maven's Won/Lost close dates (latest two quarters). Forecast/glossary/
workflows keep their seeded values.

Churn is real: per-account `churn_risk` is grounded in the **IBM Telco Customer
Churn** dataset (`data_import/telco/`). Each account is assigned a Contract-type
bucket — Month-to-month / One year / Two year — weighted by the dataset's real
customer mix, and takes that bucket's observed churn rate (42.7% / 11.3% / 2.8%)
plus small jitter. The resulting book mirrors real proportions (~55% high-churn).
See `source_telco.py`. Contract-level rates top out ~0.43, so the risk model's
`>= 0.50` "high churn" rules stay quiet — faithful to the real data.

## Notes
- `app/seed.py` holds the canonical seed; `atlas.db` is the runtime store.
- `app/ai.py` builds a compact, factual snapshot as the model's system context and
  caches it (prompt caching) so repeated questions are cheap.
- Grounding rules live in `ai.py` (`_GUARDRAILS`): answer only from the snapshot,
  lead with the headline, define unfamiliar metrics in one clause.
