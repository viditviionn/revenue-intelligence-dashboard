"""Derive layer — the 'warehouse' that computes composite fields from joins.

Every function here takes real columns from one or more subsystem exports (see
:mod:`subsystems`) plus CRM facts, and returns a field the dashboard needs. None
of these values are stored upstream; they're computed from the joins, exactly as
a data team would derive health/NRR/usage in a warehouse.
"""
from __future__ import annotations

from datetime import date, timedelta


def usage_index(product: dict, billing: dict | None) -> int:
    """0–100 product-engagement index from telemetry + licensed seats.

    Blends seat adoption (active users ÷ licensed seats), feature breadth, and
    login frequency.
    """
    seats = billing["seats_licensed"] if billing else 0
    adoption = product["active_users_30d"] / seats if seats else 0
    feature_ratio = product["features_used"] / 12
    login_norm = min(1.0, product["logins_30d"] / (product["seats_active"] * 20)) \
        if product["seats_active"] else 0
    idx = 100 * (0.5 * adoption + 0.3 * feature_ratio + 0.2 * login_norm)
    return max(0, min(100, round(idx)))


def nrr(billing: dict | None) -> float:
    """Net revenue retention = current MRR ÷ MRR twelve months ago."""
    if not billing or not billing["prior_mrr"]:
        return 1.0
    return round(billing["mrr"] / billing["prior_mrr"], 2)


def renewal_date(billing: dict | None, today: date) -> str:
    """Contract renewal = start + term (months ≈ 30 days). Falls back to +1yr."""
    if not billing:
        return (today + timedelta(days=365)).isoformat()
    start = date.fromisoformat(billing["contract_start"])
    return (start + timedelta(days=billing["term_months"] * 30)).isoformat()


def health_score(usage: int, nps: int, nrr_val: float, churn: float, support: dict | None) -> int:
    """0–100 composite: product usage + support health + retention + churn."""
    tickets = support["open_tickets"] if support else 0
    escalations = support["escalations_90d"] if support else 0
    nps_component = nps / 10 * 100                                  # nps 0–10 → 0–100
    nrr_component = max(0, min(100, (nrr_val - 0.7) / 0.7 * 100))
    churn_component = (1 - churn) * 100
    support_component = 100 - min(100, tickets * 10 + escalations * 20)
    score = (0.35 * usage + 0.20 * nps_component + 0.15 * nrr_component
             + 0.15 * churn_component + 0.15 * support_component)
    return max(0, min(100, round(score)))


def lifecycle_stage(tenure_days: int, usage: int, renewal_in_days: int, expansion_potential: int) -> str:
    """Where the account sits in its journey, from tenure + adoption + renewal."""
    if tenure_days < 90:
        return "Onboarding"
    if usage < 50:
        return "Adopting"
    if 0 <= renewal_in_days <= 60:
        return "Renewal"
    if expansion_potential > 0 and usage >= 80:
        return "Expanding"
    return "Established"


def deal_hygiene(sig: dict | None, today: date) -> dict:
    """Map CRM deal-signal columns to the risk model's inputs."""
    if not sig:
        return {"days_to_close": 30, "last_activity_days": 30, "has_next_step": False,
                "multithreaded": False, "competitor": False, "pushed_count": 0}
    close = date.fromisoformat(sig["expected_close_date"])
    activity = date.fromisoformat(sig["last_activity_date"])
    return {
        "days_to_close": (close - today).days,
        "last_activity_days": (today - activity).days,
        "has_next_step": bool(sig["next_step_date"]),
        "multithreaded": sig["contacts_engaged"] > 1,
        "competitor": sig["competitor"] == "Yes",
        "pushed_count": sig["stage_changes"],
    }
