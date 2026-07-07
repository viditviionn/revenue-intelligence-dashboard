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

- `source_maven.py` — the **CRM** system of record ([Maven Analytics CRM Sales
  Opportunities](https://mavenanalytics.io/data-playground/crm-sales-opportunities),
  in `data_import/maven/`). It's the spine: it joins the other subsystem exports
  and derives every field, so nothing is synthesized at read time.
- `source_ghl.py` — GoHighLevel API v2 stub (endpoints + field mapping ready;
  set `GHL_API_TOKEN` + `GHL_LOCATION_ID` and fill in the HTTP calls to enable).

**Subsystems.** A real revenue stack pulls fields from several systems of record,
not just the CRM. We model each as one CSV export in `data_import/subsystems/`,
keyed by `account` (or `opportunity_id`) so the importer does real joins:

| Subsystem | CSV | Fields it grounds |
|---|---|---|
| CRM | `maven/` | name, owner, ARR, churn (Won/Lost), expansion_potential, deals |
| Billing / Subscription | `billing.csv` | seats, renewal_date, NRR, contract term, tenure |
| Product analytics | `product_usage.csv` | usage index (derived), seats_active |
| Support / Success | `support.csv` | last_touch, NPS/tickets → health + signals |
| CRM deal hygiene | `deal_signals.csv` | days_to_close, last_activity, next_step, competitor, multithreaded, pushed_count |

`subsystems.py` reads them; `derive.py` computes the composites (usage index,
NRR, `health_score`, lifecycle stage) from the joins — the "warehouse" layer.
The four non-CRM CSVs are *generated* (keyed to Maven's accounts/opps) by
`gen_subsystems.py` so they behave like real exports — joinable, inspectable,
hand-editable. Regenerate with `python -m data_import.gen_subsystems`.

On import, `accounts` and `deals` are replaced and the **headline KPIs are
recomputed** from the real data: ARR (Σ account ARR), Active Accounts (count),
NRR (ARR-weighted), and Gross Churn (book-wide Won/Lost ratio — Maven marks Lost
deals with `close_value = 0`, so churn is count-based). The KPI **deltas** are
real quarter-over-quarter movement from Maven's Won/Lost close dates (latest two
quarters). Forecast/glossary/workflows keep their seeded values.

Churn is derived from Maven: per-account `churn_risk` is the account's own
Won/Lost ratio (`lost / (won + lost)` deals). Real loss rates top out ~0.47, so
the risk model's `>= 0.50` "high churn" rules fire rarely on this dataset —
faithful to the data.

## Notes
- `app/seed.py` holds the canonical seed; `atlas.db` is the runtime store.
- `app/ai.py` builds a compact, factual snapshot as the model's system context and
  caches it (prompt caching) so repeated questions are cheap.
- Grounding rules live in `ai.py` (`_GUARDRAILS`): answer only from the snapshot,
  lead with the headline, define unfamiliar metrics in one clause.
