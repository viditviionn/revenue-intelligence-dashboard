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

## Notes
- `app/data.py` is the single source of truth for the dataset and metric glossary.
- `app/ai.py` builds a compact, factual snapshot as the model's system context and
  caches it (prompt caching) so repeated questions are cheap.
- Grounding rules live in `ai.py` (`_GUARDRAILS`): answer only from the snapshot,
  lead with the headline, define unfamiliar metrics in one clause.
