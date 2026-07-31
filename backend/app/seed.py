"""Seed data + first-run database initialization.

These constants are the canonical dataset. On first import of :mod:`app.data`
the tables are created and, if empty, populated from here. Editing a value here
only takes effect on a fresh database — delete ``atlas.db`` (or call
``init_db(force=True)``) to reseed.
"""
from __future__ import annotations

from sqlalchemy import inspect, select, text

from .db import Base, SessionLocal, engine
from . import models

# --- Plain-English definitions for every metric on the dashboard ---------------
# Insertion order is preserved (via the table's autoincrement pk) so the glossary
# renders and grounds the AI in the same order it always did.
GLOSSARY: dict[str, str] = {
    "arr": "Annual Recurring Revenue — the annualized value of all active subscriptions.",
    "mrr": "Monthly Recurring Revenue — recognized subscription revenue in a given month.",
    "nrr": "Net Revenue Retention — revenue from existing customers over the trailing 12 "
    "months including expansion and minus churn/contraction. Above 100% means the existing "
    "base is growing on its own.",
    "gross_churn": "Gross Churn — the share of recurring revenue lost to cancellations and "
    "downgrades over the trailing twelve months. Lower is better.",
    "active_accounts": "Active Accounts — customers with at least one paid, in-use subscription.",
    "health_score": "Health Score — a 0–100 composite of product usage, NRR, renewal "
    "proximity, and engagement recency. 75+ is healthy, 55–74 is watch, below 55 is at risk.",
    "churn_risk": "Churn Risk — the model's estimated probability that an account does not "
    "renew at its next renewal date.",
    "expansion_potential": "Expansion Potential — estimated additional ARR available from an "
    "account through upsell or seat growth.",
    "usage": "Usage — a 0–100 index of product engagement (logins, active features, seat "
    "activation).",
    "segment": "Segment — company size band: SMB, Mid-Market, or Enterprise.",
    "stage": "Lifecycle Stage — where the account is in its journey: Onboarding, Adopting, "
    "Established, Expanding, or Renewal.",
    "renewal": "Renewal — days until the contract's next renewal date. Inside 14 days is "
    "urgent; inside 45 is approaching.",
    "pipeline": "Open Pipeline — weighted value of in-flight new-business opportunities by stage.",
}

KPIS = [
    {"label": "Annual Recurring Revenue", "key": "arr", "value": 14_820_000, "delta": 0.083,
     "good_direction": "up", "format": "currency"},
    {"label": "Net Revenue Retention", "key": "nrr", "value": 1.118, "delta": 0.021,
     "good_direction": "up", "format": "percent"},
    {"label": "Gross Churn (TTM)", "key": "gross_churn", "value": 0.071, "delta": -0.012,
     "good_direction": "down", "format": "percent"},
    {"label": "Active Accounts", "key": "active_accounts", "value": 482, "delta": 0.044,
     "good_direction": "up", "format": "number"},
]

MRR_TREND = [
    {"month": "Jan", "mrr": 1_012_000, "new_mrr": 58_000, "expansion_mrr": 31_000, "churned_mrr": -22_000},
    {"month": "Feb", "mrr": 1_058_000, "new_mrr": 61_000, "expansion_mrr": 29_000, "churned_mrr": -44_000},
    {"month": "Mar", "mrr": 1_104_000, "new_mrr": 67_000, "expansion_mrr": 35_000, "churned_mrr": -56_000},
    {"month": "Apr", "mrr": 1_141_000, "new_mrr": 54_000, "expansion_mrr": 41_000, "churned_mrr": -58_000},
    {"month": "May", "mrr": 1_189_000, "new_mrr": 72_000, "expansion_mrr": 38_000, "churned_mrr": -62_000},
    {"month": "Jun", "mrr": 1_235_000, "new_mrr": 69_000, "expansion_mrr": 44_000, "churned_mrr": -67_000},
]

