"""Maven Analytics 'CRM Sales Opportunities' → normalized Account/Deal rows.

Reads the four Maven CSVs in ``data_import/maven/`` and maps them onto the
project's schema. Fields fall into two buckets:

  REAL (from Maven):
    accounts → name, segment (bucketed from employees), owner (top agent),
               arr (sum of the account's Won close_value)
    deals    → name, account, owner (sales_agent), amount, stage

  REAL (from IBM Telco churn dataset — see :mod:`source_telco`):
    accounts → churn_risk (grounded in real contract-level churn rates)

  SYNTHESIZED (neither dataset has such a column — see :mod:`synth`):
    accounts → health_score, usage, nrr, expansion_potential, seats,
               seats_active, renewal_date, last_touch, lifecycle stage
    deals    → age hygiene flags, days_to_close, last_activity_days, etc.

Only *open* opportunities (Engaging / Prospecting) become deals; Won/Lost are
closed history and are used only to derive each account's booked ARR.
"""
from __future__ import annotations

import csv
import collections
from datetime import date, timedelta
from pathlib import Path

from . import source_telco as telco, synth

_DIR = Path(__file__).resolve().parent / "maven"

# Maven's opportunities are from 2016–2017. Rather than show stale ages, compress
# each open deal's engage date into a recent window so the newest deal reads as
# ~today and the oldest as ~90 days — a live-looking pipeline.
_AGE_MIN_DAYS, _AGE_MAX_DAYS = 3, 90

# Maven's own stages → this project's pipeline vocabulary.
_OPEN_STAGE_MAP = {"Prospecting": "Qualified", "Engaging": "Negotiation"}


