"""Query layer over the revenue-intelligence database.

The dataset now lives in SQLite (see :mod:`app.db` / :mod:`app.seed`). This
module is the single read path the rest of the app uses: every function returns
plain ``dict``/``list`` structures in exactly the shape the API and the AI
grounding layer expect, so callers never see the ORM.

Derived, date-relative fields on accounts (``health`` band and
``renewal_in_days``) are computed here against :data:`TODAY` rather than stored,
so they stay correct if the reference date changes.
"""
from __future__ import annotations

from datetime import date

from sqlalchemy import select

from . import models, seed
from .db import SessionLocal

# Reference "today" — dynamic, so the dashboard always reads as current: renewal
# countdowns, signal dates, and sentiment timelines anchor to the real date each
# time the server (or importer) starts.
TODAY = date.today()

# Create + seed the database on first import. Idempotent.
seed.init_db()


def _band(score: int) -> str:
    if score >= 75:
        return "healthy"
    if score >= 55:
        return "watch"
    return "at_risk"


def _days_until(iso: str) -> int:
    return (date.fromisoformat(iso) - TODAY).days


def get_kpis() -> list[dict]:
    with SessionLocal() as s:
        rows = s.scalars(select(models.Kpi).order_by(models.Kpi.pk)).all()
    kpis = [
        {"label": r.label, "key": r.key, "value": r.value, "delta": r.delta,
         "good_direction": r.good_direction, "format": r.format}
        for r in rows
    ]
    # Move the headline ARR by the sum of approved-expansion uplifts (closed loop).
    arr_delta = sum(t["arr_delta"] for t in _adjustments_by_account().values())
    if arr_delta:
        for k in kpis:
            if k["key"] == "arr":
                k["value"] += arr_delta
    return kpis


def get_mrr_trend() -> list[dict]:
    with SessionLocal() as s:
        rows = s.scalars(select(models.MrrTrend).order_by(models.MrrTrend.pk)).all()
    return [
        {"month": r.month, "mrr": r.mrr, "new_mrr": r.new_mrr,
         "expansion_mrr": r.expansion_mrr, "churned_mrr": r.churned_mrr}
        for r in rows
    ]


def get_pipeline() -> list[dict]:
    with SessionLocal() as s:
        rows = s.scalars(select(models.PipelineStage).order_by(models.PipelineStage.pk)).all()
    return [{"stage": r.stage, "count": r.count, "value": r.value} for r in rows]


def get_forecast() -> list[dict]:
    with SessionLocal() as s:
        rows = s.scalars(select(models.ForecastPoint).order_by(models.ForecastPoint.pk)).all()
    return [
        {"quarter": r.quarter, "actual": r.actual, "projected": r.projected,
         "low": r.low, "high": r.high}
        for r in rows
    ]


def get_scenarios() -> list[dict]:
    with SessionLocal() as s:
        rows = s.scalars(select(models.Scenario).order_by(models.Scenario.pk)).all()
    return [
        {"name": r.name, "description": r.description, "ending_arr": r.ending_arr,
         "growth": r.growth, "probability": r.probability, "tone": r.tone}
        for r in rows
    ]


def get_accounts_base() -> list[dict]:
    """Raw accounts as seeded — no workflow adjustments. Used by workflow
    generation so the queue stays stable after a play is approved."""
    with SessionLocal() as s:
        rows = s.scalars(select(models.Account).order_by(models.Account.pk)).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "segment": r.segment,
            "stage": r.stage,
            "owner": r.owner,
            "arr": r.arr,
            "nrr": r.nrr,
            "health_score": r.health_score,
            "health": _band(r.health_score),
            "churn_risk": r.churn_risk,
            "expansion_potential": r.expansion_potential,
            "usage": r.usage,
            "seats": r.seats,
            "seats_active": r.seats_active,
            "renewal_date": r.renewal_date,
            "renewal_in_days": _days_until(r.renewal_date),
            "last_touch": r.last_touch,
        }
        for r in rows
    ]


def _adjustments_by_account() -> dict[str, dict]:
    """Sum every approved workflow's deltas per account name."""
    totals: dict[str, dict] = {}
    with SessionLocal() as s:
        for adj in s.scalars(select(models.AccountAdjustment)).all():
            t = totals.setdefault(adj.account, {
                "arr_delta": 0, "churn_risk_delta": 0.0, "health_delta": 0,
                "usage_delta": 0, "seats_delta": 0, "seats_active_delta": 0,
                "expansion_delta": 0,
            })
            t["arr_delta"] += adj.arr_delta
            t["churn_risk_delta"] += adj.churn_risk_delta
            t["health_delta"] += adj.health_delta
            t["usage_delta"] += adj.usage_delta
            t["seats_delta"] += adj.seats_delta
            t["seats_active_delta"] += adj.seats_active_delta
            t["expansion_delta"] += adj.expansion_delta
    return totals


def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def get_accounts() -> list[dict]:
    """Accounts with approved-workflow adjustments overlaid (the closed loop)."""
    accounts = get_accounts_base()
    adjustments = _adjustments_by_account()
    if not adjustments:
        return accounts
    for a in accounts:
        adj = adjustments.get(a["name"])
        if not adj:
            continue
        a["arr"] = max(0, a["arr"] + adj["arr_delta"])
        a["churn_risk"] = round(_clamp(a["churn_risk"] + adj["churn_risk_delta"], 0.0, 1.0), 2)
        a["health_score"] = int(_clamp(a["health_score"] + adj["health_delta"], 0, 100))
        a["health"] = _band(a["health_score"])
        a["usage"] = int(_clamp(a["usage"] + adj["usage_delta"], 0, 100))
        a["seats"] = max(0, a["seats"] + adj["seats_delta"])
        a["seats_active"] = int(_clamp(a["seats_active"] + adj["seats_active_delta"], 0, a["seats"]))
        a["expansion_potential"] = max(0, a["expansion_potential"] + adj["expansion_delta"])
    return accounts


def get_workflows() -> list[dict]:
    # Generated from live accounts each request, with persisted operator decisions
    # overlaid. Imported lazily to avoid an import cycle (workflows imports data).
    from . import workflows
    return workflows.list_workflows()


def get_deals() -> list[dict]:
    with SessionLocal() as s:
        rows = s.scalars(select(models.Deal).order_by(models.Deal.pk)).all()
    return [
        {
            "id": r.id, "name": r.name, "account": r.account, "type": r.type,
            "segment": r.segment, "owner": r.owner, "amount": r.amount,
            "stage": r.stage, "age_days": r.age_days, "days_to_close": r.days_to_close,
            "last_activity_days": r.last_activity_days, "has_next_step": r.has_next_step,
            "multithreaded": r.multithreaded, "competitor": r.competitor,
            "pushed_count": r.pushed_count,
        }
        for r in rows
    ]


def get_glossary() -> dict[str, str]:
    with SessionLocal() as s:
        rows = s.scalars(select(models.GlossaryTerm).order_by(models.GlossaryTerm.pk)).all()
    return {r.term: r.definition for r in rows}


def dashboard_payload() -> dict:
    """Everything the frontend needs to render, in one call."""
    return {
        "today": TODAY.isoformat(),
        "kpis": get_kpis(),
        "mrr_trend": get_mrr_trend(),
        "pipeline": get_pipeline(),
        "accounts": get_accounts(),
        "workflows": get_workflows(),
        "forecast": get_forecast(),
        "scenarios": get_scenarios(),
        "glossary": get_glossary(),
    }