PIPELINE = [
    {"stage": "Qualified", "count": 64, "value": 3_840_000},
    {"stage": "Discovery", "count": 41, "value": 2_870_000},
    {"stage": "Proposal", "count": 23, "value": 1_955_000},
    {"stage": "Negotiation", "count": 12, "value": 1_320_000},
    {"stage": "Commit", "count": 7, "value": 910_000},
]

FORECAST = [
    {"quarter": "Q1 '25", "actual": 11_200_000, "projected": 11_200_000, "low": 11_200_000, "high": 11_200_000},
    {"quarter": "Q2 '25", "actual": 11_950_000, "projected": 11_950_000, "low": 11_950_000, "high": 11_950_000},
    {"quarter": "Q3 '25", "actual": 12_780_000, "projected": 12_780_000, "low": 12_780_000, "high": 12_780_000},
    {"quarter": "Q4 '25", "actual": 13_690_000, "projected": 13_690_000, "low": 13_690_000, "high": 13_690_000},
    {"quarter": "Q1 '26", "actual": 14_820_000, "projected": 14_820_000, "low": 14_820_000, "high": 14_820_000},
    {"quarter": "Q2 '26", "actual": None, "projected": 15_910_000, "low": 15_510_000, "high": 16_280_000},
    {"quarter": "Q3 '26", "actual": None, "projected": 17_140_000, "low": 16_360_000, "high": 17_920_000},
    {"quarter": "Q4 '26", "actual": None, "projected": 18_530_000, "low": 17_240_000, "high": 19_810_000},
]

SCENARIOS = [
    {"name": "Upside", "description": "Top expansion plays land and at-risk renewals are saved.",
     "ending_arr": 19_810_000, "growth": 0.336, "probability": 0.20, "tone": "good"},
    {"name": "Base", "description": "Weighted pipeline converts at trailing rates; NRR holds at 112%.",
     "ending_arr": 18_530_000, "growth": 0.25, "probability": 0.55, "tone": "base"},
    {"name": "Downside", "description": "Two enterprise renewals slip and SMB churn ticks up.",
     "ending_arr": 17_240_000, "growth": 0.163, "probability": 0.25, "tone": "bad"},
]

