"""FastAPI app for the Atlas revenue-intelligence backend.

Endpoints
- GET  /api/health      liveness + whether the AI key is configured
- GET  /api/dashboard   the full dashboard dataset (JSON)
- GET  /api/glossary    plain-English metric definitions
- POST /api/narrative   AI executive briefing (SSE stream)
- POST /api/ask         grounded Q&A over the dashboard (SSE stream)
"""
from __future__ import annotations

import json
import logging
import os
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from . import ai, analytics, data, notify, workflows

logger = logging.getLogger("atlas")

app = FastAPI(title="Atlas Revenue Intelligence API", version="0.1.0")

# Allow the dashboard origins (local dev + the deployed subdomain).
_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,https://dashboard.datallmai.com",
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins if o.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class Turn(BaseModel):
    role: str
    content: str


class AskRequest(BaseModel):
    question: str
    history: list[Turn] = []


class CallNotesRequest(BaseModel):
    account_name: str | None = None
    notes: str


class DealAssessRequest(BaseModel):
    deal_id: str


class DraftRequest(BaseModel):
    instruction: str | None = None


def _sse(gen: AsyncIterator[str]) -> StreamingResponse:
    """Wrap a text generator as a Server-Sent Events stream of JSON chunks."""

    async def event_source() -> AsyncIterator[str]:
        try:
            async for chunk in gen:
                yield f"data: {json.dumps({'text': chunk})}\n\n"
        except Exception as exc:  # surface a clean message to the client
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"
        finally:
            yield f"data: {json.dumps({'done': True})}\n\n"

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "ai_enabled": bool(os.getenv("OPENAI_API_KEY"))}


@app.get("/api/dashboard")
def dashboard() -> dict:
    return data.dashboard_payload()


@app.get("/api/glossary")
def glossary() -> dict:
    return data.get_glossary()


@app.get("/api/signals")
def signals() -> dict:
    feed = analytics.signal_feed()
    return {"count": len(feed), "signals": feed}


@app.post("/api/signals/brief")
def signals_brief() -> StreamingResponse:
    return _sse(ai.stream_signals_brief())


@app.get("/api/sentiment")
def sentiment() -> dict:
    sigs = analytics.sentiment_signals()
    return {
        "count": len(sigs),
        "declining": sum(1 for s in sigs if s["trend"] == "declining"),
        "early_warning": sum(1 for s in sigs if s["early_warning"]),
        "accounts": sigs,
    }


@app.post("/api/sentiment/brief")
def sentiment_brief() -> StreamingResponse:
    return _sse(ai.stream_sentiment_brief())


@app.get("/api/workflows")
def workflows_list() -> dict:
    return {"workflows": workflows.list_workflows()}


@app.post("/api/workflows/{workflow_id}/approve")
def workflow_approve(workflow_id: str) -> dict:
    w = workflows.find(workflow_id)
    if w is None:
        raise HTTPException(status_code=404, detail="workflow not found")
    log = workflows.run_log_for(w)
    delivery = notify.notify_workflow_run(w, log)  # fires the real notification
    full_log = f"{log} · {delivery}"
    artifact = workflows.apply_approval(w, full_log)  # persist + generate + closed loop
    logger.info("workflow run [%s]: %s", workflow_id, full_log)
    return {"status": "approved", "run_log": full_log, "artifact": artifact}


@app.post("/api/workflows/{workflow_id}/prepare")
def workflow_prepare(workflow_id: str) -> dict:
    artifact = workflows.prepare(workflow_id)
    if artifact is None:
        raise HTTPException(status_code=404, detail="workflow not found")
    return {"artifact": artifact}


@app.post("/api/workflows/{workflow_id}/dismiss")
def workflow_dismiss(workflow_id: str) -> dict:
    if workflows.find(workflow_id) is None:
        raise HTTPException(status_code=404, detail="workflow not found")
    workflows.decide(workflow_id, "dismissed", None)
    return {"status": "dismissed"}


@app.post("/api/workflows/{workflow_id}/reset")
def workflow_reset(workflow_id: str) -> dict:
    workflows.reset(workflow_id)
    return {"status": "awaiting_review"}


@app.post("/api/workflows/{workflow_id}/draft")
def workflow_draft(workflow_id: str, req: DraftRequest = DraftRequest()) -> StreamingResponse:
    return _sse(ai.stream_workflow_draft(workflow_id, req.instruction))


@app.get("/api/deals")
def deals() -> dict:
    enriched = analytics.deals_enriched()
    return {"count": len(enriched), "deals": enriched}


@app.post("/api/deals/assess")
def deals_assess(req: DealAssessRequest) -> StreamingResponse:
    return _sse(ai.stream_deal_assessment(req.deal_id))


@app.get("/api/anomalies")
def anomalies() -> dict:
    found = analytics.detect_anomalies()
    return {"count": len(found), "anomalies": found}


@app.post("/api/anomalies/recommend")
def anomalies_recommend() -> StreamingResponse:
    return _sse(ai.stream_anomaly_recommendation())


@app.post("/api/narrative")
def narrative() -> StreamingResponse:
    return _sse(ai.stream_narrative())


@app.post("/api/ask")
def ask(req: AskRequest) -> StreamingResponse:
    history = [t.model_dump() for t in req.history]
    return _sse(ai.stream_answer(req.question, history))


@app.post("/api/insights/call")
async def insights_call(req: CallNotesRequest) -> dict:
    notes = (req.notes or "").strip()
    if len(notes) < 12:
        return {"error": "Add a few sentences of call notes to analyze."}
    try:
        return await ai.analyze_call_notes(req.account_name, notes)
    except Exception as exc:  # surface a clean message to the client
        return {"error": str(exc)}