def _read(name: str) -> list[dict]:
    with open(_DIR / name, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def _segment(employees: int) -> str:
    if employees >= 5_000:
        return "Enterprise"
    if employees >= 500:
        return "Mid-Market"
    return "SMB"


def _to_int(s: str, default: int = 0) -> int:
    try:
        return int(float(s))
    except (TypeError, ValueError):
        return default


def load(today: date, deals_limit: int = 60) -> tuple[list[dict], list[dict], dict]:
    """Return (accounts, deals, stats). ``deals_limit`` <= 0 imports all open deals."""
    accounts_raw = _read("accounts.csv")
    pipeline = _read("sales_pipeline.csv")
    products = {p["product"]: _to_int(p["sales_price"]) for p in _read("products.csv")}

    # Per-account rollups: booked ARR (Σ Won close_value) and the account's
    # primary owner. Churn no longer comes from Maven — it's attached from the
    # real IBM Telco churn dataset (see source_telco). Per-quarter Won/Lost
    # tallies still drive the KPI deltas.
    won_value: dict[str, int] = collections.defaultdict(int)
    agent_counts: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)

    q_won_cnt: dict[tuple, int] = collections.defaultdict(int)
    q_lost_cnt: dict[tuple, int] = collections.defaultdict(int)
    q_won_val: dict[tuple, int] = collections.defaultdict(int)
    q_won_accts: dict[tuple, set] = collections.defaultdict(set)

    def _quarter(iso: str) -> tuple:
        d = date.fromisoformat(iso)
        return (d.year, (d.month - 1) // 3 + 1)

    for r in pipeline:
        acct = r["account"]
        stage = r["deal_stage"]
        if acct and r["sales_agent"]:
            agent_counts[acct][r["sales_agent"]] += 1
        if stage == "Won":
            if acct:
                won_value[acct] += _to_int(r["close_value"])
            if r["close_date"]:
                q = _quarter(r["close_date"])
                q_won_cnt[q] += 1
                q_won_val[q] += _to_int(r["close_value"])
                if acct:
                    q_won_accts[q].add(acct)
        elif stage == "Lost" and r["close_date"]:
            q_lost_cnt[_quarter(r["close_date"])] += 1

    # --- Accounts ------------------------------------------------------------
    accounts: list[dict] = []
    seg_by_account: dict[str, str] = {}
    owner_by_account: dict[str, str] = {}
    for a in sorted(accounts_raw, key=lambda x: x["account"]):
        name = a["account"]
        employees = _to_int(a["employees"])
        segment = _segment(employees)
        owner = (agent_counts[name].most_common(1)[0][0]
                 if agent_counts.get(name) else "Unassigned")
        arr = won_value.get(name) or synth.rng("arr", name).randint(18_000, 90_000)

        seg_by_account[name] = segment
        owner_by_account[name] = owner

        signals = synth.account_signals(name, arr, employees)
        signals["churn_risk"] = telco.churn_for(name)  # real churn from IBM Telco dataset
        dates = synth.account_dates(name, today)
        accounts.append({
            "name": name,
            "segment": segment,
            "stage": synth.account_stage(name),
            "owner": owner,
            "arr": arr,
            **signals,
            **dates,
        })

    # --- Deals (open opportunities only) -------------------------------------
    open_ops = [r for r in pipeline if r["deal_stage"] in _OPEN_STAGE_MAP]

    # Compress the 2016–2017 engage-date range into [_AGE_MIN, _AGE_MAX] days so
    # the newest opportunity looks like it landed ~today.
    _engage = [date.fromisoformat(r["engage_date"]) for r in open_ops if r["engage_date"]]
    _newest = max(_engage) if _engage else None
    _span = (_newest - min(_engage)).days if _engage else 1

    def _age_days_for(r: dict) -> int:
        if r["engage_date"] and _span:
            # frac: 1.0 = newest engage date, 0.0 = oldest.
            frac = (date.fromisoformat(r["engage_date"]) - (_newest - timedelta(days=_span))).days / _span
            base = _AGE_MAX_DAYS - frac * (_AGE_MAX_DAYS - _AGE_MIN_DAYS)
            jitter = synth.rng("agej", r["opportunity_id"]).randint(-2, 2)
            return int(max(_AGE_MIN_DAYS, min(_AGE_MAX_DAYS, round(base + jitter))))
        return synth.rng("age", r["opportunity_id"]).randint(_AGE_MIN_DAYS, _AGE_MAX_DAYS)

    deals: list[dict] = []
    for r in open_ops:
        acct = r["account"] or None
        product = r["product"]
        stage = _OPEN_STAGE_MAP[r["deal_stage"]]
        amount = _to_int(r["close_value"]) or products.get(product, 1_000)

        age_days = _age_days_for(r)

        segment = seg_by_account.get(acct, "Mid-Market") if acct else \
            synth.rng("seg", r["opportunity_id"]).choice(["SMB", "Mid-Market", "Enterprise"])

        hygiene = synth.deal_hygiene(r["opportunity_id"], stage)
        deals.append({
            "name": f"{acct or 'New opportunity'} — {product}",
            "account": acct,
            "type": "expansion" if acct else "new_business",
            "segment": segment,
            "owner": r["sales_agent"] or "Unassigned",
            "amount": amount,
            "stage": stage,
            "age_days": max(1, age_days),
            **hygiene,
        })

    total_open = len(deals)
    deals.sort(key=lambda d: d["amount"], reverse=True)
    if deals_limit and deals_limit > 0:
        deals = deals[:deals_limit]

    # --- Headline KPI value + deltas ----------------------------------------
    # Gross churn value = real overall churn rate from the IBM Telco dataset.
    # Deltas below are the quarter-over-quarter trend from Maven's Won/Lost history.
    gross_churn_value = telco.overall_rate()

    # Deltas: compare the two most recent quarters that have closed deals.
    quarters = sorted(set(q_won_cnt) | set(q_lost_cnt))
    deltas: dict[str, float] = {}
    period = None
    if len(quarters) >= 2:
        prev, cur = quarters[-2], quarters[-1]
        period = f"{prev[0]}Q{prev[1]} → {cur[0]}Q{cur[1]}"

        def _pct(c: float, p: float) -> float:
            return round((c - p) / p, 3) if p else 0.0

        def _churn_q(q: tuple) -> float:
            w, lo = q_won_cnt[q], q_lost_cnt[q]
            return lo / (w + lo) if (w + lo) else 0.0

        def _winrate_q(q: tuple) -> float:  # retention/NRR momentum proxy
            w, lo = q_won_cnt[q], q_lost_cnt[q]
            return w / (w + lo) if (w + lo) else 0.0

        deltas = {
            "arr": _pct(q_won_val[cur], q_won_val[prev]),              # bookings growth (Won value)
            "active_accounts": _pct(len(q_won_accts[cur]), len(q_won_accts[prev])),
            "gross_churn": _pct(_churn_q(cur), _churn_q(prev)),
            "nrr": _pct(_winrate_q(cur), _winrate_q(prev)),
        }

    stats = {
        "accounts": len(accounts),
        "open_opportunities": total_open,
        "deals_imported": len(deals),
        "deals_capped": bool(deals_limit and total_open > len(deals)),
        "kpis": {"gross_churn_value": gross_churn_value, "deltas": deltas, "period": period},
    }
    return accounts, deals, stats