# (name, segment, stage, owner, arr, nrr, health_score, churn_risk, expansion, usage,
#  renewal, seats, seats_active, last_touch)
_ACCOUNT_SEEDS = [
    ("Northwind Logistics", "Enterprise", "Renewal", "Priya Nair", 612_000, 0.94, 48, 0.62, 80_000, 41, "2026-07-09", 540, 198, "2026-05-28"),
    ("Cobalt Health", "Enterprise", "Established", "Marcus Lee", 548_000, 1.21, 88, 0.07, 140_000, 86, "2026-11-30", 410, 372, "2026-06-11"),
    ("Harbor Freight Co", "Mid-Market", "Expanding", "Dana Whitfield", 196_000, 1.34, 91, 0.05, 96_000, 90, "2027-01-15", 180, 171, "2026-06-14"),
    ("Sable & Crane", "Mid-Market", "Renewal", "Priya Nair", 142_000, 0.88, 52, 0.55, 0, 38, "2026-06-30", 120, 44, "2026-05-19"),
    ("Vertex Manufacturing", "Enterprise", "Adopting", "Marcus Lee", 430_000, 1.02, 67, 0.24, 70_000, 58, "2026-09-22", 360, 214, "2026-06-08"),
    ("Lumen Retail Group", "Enterprise", "Expanding", "Dana Whitfield", 388_000, 1.28, 84, 0.09, 120_000, 81, "2026-12-04", 300, 268, "2026-06-13"),
    ("Pinecrest Financial", "Mid-Market", "Established", "Sam Okafor", 168_000, 1.07, 73, 0.18, 34_000, 70, "2026-08-17", 140, 109, "2026-06-02"),
    ("Atlas Robotics", "Mid-Market", "Onboarding", "Sam Okafor", 88_000, 1.00, 61, 0.30, 22_000, 49, "2027-02-28", 90, 38, "2026-06-10"),
    ("Greywater Utilities", "Enterprise", "Renewal", "Marcus Lee", 503_000, 0.91, 44, 0.68, 0, 33, "2026-07-01", 470, 142, "2026-05-12"),
    ("Maple & Co Accounting", "SMB", "Established", "Sam Okafor", 42_000, 1.05, 78, 0.14, 9_000, 74, "2026-10-09", 40, 33, "2026-06-06"),
    ("Brightline Media", "Mid-Market", "Adopting", "Dana Whitfield", 134_000, 0.97, 59, 0.36, 18_000, 52, "2026-08-03", 110, 61, "2026-05-30"),
    ("Quartz Semiconductor", "Enterprise", "Expanding", "Priya Nair", 661_000, 1.39, 93, 0.04, 180_000, 92, "2027-03-11", 520, 491, "2026-06-15"),
    ("Riverside Clinics", "Mid-Market", "Established", "Marcus Lee", 158_000, 1.09, 76, 0.15, 40_000, 72, "2026-09-05", 130, 101, "2026-06-09"),
    ("Onyx Capital", "Enterprise", "Renewal", "Priya Nair", 472_000, 0.99, 64, 0.28, 55_000, 63, "2026-07-21", 380, 247, "2026-06-04"),
    ("Foundry Apparel", "SMB", "Adopting", "Sam Okafor", 36_000, 0.92, 50, 0.49, 0, 40, "2026-07-15", 35, 14, "2026-05-22"),
    ("Cedar Point Hotels", "Mid-Market", "Expanding", "Dana Whitfield", 211_000, 1.31, 87, 0.06, 78_000, 83, "2026-12-19", 175, 159, "2026-06-12"),
    ("Solstice Energy", "Enterprise", "Adopting", "Marcus Lee", 397_000, 1.04, 69, 0.22, 64_000, 60, "2026-10-27", 340, 205, "2026-06-07"),
    ("Birch & Vine", "SMB", "Established", "Sam Okafor", 29_000, 1.12, 80, 0.11, 7_000, 77, "2026-11-02", 28, 24, "2026-06-05"),
    ("Tidewater Shipping", "Enterprise", "Renewal", "Priya Nair", 534_000, 0.96, 57, 0.41, 30_000, 55, "2026-07-28", 450, 233, "2026-05-31"),
    ("Halcyon Software", "Mid-Market", "Expanding", "Dana Whitfield", 187_000, 1.27, 85, 0.08, 62_000, 82, "2027-01-30", 150, 138, "2026-06-13"),
    ("Aspen Biotech", "Enterprise", "Established", "Marcus Lee", 456_000, 1.14, 81, 0.10, 95_000, 79, "2026-12-12", 360, 311, "2026-06-10"),
    ("Crescent Mobility", "Mid-Market", "Adopting", "Sam Okafor", 121_000, 0.95, 56, 0.38, 15_000, 50, "2026-08-25", 100, 52, "2026-05-27"),
    ("Ironwood Construction", "Mid-Market", "Renewal", "Priya Nair", 176_000, 0.90, 53, 0.52, 0, 44, "2026-07-06", 145, 63, "2026-05-20"),
    ("Meridian Insurance", "Enterprise", "Expanding", "Dana Whitfield", 589_000, 1.33, 90, 0.05, 160_000, 88, "2027-02-14", 480, 441, "2026-06-15"),
]

