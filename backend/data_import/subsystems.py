"""Readers for the generated subsystem exports — one function per system of record.

Each returns a dict keyed by the join key (``account`` for account-level systems,
``opportunity_id`` for deal-level), with values coerced to their real types. The
importer joins these against the Maven CRM data; :mod:`derive` computes the
composite fields (usage index, NRR, health, lifecycle, deal hygiene) from them.
"""
from __future__ import annotations

import csv
from pathlib import Path

_DIR = Path(__file__).resolve().parent / "subsystems"


def _read(name: str) -> list[dict]:
    with open(_DIR / name, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def billing_by_account() -> dict[str, dict]:
    return {r["account"]: {
        "contract_type": r["contract_type"],
        "seats_licensed": int(r["seats_licensed"]),
        "mrr": int(r["mrr"]),
        "prior_mrr": int(r["prior_mrr"]),
        "term_months": int(r["term_months"]),
        "contract_start": r["contract_start"],
    } for r in _read("billing.csv")}


def product_by_account() -> dict[str, dict]:
    return {r["account"]: {
        "active_users_30d": int(r["active_users_30d"]),
        "logins_30d": int(r["logins_30d"]),
        "features_used": int(r["features_used"]),
        "seats_active": int(r["seats_active"]),
    } for r in _read("product_usage.csv")}


def support_by_account() -> dict[str, dict]:
    return {r["account"]: {
        "open_tickets": int(r["open_tickets"]),
        "escalations_90d": int(r["escalations_90d"]),
        "nps": int(r["nps"]),
        "last_touch_date": r["last_touch_date"],
    } for r in _read("support.csv")}


def deal_signals_by_opp() -> dict[str, dict]:
    return {r["opportunity_id"]: {
        "expected_close_date": r["expected_close_date"],
        "last_activity_date": r["last_activity_date"],
        "next_step_date": r["next_step_date"],
        "competitor": r["competitor"],
        "contacts_engaged": int(r["contacts_engaged"]),
        "stage_changes": int(r["stage_changes"]),
    } for r in _read("deal_signals.csv")}
