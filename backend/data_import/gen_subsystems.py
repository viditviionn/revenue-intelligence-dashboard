"""Generate one CSV per upstream subsystem, keyed to the Maven accounts/deals.

In a real revenue-intelligence stack the dashboard's fields come from several
systems of record — the CRM (Maven), plus billing, product analytics, support,
and CRM deal-hygiene. We don't have real exports from those systems joined to
Maven's 85 accounts, so this script *materializes* one plausible export per
subsystem, keyed by ``account`` (or ``opportunity_id``) so the importer can do
real joins and real derivations instead of synthesizing at read time.

The output CSVs are committed and behave exactly like real exports: joinable,
inspectable, hand-editable. Regenerate with:

    python -m data_import.gen_subsystems

Values are deterministic (seeded per account/opportunity) so regeneration is
reproducible. Dates are anchored to the generation date so renewals/activity
read as current; edit the CSVs directly to pin specific accounts.
"""
from __future__ import annotations

import csv
from datetime import date, timedelta
from pathlib import Path

from . import synth

_MAVEN = Path(__file__).resolve().parent / "maven"
_OUT = Path(__file__).resolve().parent / "subsystems"

_OPEN_STAGES = ("Prospecting", "Engaging")


def _read(name: str) -> list[dict]:
    with open(_MAVEN / name, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def _to_int(s: str, default: int = 0) -> int:
    try:
        return int(float(s))
    except (TypeError, ValueError):
        return default


def _write(name: str, fieldnames: list[str], rows: list[dict]) -> None:
    _OUT.mkdir(exist_ok=True)
    with open(_OUT / name, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)


def generate(today: date | None = None) -> dict[str, int]:
    today = today or date.today()
    accounts = _read("accounts.csv")
    pipeline = _read("sales_pipeline.csv")

    billing_rows, product_rows, support_rows = [], [], []

    for a in accounts:
        name = a["account"]
        employees = _to_int(a["employees"])
        r = synth.rng("subsys", name)

        # --- Billing / Subscription ------------------------------------------
        seats_licensed = max(10, min(1000, employees // 15 or 10))
        contract_type = r.choice(["Monthly", "Annual", "Annual", "Multi-year"])
        term_months = {"Monthly": 1, "Annual": 12, "Multi-year": r.choice([24, 36])}[contract_type]
        # Anchor the renewal near "today" so the book looks current; back out the
        # contract start from renewal minus the term.
        renewal_offset = r.randint(-20, 400)
        contract_start = today + timedelta(days=renewal_offset - term_months * 30)
        mrr = seats_licensed * r.randint(40, 220)
        nrr = round(r.uniform(0.85, 1.40), 2)
        prior_mrr = max(1, round(mrr / nrr))
        billing_rows.append({
            "account": name,
            "contract_type": contract_type,
            "seats_licensed": seats_licensed,
            "mrr": mrr,
            "prior_mrr": prior_mrr,
            "term_months": term_months,
            "contract_start": contract_start.isoformat(),
        })

        # --- Product analytics / telemetry -----------------------------------
        engagement = r.randint(20, 96)  # underlying engagement level
        seats_active = max(1, round(seats_licensed * engagement / 100 * r.uniform(0.7, 1.0)))
        active_users_30d = max(1, round(seats_active * r.uniform(0.6, 1.0)))
        features_used = r.randint(1, 12)
        logins_30d = active_users_30d * r.randint(4, 30)
        product_rows.append({
            "account": name,
            "active_users_30d": active_users_30d,
            "logins_30d": logins_30d,
            "features_used": features_used,
            "seats_active": seats_active,
        })

        # --- Support / Success -----------------------------------------------
        support_rows.append({
            "account": name,
            "open_tickets": r.choice([0, 0, 1, 1, 2, 3, 5]),
            "escalations_90d": r.choice([0, 0, 0, 1, 2]),
            "nps": r.randint(2, 10),
            "last_touch_date": (today - timedelta(days=r.randint(3, 40))).isoformat(),
        })

    # --- CRM deal hygiene (per open opportunity) -----------------------------
    deal_rows = []
    for row in pipeline:
        if row["deal_stage"] not in _OPEN_STAGES:
            continue
        opp = row["opportunity_id"]
        r = synth.rng("deal", opp)
        has_next = r.random() > 0.35
        deal_rows.append({
            "opportunity_id": opp,
            "expected_close_date":
                (today + timedelta(days=r.choice([-3, 5, 7, 9, 10, 12, 14, 16, 18, 20, 25, 28, 30]))).isoformat(),
            "last_activity_date": (today - timedelta(days=r.randint(1, 34))).isoformat(),
            "next_step_date": (today + timedelta(days=r.randint(2, 20))).isoformat() if has_next else "",
            "competitor": "Yes" if r.random() < 0.25 else "No",
            "contacts_engaged": r.choice([1, 1, 2, 2, 3, 4]),
            "stage_changes": r.choice([0, 0, 0, 1, 1, 2]),
        })

    _write("billing.csv",
           ["account", "contract_type", "seats_licensed", "mrr", "prior_mrr", "term_months", "contract_start"],
           billing_rows)
    _write("product_usage.csv",
           ["account", "active_users_30d", "logins_30d", "features_used", "seats_active"],
           product_rows)
    _write("support.csv",
           ["account", "open_tickets", "escalations_90d", "nps", "last_touch_date"],
           support_rows)
    _write("deal_signals.csv",
           ["opportunity_id", "expected_close_date", "last_activity_date", "next_step_date",
            "competitor", "contacts_engaged", "stage_changes"],
           deal_rows)

    return {"billing": len(billing_rows), "product_usage": len(product_rows),
            "support": len(support_rows), "deal_signals": len(deal_rows)}


if __name__ == "__main__":
    counts = generate()
    print("Generated subsystem exports:")
    for name, n in counts.items():
        print(f"  {name}.csv: {n} rows")