WORKFLOWS = [
    {"id": "wf_2041", "kind": "churn_save", "title": "Churn-save play for Greywater Utilities",
     "account": "Greywater Utilities", "confidence": 0.86, "impact": -503_000, "status": "awaiting_review",
     "created_ago": "12m ago",
     "summary": "Usage dropped 31% over 60 days and the executive sponsor left in May. Renewal is 14 "
     "days out with no mutual close plan on file.",
     "recommended_action": "Escalate to a save play: schedule an exec business review, surface the "
     "migration-blocker ticket, and offer a 2-month success extension.",
     "steps": [
         {"label": "Detect risk", "detail": "Usage + sponsor-change signals crossed threshold", "done": True},
         {"label": "Assemble context", "detail": "Pulled 90d usage, support tickets, contract terms", "done": True},
         {"label": "Draft save play", "detail": "Generated EBR agenda + extension offer", "done": True},
         {"label": "Operator review", "detail": "Awaiting AE approval before outreach", "done": False},
         {"label": "Execute", "detail": "Send sequence + book EBR", "done": False},
     ]},
    {"id": "wf_2042", "kind": "expansion", "title": "Seat expansion at Quartz Semiconductor",
     "account": "Quartz Semiconductor", "confidence": 0.79, "impact": 180_000, "status": "awaiting_review",
     "created_ago": "34m ago",
     "summary": "94% of seats active with a 3-week provisioning waitlist. Two new business units "
     "onboarded last quarter. NRR trending 139%.",
     "recommended_action": "Generate a 120-seat expansion quote with usage evidence and a tailored ROI "
     "one-pager for the champion.",
     "steps": [
         {"label": "Detect signal", "detail": "Seat saturation + new-BU adoption", "done": True},
         {"label": "Size opportunity", "detail": "Modeled 120 incremental seats", "done": True},
         {"label": "Draft quote + ROI", "detail": "Generated quote and champion deck", "done": True},
         {"label": "Operator review", "detail": "Awaiting AE approval", "done": False},
         {"label": "Execute", "detail": "Send to champion", "done": False},
     ]},
    {"id": "wf_2043", "kind": "renewal_prep", "title": "Renewal prep for Onyx Capital",
     "account": "Onyx Capital", "confidence": 0.72, "impact": 472_000, "status": "running",
     "created_ago": "1h ago",
     "summary": "Renewal in 34 days. Health is mixed (64). Agent is compiling a renewal brief and "
     "flagging two unresolved security-review items.",
     "recommended_action": "Compile renewal brief, attach updated SOC 2 report, pre-draft a flat renewal "
     "with an optional premium-support upsell.",
     "steps": [
         {"label": "Detect milestone", "detail": "Renewal window opened", "done": True},
         {"label": "Assemble brief", "detail": "Compiling usage, NPS, open tickets", "done": True},
         {"label": "Draft renewal", "detail": "Generating renewal + upsell options", "done": False},
         {"label": "Operator review", "detail": "Pending", "done": False},
     ]},
    {"id": "wf_2044", "kind": "onboarding_nudge", "title": "Onboarding nudge for Foundry Apparel",
     "account": "Foundry Apparel", "confidence": 0.68, "impact": -36_000, "status": "approved",
     "created_ago": "3h ago",
     "summary": "Only 14 of 35 seats activated 40 days post-kickoff. First-value milestone not reached.",
     "recommended_action": "Trigger a 3-touch activation sequence to admins and book a guided setup session.",
     "steps": [
         {"label": "Detect stall", "detail": "Activation below 50% at day 40", "done": True},
         {"label": "Draft sequence", "detail": "Generated 3-touch activation plan", "done": True},
         {"label": "Operator review", "detail": "Approved by Sam Okafor", "done": True},
         {"label": "Execute", "detail": "Sequence sending", "done": True},
     ]},
    {"id": "wf_2045", "kind": "churn_save", "title": "Churn-save play for Ironwood Construction",
     "account": "Ironwood Construction", "confidence": 0.74, "impact": -176_000, "status": "queued",
     "created_ago": "5h ago",
     "summary": "NRR slipped to 90% and the renewal is 19 days out. Last meaningful touch was 28 days ago.",
     "recommended_action": "Awaiting capacity — agent will assemble a save play and route to Priya Nair.",
     "steps": [
         {"label": "Detect risk", "detail": "NRR decline + stale engagement", "done": True},
         {"label": "Assemble context", "detail": "Queued", "done": False},
         {"label": "Draft save play", "detail": "Queued", "done": False},
         {"label": "Operator review", "detail": "Queued", "done": False},
     ]},
]

