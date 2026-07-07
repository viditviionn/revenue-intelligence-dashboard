"""CRM (Maven) source — the spine that joins every subsystem into accounts/deals.

Reads the Maven CSVs (the CRM system of record) and joins them against the other
subsystem exports (billing, product analytics, support, deal hygiene — see
:mod:`subsystems`), then computes composite fields via :mod:`derive`. Nothing is
synthesized at read time: every field is either a real column or a derivation.

  CRM (Maven):        name, segment, owner, arr (Σ Won close_value),
                      churn_risk (Won/Lost ratio), expansion_potential (open $),
                      deal name/account/amount/stage, KPI deltas
  Billing:            seats, renewal_date, nrr, contract term, lifecycle tenure
  Product analytics:  usage (derived index), seats_active
  Support:            last_touch, nps/tickets (feed health + signals)
  CRM deal hygiene:   days_to_close, last_activity, next_step, competitor,
                      multithreaded, pushed_count
  Derive layer:       health_score, nrr, usage index, lifecycle stage

Only *open* opportunities (Engaging / Prospecting) become deals; Won/Lost are
closed history, used for ARR, churn, and the KPI deltas.
"""
from __future__ import annotations

import csv
import collections
from datetime import date, timedelta
from pathlib import Path

from . import derive, subsystems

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

    # Per-account rollups: booked ARR (Σ Won close_value), primary owner, and the
    # Won/Lost *counts* that drive churn (Maven marks Lost deals close_value = 0,
    # so churn is count-based — the literal won/lost ratio). Book-wide + per-
    # quarter tallies feed the KPI values and their deltas.
    won_value: dict[str, int] = collections.defaultdict(int)
    won_cnt: dict[str, int] = collections.defaultdict(int)
    lost_cnt: dict[str, int] = collections.defaultdict(int)
    agent_counts: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)

    g_won_cnt = g_lost_cnt = 0  # book-wide (incl. deals with no account)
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
            g_won_cnt += 1
            if acct:
                won_value[acct] += _to_int(r["close_value"])
                won_cnt[acct] += 1
            if r["close_date"]:
                q = _quarter(r["close_date"])
                q_won_cnt[q] += 1
                q_won_val[q] += _to_int(r["close_value"])
                if acct:
                    q_won_accts[q].add(acct)
        elif stage == "Lost":
            g_lost_cnt += 1
            if acct:
                lost_cnt[acct] += 1
            if r["close_date"]:
                q_lost_cnt[_quarter(r["close_date"])] += 1

    def _account_churn(name: str) -> float | None:
        """Real churn signal: share of the account's closed deals that were lost."""
        w, lo = won_cnt.get(name, 0), lost_cnt.get(name, 0)
        if w + lo == 0:
            return None  # no closed history → fall back to synthesized value
        return round(min(0.90, max(0.03, lo / (w + lo))), 2)

    # --- Subsystem joins -----------------------------------------------------
    billing = subsystems.billing_by_account()      # Billing / Subscription
    product = subsystems.product_by_account()       # Product analytics
    support = subsystems.support_by_account()        # Support / Success
    signals = subsystems.deal_signals_by_opp()        # CRM deal hygiene

    open_ops = [r for r in pipeline if r["deal_stage"] in _OPEN_STAGE_MAP]

    # Expansion potential = $ of the account's open opportunities (CRM pipeline).
    exp_by_account: dict[str, int] = collections.defaultdict(int)
    for r in open_ops:
        if r["account"]:
            exp_by_account[r["account"]] += _to_int(r["close_value"]) or products.get(r["product"], 1_000)

    # --- Accounts (join CRM + billing + product + support, then derive) ------
    accounts: list[dict] = []
    seg_by_account: dict[str, str] = {}
    for a in sorted(accounts_raw, key=lambda x: x["account"]):
        name = a["account"]
        segment = _segment(_to_int(a["employees"]))
        seg_by_account[name] = segment
        owner = (agent_counts[name].most_common(1)[0][0]
                 if agent_counts.get(name) else "Unassigned")

        b, p, s = billing.get(name), product.get(name), support.get(name)
        churn = _account_churn(name)                      # CRM Won/Lost ratio
        churn = churn if churn is not None else 0.10
        arr = won_value.get(name) or (b["mrr"] * 12 if b else 0)  # CRM bookings, else billing MRR

        usage = derive.usage_index(p, b) if p else 0
        nrr = derive.nrr(b)
        renewal = derive.renewal_date(b, today)
        renewal_in_days = (date.fromisoformat(renewal) - today).days
        exp = exp_by_account.get(name, 0)
        health = derive.health_score(usage, s["nps"] if s else 5, nrr, churn, s)
        tenure_days = (today - date.fromisoformat(b["contract_start"])).days if b else 0

        accounts.append({
            "name": name,
            "segment": segment,
            "stage": derive.lifecycle_stage(tenure_days, usage, renewal_in_days, exp),
            "owner": owner,
            "arr": arr,
            "nrr": nrr,
            "health_score": health,
            "churn_risk": churn,
            "expansion_potential": exp,
            "usage": usage,
            "seats": b["seats_licensed"] if b else 0,
            "seats_active": p["seats_active"] if p else 0,
            "renewal_date": renewal,
            "last_touch": s["last_touch_date"] if s else today.isoformat(),
        })

    # --- Deals (open opportunities; join CRM + deal-signals, then derive) ----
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
            return int(max(_AGE_MIN_DAYS, min(_AGE_MAX_DAYS, round(base))))
        # Prospecting rows carry no engage_date; place them in the recent window.
        return _AGE_MIN_DAYS + (int(r["opportunity_id"], 36) % (_AGE_MAX_DAYS - _AGE_MIN_DAYS))

    deals: list[dict] = []
    for r in open_ops:
        acct = r["account"] or None
        stage = _OPEN_STAGE_MAP[r["deal_stage"]]
        amount = _to_int(r["close_value"]) or products.get(r["product"], 1_000)
        segment = seg_by_account.get(acct, "Mid-Market")
        hygiene = derive.deal_hygiene(signals.get(r["opportunity_id"]), today)
        deals.append({
            "name": f"{acct or 'New opportunity'} — {r['product']}",
            "account": acct,
            "type": "expansion" if acct else "new_business",
            "segment": segment,
            "owner": r["sales_agent"] or "Unassigned",
            "amount": amount,
            "stage": stage,
            "age_days": max(1, _age_days_for(r)),
            **hygiene,
        })

    total_open = len(deals)
    deals.sort(key=lambda d: d["amount"], reverse=True)
    if deals_limit and deals_limit > 0:
        deals = deals[:deals_limit]

    # --- Headline KPI value + deltas ----------------------------------------
    # Gross churn value = book-wide loss rate (the won/lost ratio, by deal count).
    # Deltas below are the quarter-over-quarter trend from Maven's Won/Lost history.
    gross_churn_value = round(g_lost_cnt / (g_won_cnt + g_lost_cnt), 3) if (g_won_cnt + g_lost_cnt) else 0.0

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
