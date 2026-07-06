"""IBM Telco Customer Churn → real churn rates for the accounts.

Keeps the Maven B2B book, but grounds each account's ``churn_risk`` in *actual*
churn outcomes from the IBM Telco dataset (7,043 real customers with a Yes/No
``Churn`` label). To keep it simple we reduce the dataset to its single strongest
churn driver — **Contract type** — and use each bucket's observed churn rate and
real customer mix:

    Month-to-month   42.7% churn   (55% of customers)
    One year         11.3% churn   (21%)
    Two year          2.8% churn   (24%)

Each account is assigned a contract bucket deterministically (weighted by the
real mix, seeded by name) and takes that bucket's observed churn rate, plus a
little jitter so accounts aren't identical. The dataset's overall churn rate
(26.5%) becomes the headline Gross Churn KPI.
"""
from __future__ import annotations

import collections
import csv
from pathlib import Path

from . import synth

_CSV = Path(__file__).resolve().parent / "telco" / "telco.csv"

# Contract buckets in descending churn order (used for the weighted pick).
_ORDER = ["Month-to-month", "One year", "Two year"]


def _load() -> tuple[float, dict[str, dict[str, float]]]:
    with open(_CSV, newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    total = len(rows)
    churned = sum(1 for r in rows if r["Churn"] == "Yes")
    tally: dict[str, list[int]] = collections.defaultdict(lambda: [0, 0])
    for r in rows:
        t = tally[r["Contract"]]
        t[0] += r["Churn"] == "Yes"
        t[1] += 1
    buckets = {c: {"rate": ch / tot, "share": tot / total} for c, (ch, tot) in tally.items()}
    return churned / total, buckets


_OVERALL_RATE, _BUCKETS = _load()


def overall_rate() -> float:
    """The dataset's real overall churn rate — the headline Gross Churn KPI."""
    return round(_OVERALL_RATE, 3)


def churn_for(name: str) -> float:
    """A real, grounded churn_risk for one account (deterministic per name)."""
    r = synth.rng("telco-churn", name)
    # Pick a contract bucket weighted by the dataset's real customer mix.
    x = r.random()
    cumulative = 0.0
    pick = _ORDER[-1]
    for contract in _ORDER:
        cumulative += _BUCKETS[contract]["share"]
        if x <= cumulative:
            pick = contract
            break
    base = _BUCKETS[pick]["rate"]
    jitter = r.uniform(-0.04, 0.06)
    return round(min(0.95, max(0.02, base + jitter)), 2)