# Open opportunities for the Deal Inspector. A mix of expansion (on existing
# accounts) and new-business deals, with the signals a deterministic risk model
# and the AI assessment reason over.
# keys: name, account (None=new logo), type, segment, owner, amount, stage,
#       age_days, days_to_close, last_activity_days, has_next_step,
#       multithreaded, competitor, pushed_count
DEALS = [
    {"name": "Quartz Semiconductor — 120-seat expansion", "account": "Quartz Semiconductor", "type": "expansion", "segment": "Enterprise", "owner": "Priya Nair", "amount": 168_000, "stage": "Negotiation", "age_days": 52, "days_to_close": 18, "last_activity_days": 3, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 0},
    {"name": "Vantage Logistics — New", "account": None, "type": "new_business", "segment": "Enterprise", "owner": "Marcus Lee", "amount": 240_000, "stage": "Proposal", "age_days": 64, "days_to_close": 9, "last_activity_days": 21, "has_next_step": False, "multithreaded": False, "competitor": True, "pushed_count": 1},
    {"name": "Lumen Retail Group — Additional BU", "account": "Lumen Retail Group", "type": "expansion", "segment": "Enterprise", "owner": "Dana Whitfield", "amount": 120_000, "stage": "Discovery", "age_days": 41, "days_to_close": 30, "last_activity_days": 6, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 0},
    {"name": "Cobalt Health — Platform upgrade", "account": "Cobalt Health", "type": "expansion", "segment": "Enterprise", "owner": "Marcus Lee", "amount": 140_000, "stage": "Negotiation", "age_days": 70, "days_to_close": 5, "last_activity_days": 2, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 0},
    {"name": "Bridgepoint Capital — New", "account": None, "type": "new_business", "segment": "Enterprise", "owner": "Priya Nair", "amount": 310_000, "stage": "Qualified", "age_days": 96, "days_to_close": 12, "last_activity_days": 28, "has_next_step": False, "multithreaded": False, "competitor": True, "pushed_count": 2},
    {"name": "Cedar Point Hotels — Expansion", "account": "Cedar Point Hotels", "type": "expansion", "segment": "Mid-Market", "owner": "Dana Whitfield", "amount": 78_000, "stage": "Proposal", "age_days": 33, "days_to_close": 21, "last_activity_days": 5, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 0},
    {"name": "Atlas Robotics — Tier upgrade", "account": "Atlas Robotics", "type": "expansion", "segment": "Mid-Market", "owner": "Sam Okafor", "amount": 45_000, "stage": "Discovery", "age_days": 50, "days_to_close": 25, "last_activity_days": 16, "has_next_step": False, "multithreaded": False, "competitor": False, "pushed_count": 0},
    {"name": "Helios Manufacturing — New", "account": None, "type": "new_business", "segment": "Enterprise", "owner": "Marcus Lee", "amount": 420_000, "stage": "Commit", "age_days": 88, "days_to_close": -3, "last_activity_days": 9, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 1},
    {"name": "Meridian Insurance — Expansion", "account": "Meridian Insurance", "type": "expansion", "segment": "Enterprise", "owner": "Dana Whitfield", "amount": 160_000, "stage": "Negotiation", "age_days": 58, "days_to_close": 14, "last_activity_days": 4, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 0},
    {"name": "Tideway Bank — New", "account": None, "type": "new_business", "segment": "Enterprise", "owner": "Priya Nair", "amount": 280_000, "stage": "Discovery", "age_days": 110, "days_to_close": 20, "last_activity_days": 34, "has_next_step": False, "multithreaded": False, "competitor": True, "pushed_count": 1},
    {"name": "Halcyon Software — Add seats", "account": "Halcyon Software", "type": "expansion", "segment": "Mid-Market", "owner": "Dana Whitfield", "amount": 62_000, "stage": "Proposal", "age_days": 30, "days_to_close": 28, "last_activity_days": 7, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 0},
    {"name": "Pinecrest Financial — Module", "account": "Pinecrest Financial", "type": "expansion", "segment": "Mid-Market", "owner": "Sam Okafor", "amount": 34_000, "stage": "Negotiation", "age_days": 47, "days_to_close": 10, "last_activity_days": 12, "has_next_step": True, "multithreaded": False, "competitor": False, "pushed_count": 0},
    {"name": "Orchard Health — New", "account": None, "type": "new_business", "segment": "Mid-Market", "owner": "Sam Okafor", "amount": 96_000, "stage": "Proposal", "age_days": 72, "days_to_close": 7, "last_activity_days": 19, "has_next_step": False, "multithreaded": False, "competitor": True, "pushed_count": 2},
    {"name": "Aspen Biotech — Expansion", "account": "Aspen Biotech", "type": "expansion", "segment": "Enterprise", "owner": "Marcus Lee", "amount": 95_000, "stage": "Commit", "age_days": 61, "days_to_close": 6, "last_activity_days": 3, "has_next_step": True, "multithreaded": True, "competitor": False, "pushed_count": 0},
    {"name": "Solstice Energy — Upgrade", "account": "Solstice Energy", "type": "expansion", "segment": "Enterprise", "owner": "Marcus Lee", "amount": 64_000, "stage": "Qualified", "age_days": 84, "days_to_close": 16, "last_activity_days": 22, "has_next_step": False, "multithreaded": False, "competitor": False, "pushed_count": 1},
]


