"""ORM models for the revenue-intelligence dataset.

Each model mirrors one of the record shapes the API used to hold as Python
constants. Derived fields that depend on "today" (account ``health`` band and
``renewal_in_days``) are intentionally *not* stored — they're computed at query
time in :mod:`app.data` so they stay correct if the reference date moves.

Every table carries an autoincrement ``pk`` used only to preserve seed/insertion
order; the public string identifiers (``acct_001``, ``wf_2041``, …) live in
their own columns to match the old payloads exactly.
"""
from __future__ import annotations

from sqlalchemy import JSON, Boolean, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class Kpi(Base):
    __tablename__ = "kpis"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    label: Mapped[str] = mapped_column(String)
    key: Mapped[str] = mapped_column(String, unique=True)
    value: Mapped[float] = mapped_column(Float)
    delta: Mapped[float] = mapped_column(Float)
    good_direction: Mapped[str] = mapped_column(String)
    format: Mapped[str] = mapped_column(String)


class MrrTrend(Base):
    __tablename__ = "mrr_trend"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    month: Mapped[str] = mapped_column(String)
    mrr: Mapped[int] = mapped_column(Integer)
    new_mrr: Mapped[int] = mapped_column(Integer)
    expansion_mrr: Mapped[int] = mapped_column(Integer)
    churned_mrr: Mapped[int] = mapped_column(Integer)


class PipelineStage(Base):
    __tablename__ = "pipeline"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    stage: Mapped[str] = mapped_column(String)
    count: Mapped[int] = mapped_column(Integer)
    value: Mapped[int] = mapped_column(Integer)


class ForecastPoint(Base):
    __tablename__ = "forecast"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quarter: Mapped[str] = mapped_column(String)
    actual: Mapped[int | None] = mapped_column(Integer, nullable=True)
    projected: Mapped[int] = mapped_column(Integer)
    low: Mapped[int] = mapped_column(Integer)
    high: Mapped[int] = mapped_column(Integer)


class Scenario(Base):
    __tablename__ = "scenarios"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String)
    description: Mapped[str] = mapped_column(String)
    ending_arr: Mapped[int] = mapped_column(Integer)
    growth: Mapped[float] = mapped_column(Float)
    probability: Mapped[float] = mapped_column(Float)
    tone: Mapped[str] = mapped_column(String)


class Account(Base):
    __tablename__ = "accounts"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id: Mapped[str] = mapped_column(String, unique=True)
    name: Mapped[str] = mapped_column(String)
    segment: Mapped[str] = mapped_column(String)
    stage: Mapped[str] = mapped_column(String)
    owner: Mapped[str] = mapped_column(String)
    arr: Mapped[int] = mapped_column(Integer)
    nrr: Mapped[float] = mapped_column(Float)
    health_score: Mapped[int] = mapped_column(Integer)
    churn_risk: Mapped[float] = mapped_column(Float)
    expansion_potential: Mapped[int] = mapped_column(Integer)
    usage: Mapped[int] = mapped_column(Integer)
    seats: Mapped[int] = mapped_column(Integer)
    seats_active: Mapped[int] = mapped_column(Integer)
    renewal_date: Mapped[str] = mapped_column(String)  # ISO date
    last_touch: Mapped[str] = mapped_column(String)  # ISO date


class Workflow(Base):
    __tablename__ = "workflows"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id: Mapped[str] = mapped_column(String, unique=True)
    kind: Mapped[str] = mapped_column(String)
    title: Mapped[str] = mapped_column(String)
    account: Mapped[str] = mapped_column(String)
    confidence: Mapped[float] = mapped_column(Float)
    impact: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String)
    created_ago: Mapped[str] = mapped_column(String)
    summary: Mapped[str] = mapped_column(String)
    recommended_action: Mapped[str] = mapped_column(String)
    # list[{"label": str, "detail": str, "done": bool}]
    steps: Mapped[list] = mapped_column(JSON)


class WorkflowState(Base):
    """Persisted operator decision + run record for a generated workflow.

    Workflows themselves are generated deterministically from live data each
    request (see ``app.workflows``); only the operator's decision is stored here,
    keyed by the workflow's stable id, so approvals/dismissals survive reloads.
    """
    __tablename__ = "workflow_states"
    workflow_id: Mapped[str] = mapped_column(String, primary_key=True)
    status: Mapped[str] = mapped_column(String)  # awaiting_review | approved | dismissed
    decided_at: Mapped[str] = mapped_column(String)
    run_log: Mapped[str | None] = mapped_column(String, nullable=True)
    # The generated deliverable (quote / brief / plan). See app.artifacts.
    artifact: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class AccountAdjustment(Base):
    """A reversible, read-time overlay applied to an account when a workflow is
    approved — the closed loop. One row per workflow; deltas are summed onto the
    seeded account so KPIs/forecast/anomalies move without mutating the seed.
    """
    __tablename__ = "account_adjustments"
    workflow_id: Mapped[str] = mapped_column(String, primary_key=True)
    account: Mapped[str] = mapped_column(String, index=True)
    arr_delta: Mapped[int] = mapped_column(Integer, default=0)
    churn_risk_delta: Mapped[float] = mapped_column(Float, default=0.0)
    health_delta: Mapped[int] = mapped_column(Integer, default=0)
    usage_delta: Mapped[int] = mapped_column(Integer, default=0)
    seats_delta: Mapped[int] = mapped_column(Integer, default=0)
    seats_active_delta: Mapped[int] = mapped_column(Integer, default=0)
    expansion_delta: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[str] = mapped_column(String)


class Deal(Base):
    __tablename__ = "deals"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id: Mapped[str] = mapped_column(String, unique=True)
    name: Mapped[str] = mapped_column(String)
    account: Mapped[str | None] = mapped_column(String, nullable=True)  # None = new logo
    type: Mapped[str] = mapped_column(String)
    segment: Mapped[str] = mapped_column(String)
    owner: Mapped[str] = mapped_column(String)
    amount: Mapped[int] = mapped_column(Integer)
    stage: Mapped[str] = mapped_column(String)
    age_days: Mapped[int] = mapped_column(Integer)
    days_to_close: Mapped[int] = mapped_column(Integer)
    last_activity_days: Mapped[int] = mapped_column(Integer)
    has_next_step: Mapped[bool] = mapped_column(Boolean)
    multithreaded: Mapped[bool] = mapped_column(Boolean)
    competitor: Mapped[bool] = mapped_column(Boolean)
    pushed_count: Mapped[int] = mapped_column(Integer)


class GlossaryTerm(Base):
    __tablename__ = "glossary"
    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    term: Mapped[str] = mapped_column(String, unique=True)
    definition: Mapped[str] = mapped_column(String)
