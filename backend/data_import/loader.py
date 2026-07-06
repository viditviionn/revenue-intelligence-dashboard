"""Write normalized Account/Deal rows into atlas.db.

Sources (``source_maven``, a future ``source_ghl``…) produce rows already in the
project's column shape; this module just assigns the public string ids
(``acct_001``, ``deal_001``) and replaces the ``accounts`` and ``deals`` tables.

Only those two tables are touched — KPIs, forecast, glossary, workflows, etc.
keep their seeded values. (Note: the ARR KPI is therefore not recomputed from
imported accounts; see the README follow-up.)
"""
from __future__ import annotations

from sqlalchemy import delete, select

from app import data, models, seed
from app.db import SessionLocal

# Columns the loader expects each source to provide (id is assigned here).
_ACCOUNT_FIELDS = (
    "name", "segment", "stage", "owner", "arr", "nrr", "health_score",
    "churn_risk", "expansion_potential", "usage", "seats", "seats_active",
    "renewal_date", "last_touch",
)
_DEAL_FIELDS = (
    "name", "account", "type", "segment", "owner", "amount", "stage",
    "age_days", "days_to_close", "last_activity_days", "has_next_step",
    "multithreaded", "competitor", "pushed_count",
)


def replace_accounts_and_deals(accounts: list[dict], deals: list[dict]) -> None:
    """Wipe and reinsert the accounts + deals tables from normalized rows."""
    seed.init_db()  # ensure schema exists / base tables seeded
    with SessionLocal() as s:
        s.execute(delete(models.Deal))
        s.execute(delete(models.Account))

        for i, a in enumerate(accounts, start=1):
            s.add(models.Account(id=f"acct_{i:03d}", **{k: a[k] for k in _ACCOUNT_FIELDS}))
        for i, d in enumerate(deals, start=1):
            s.add(models.Deal(id=f"deal_{i:03d}", **{k: d[k] for k in _DEAL_FIELDS}))

        s.commit()


def recompute_kpis(overrides: dict | None = None) -> dict:
    """Recompute the headline KPIs from the imported data so the top strip matches.

    Values:
      - ARR             = Σ account ARR
      - Active Accounts = account count
      - NRR             = ARR-weighted mean of per-account NRR
      - Gross Churn     = book-wide Won/Lost ratio (from ``overrides``), else the
                          ARR-weighted mean of per-account churn risk

    Deltas (vs last quarter): taken from ``overrides['deltas']`` when the source
    supplies real quarter-over-quarter history; otherwise the seeded deltas are
    left untouched.
    """
    overrides = overrides or {}
    accts = data.get_accounts()
    total_arr = sum(a["arr"] for a in accts)
    active = len(accts)
    nrr = sum(a["nrr"] * a["arr"] for a in accts) / total_arr if total_arr else 0.0
    gross_churn = sum(a["churn_risk"] * a["arr"] for a in accts) / total_arr if total_arr else 0.0

    values = {
        "arr": float(total_arr),
        "active_accounts": float(active),
        "nrr": round(nrr, 3),
        "gross_churn": round(overrides.get("gross_churn_value", round(gross_churn, 3)), 3),
    }
    deltas = overrides.get("deltas", {})

    with SessionLocal() as s:
        for key, value in values.items():
            row = s.scalar(select(models.Kpi).where(models.Kpi.key == key))
            if row is not None:
                row.value = value
                if key in deltas:
                    row.delta = deltas[key]
        s.commit()
    return {"values": values, "deltas": deltas}