def _account_rows() -> list[models.Account]:
    rows = []
    for i, s in enumerate(_ACCOUNT_SEEDS, start=1):
        (name, segment, stage, owner, arr, nrr, score, churn, expansion, usage,
         renewal, seats, seats_active, last_touch) = s
        rows.append(models.Account(
            id=f"acct_{i:03d}", name=name, segment=segment, stage=stage, owner=owner,
            arr=arr, nrr=nrr, health_score=score, churn_risk=churn,
            expansion_potential=expansion, usage=usage, seats=seats,
            seats_active=seats_active, renewal_date=renewal, last_touch=last_touch,
        ))
    return rows


def _seed(session) -> None:
    """Insert every table's rows in seed order (pk autoincrement preserves it)."""
    session.add_all(models.Kpi(**k) for k in KPIS)
    session.add_all(models.MrrTrend(**m) for m in MRR_TREND)
    session.add_all(models.PipelineStage(**p) for p in PIPELINE)
    session.add_all(models.ForecastPoint(**f) for f in FORECAST)
    session.add_all(models.Scenario(**s) for s in SCENARIOS)
    session.add_all(_account_rows())
    session.add_all(models.Workflow(**w) for w in WORKFLOWS)
    session.add_all(
        models.Deal(id=f"deal_{i:03d}", **d) for i, d in enumerate(DEALS, start=1)
    )
    session.add_all(
        models.GlossaryTerm(term=t, definition=d) for t, d in GLOSSARY.items()
    )
    session.commit()


def _ensure_columns() -> None:
    """Lightweight, idempotent migration: add columns create_all() can't add to
    a table that already exists (e.g. workflow_states.artifact on an older DB)."""
    insp = inspect(engine)
    if "workflow_states" in insp.get_table_names():
        cols = {c["name"] for c in insp.get_columns("workflow_states")}
        if "artifact" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE workflow_states ADD COLUMN artifact JSON"))


def init_db(force: bool = False) -> None:
    """Create tables and seed them if empty. Idempotent; safe to call on every boot.

    Pass ``force=True`` to drop and rebuild everything (used for tests/reseeding).
    """
    if force:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    _ensure_columns()
    with SessionLocal() as session:
        already_seeded = session.execute(select(models.Kpi.pk).limit(1)).first()
        if not already_seeded:
            _seed(session)
