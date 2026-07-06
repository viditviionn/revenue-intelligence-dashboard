"""Deterministic synthesis for fields a CRM export doesn't carry.

Real CRMs (and the Maven dataset) give you the *deal* facts — amount, stage,
owner, dates — but not the SaaS relationship signals this dashboard is built on
(``churn_risk``, ``health_score``, ``usage``, ``nrr``, seat counts, renewal
dates) nor deal-hygiene flags (``multithreaded``, ``competitor``, …).

Rather than leave those blank (which would break the risk model, sentiment, and
anomaly detectors), we synthesize them **deterministically**: every value is a
pure function of a stable seed string (the account name or opportunity id), so an
import is fully reproducible and the same account always gets the same profile.
These are clearly *generated*, not real Maven data — see ``source_maven.py`` for
which fields are real vs. synthesized.
"""
from __future__ import annotations

import hashlib
import random


def rng(*seed_parts: str) -> random.Random:
    """A stable, process-independent RNG seeded from the given strings.

    Python's built-in ``hash()`` is salted per process, so we derive the seed
    from an MD5 digest to keep imports reproducible across runs.
    """
    seed_str = "|".join(seed_parts)
    digest = hashlib.md5(seed_str.encode("utf-8")).digest()
    return random.Random(int.from_bytes(digest[:8], "big"))


def account_signals(name: str, arr: int, employees: int) -> dict:
    """Synthesize the relationship-health profile for one account.

    Values are mildly correlated (high usage → higher health, lower churn risk)
    so the portfolio reads realistically rather than as noise.
    """
    r = rng("account", name)

    usage = r.randint(22, 96)
    # Health tracks usage with noise; churn risk moves inversely.
    health_score = max(30, min(97, round(usage * 0.7 + r.randint(5, 30))))
    churn_risk = round(max(0.03, min(0.72, (100 - usage) / 130 + r.uniform(-0.06, 0.10))), 2)
    nrr = round(r.uniform(0.86, 1.40), 2)
    expansion_potential = r.choice([0, 0, 7_000, 15_000, 34_000, 62_000, 95_000, 160_000])

    # Seats scale with company size; activation tracks usage.
    seats = max(10, min(600, employees // 20 or 10))
    seats_active = max(1, round(seats * usage / 100))

    return {
        "usage": usage,
        "health_score": health_score,
        "churn_risk": churn_risk,
        "nrr": nrr,
        "expansion_potential": expansion_potential,
        "seats": seats,
        "seats_active": seats_active,
    }


def account_dates(name: str, today) -> dict:
    """Synthesize renewal + last-touch dates relative to the dashboard's TODAY."""
    from datetime import timedelta

    r = rng("account-dates", name)
    renewal = today + timedelta(days=r.randint(-15, 400))
    last_touch = today - timedelta(days=r.randint(3, 40))
    return {
        "renewal_date": renewal.isoformat(),
        "last_touch": last_touch.isoformat(),
    }


def account_stage(name: str) -> str:
    return rng("account-stage", name).choice(
        ["Onboarding", "Adopting", "Established", "Expanding", "Renewal"]
    )


def deal_hygiene(opportunity_id: str, stage: str) -> dict:
    """Synthesize the deal-hygiene flags the risk model reads but Maven lacks."""
    r = rng("deal", opportunity_id)
    early = stage in ("Qualified", "Discovery")
    return {
        "last_activity_days": r.randint(1, 34),
        "has_next_step": r.random() > 0.35,
        "multithreaded": r.random() > (0.55 if early else 0.4),
        "competitor": r.random() < 0.25,
        "pushed_count": r.choice([0, 0, 0, 1, 1, 2]),
        # Open deals carry no close date in Maven; synthesize a plausible one.
        "days_to_close": r.choice([-3, 5, 7, 9, 10, 12, 14, 16, 18, 20, 25, 28, 30]),
    }
