"""Deterministic anomaly detection over the revenue dataset.

Rule-based detectors run on the same data the dashboard renders. They produce a
structured, always-accurate list of anomalies — the AI then prioritizes them and
writes recommended actions, so flags are grounded in real signals rather than
invented by the model.
"""
from __future__ import annotations

from datetime import date, timedelta

from . import data


def _fmt_usd(n: float) -> str:
    return f"${n/1_000_000:.2f}M" if abs(n) >= 1_000_000 else f"${n/1_000:.0f}K"


_SEVERITY_RANK = {"high": 0, "medium": 1, "low": 2}


def detect_anomalies() -> list[dict]:
    """Scan accounts and the MRR trend for revenue anomalies worth a human's attention."""
    out: list[dict] = []
    accounts = data.get_accounts()

    def add(severity: str, kind: str, title: str, detail: str, account: str | None = None):
        out.append({
            "id": f"anom_{len(out)+1:02d}",
            "severity": severity,
            "kind": kind,
            "title": title,
            "detail": detail,
            "account": account,
        })

    for a in accounts:
        adoption = a["seats_active"] / a["seats"] if a["seats"] else 0

        # 1. Large ARR exposed to high churn risk — revenue concentration risk.
        if a["arr"] >= 400_000 and a["churn_risk"] >= 0.50:
            add("high", "concentration",
                f"High-value account at churn risk: {a['name']}",
                f"{_fmt_usd(a['arr'])} ARR with {a['churn_risk']*100:.0f}% churn risk — "
                f"outsized exposure for a single account.",
                a["name"])

        # 2. Renewal cliff — at-risk account renewing very soon.
        if 0 <= a["renewal_in_days"] <= 21 and a["churn_risk"] >= 0.50:
            add("high", "renewal_cliff",
                f"Renewal cliff: {a['name']}",
                f"Renews in {a['renewal_in_days']}d at {a['churn_risk']*100:.0f}% churn risk "
                f"({_fmt_usd(a['arr'])} ARR) — little runway to intervene.",
                a["name"])

        # 3. Engagement collapse on a sizable account.
        if a["arr"] >= 150_000 and a["usage"] <= 45:
            add("medium", "usage_drop",
                f"Low engagement on a major account: {a['name']}",
                f"Usage index {a['usage']}/100 on {_fmt_usd(a['arr'])} ARR — well below the "
                f"portfolio norm.",
                a["name"])

        # 4. Net revenue contraction.
        if a["nrr"] < 0.95:
            add("medium", "nrr_contraction",
                f"Revenue contracting: {a['name']}",
                f"NRR {a['nrr']*100:.0f}% (below 100%) — the account is shrinking, not expanding.",
                a["name"])

        # 5. Seat under-activation despite paid seats.
        if a["seats"] >= 50 and adoption < 0.45:
            add("medium", "low_adoption",
                f"Seats paid but unused: {a['name']}",
                f"Only {a['seats_active']}/{a['seats']} seats active ({adoption*100:.0f}%) — "
                f"adoption gap threatens the renewal.",
                a["name"])

        # 6. Signal divergence — healthy-looking score masking real churn risk.
        if a["health"] != "at_risk" and a["churn_risk"] >= 0.50:
            add("low", "divergence",
                f"Score/risk mismatch: {a['name']}",
                f"Health score {a['health_score']} reads '{a['health']}', but churn risk is "
                f"{a['churn_risk']*100:.0f}% — the headline score understates the danger.",
                a["name"])

    # 7. Trend-level: gross churned MRR rising several months in a row.
    churned = [abs(m["churned_mrr"]) for m in data.get_mrr_trend()]
    rising = all(churned[i] < churned[i + 1] for i in range(len(churned) - 1))
    if len(churned) >= 3 and rising:
        add("high", "churn_trend",
            "Gross churn is accelerating",
            f"Churned MRR has risen every month, from {_fmt_usd(churned[0])} to "
            f"{_fmt_usd(churned[-1])} — a worsening retention trend, not a one-off.")

    out.sort(key=lambda x: _SEVERITY_RANK.get(x["severity"], 9))
    return out


_EARLY_STAGES = ("Qualified", "Discovery")


def deal_risk(deal: dict) -> dict:
    """Deterministic deal-risk score (0–100, higher = riskier) with the factors behind it."""
    score = 0
    factors: list[str] = []

    la = deal["last_activity_days"]
    if la > 14:
        score += 20
        factors.append(f"No activity in {la} days")
    if not deal["has_next_step"]:
        score += 18
        factors.append("No scheduled next step")
    if not deal["multithreaded"]:
        score += 15
        factors.append("Single-threaded — only one contact engaged")
    if deal["competitor"]:
        score += 14
        factors.append("Competitor active in the deal")
    if deal["pushed_count"] >= 1:
        score += min(20, 10 * deal["pushed_count"])
        factors.append(f"Close date slipped {deal['pushed_count']}×")

    dtc = deal["days_to_close"]
    early = deal["stage"] in _EARLY_STAGES
    if dtc < 0:
        score += 20
        factors.append(f"Close date overdue by {abs(dtc)}d")
    elif dtc <= 14 and early:
        score += 18
        factors.append(f"Closing in {dtc}d but still in {deal['stage']}")

    if deal["age_days"] > 90 and early:
        score += 12
        factors.append(f"Aging {deal['age_days']}d, still in {deal['stage']}")

    score = min(100, score)
    band = "high" if score >= 60 else "medium" if score >= 35 else "low"
    return {"score": score, "band": band, "factors": factors}


def deals_enriched() -> list[dict]:
    """All open deals with their computed risk, sorted riskiest-first."""
    out = []
    for d in data.get_deals():
        risk = deal_risk(d)
        out.append({**d, "risk_score": risk["score"], "risk_band": risk["band"],
                    "risk_factors": risk["factors"]})
    out.sort(key=lambda d: d["risk_score"], reverse=True)
    return out


# --- Sentiment early-warning ---------------------------------------------------
# Synthesizes a short trail of recent communications per account and scores the
# sentiment *trajectory*. The valuable signal is "leading indicators": accounts
# whose comms sentiment is sliding while product usage still looks healthy — the
# decline that shows up in conversations weeks before it shows up in the metrics.

_SNIPPETS = {
    "pos": [
        "Champion praised the latest release and looped in their VP.",
        "QBR went well — they raised expanding to another team.",
        "Support was thanked publicly for a fast resolution.",
    ],
    "neu": [
        "Routine check-in; agenda covered, no concerns raised.",
        "Standard how-to question, resolved same day.",
        "Quiet week — only light usage questions.",
    ],
    "neg": [
        "Reply was terse and mentioned budget scrutiny.",
        "On the call they questioned ROI and named a competitor.",
        "Escalated ticket reopened — frustration with the migration.",
        "Champion went quiet after an unresolved issue.",
    ],
}
_CHANNELS = ["email", "call", "ticket", "chat"]


def _shift(iso: str, days: int) -> str:
    return (date.fromisoformat(iso) - timedelta(days=days)).isoformat()


def _is_leading_indicator(a: dict) -> bool:
    # Sentiment can slide before usage does: decent product usage, creeping
    # churn risk, and not yet flagged as at-risk by the headline score.
    return a["usage"] >= 55 and a["churn_risk"] >= 0.20 and a["health"] != "at_risk"


def _tone_trajectory(a: dict) -> list[int]:
    """Four comms, oldest → newest, on a -2..+2 tone scale."""
    if _is_leading_indicator(a):
        base = 1 if a["health"] == "healthy" else 0
        tones = [base, base, base - 1, base - 2]  # recent slide
    elif a["health"] == "at_risk":
        tones = [-1, -1, -2, -2]
    elif a["health"] == "healthy":
        tones = [1, 1, 1, 2]
    else:  # watch, stable
        tones = [0, 0, -1, 0]
    return [max(-2, min(2, t)) for t in tones]


def _bucket(tone: int) -> str:
    return "pos" if tone >= 1 else "neg" if tone <= -1 else "neu"


def account_comms(a: dict) -> list[dict]:
    seed = int(a["id"].split("_")[1])
    tones = _tone_trajectory(a)
    out = []
    for slot, tone in enumerate(tones):
        bucket = _bucket(tone)
        pool = _SNIPPETS[bucket]
        snippet = pool[(seed + slot) % len(pool)]
        out.append({
            "date": _shift(a["last_touch"], (len(tones) - 1 - slot) * 6),
            "channel": _CHANNELS[slot % len(_CHANNELS)],
            "snippet": snippet,
            "tone": tone,
        })
    return out


def sentiment_signal(a: dict) -> dict:
    comms = account_comms(a)
    tones = [c["tone"] for c in comms]
    weights = [1.0, 1.5, 2.0, 2.5]  # recent weighted higher
    score = round(
        sum(t * w for t, w in zip(tones, weights)) / sum(weights) * 50
    )  # -100..100
    older = sum(tones[:2]) / 2
    recent = sum(tones[2:]) / 2
    if recent < older - 0.4:
        trend = "declining"
    elif recent > older + 0.4:
        trend = "improving"
    else:
        trend = "stable"
    label = "positive" if score >= 30 else "negative" if score <= -30 else "neutral"
    early_warning = trend == "declining" and _is_leading_indicator(a)
    return {
        "account": a["name"],
        "segment": a["segment"],
        "owner": a["owner"],
        "arr": a["arr"],
        "usage": a["usage"],
        "health": a["health"],
        "score": score,
        "label": label,
        "trend": trend,
        "early_warning": early_warning,
        "latest": comms[-1]["snippet"],
        "comms": comms,
    }


def sentiment_signals() -> list[dict]:
    sigs = [sentiment_signal(a) for a in data.get_accounts()]
    # Leading indicators first, then most-negative, then largest ARR.
    sigs.sort(key=lambda s: (not s["early_warning"], s["score"], -s["arr"]))
    return sigs


def sentiment_context() -> str:
    sigs = [s for s in sentiment_signals() if s["trend"] == "declining"]
    if not sigs:
        return "No accounts show declining sentiment."
    lines = []
    for s in sigs:
        tag = "LEADING INDICATOR" if s["early_warning"] else "declining"
        lines.append(
            f"- ({tag}) {s['account']} ({s['segment']}, {s['arr']/1000:.0f}K ARR, usage "
            f"{s['usage']}/100, health {s['health']}): sentiment {s['score']}, latest comm — "
            f"\"{s['latest']}\""
        )
    return "\n".join(lines)


# --- Account signal feed -------------------------------------------------------
# Aggregates typed signals from across the book (usage, relationship, adoption,
# expansion, renewal, billing) into one polarity-coded chronological stream — the
# unified "signal inbox" a RevOps operator scans each morning.

def signal_feed() -> list[dict]:
    sigs: list[dict] = []

    def add(a: dict, idx: int, type_: str, polarity: str, severity: str, text: str):
        seed = int(a["id"].split("_")[1])
        offset = (seed * 7 + idx * 11) % 38  # spread + interleave across ~38 days
        sigs.append({
            "id": f"sig_{len(sigs)+1:03d}",
            "account": a["name"],
            "owner": a["owner"],
            "arr": a["arr"],
            "type": type_,
            "polarity": polarity,
            "severity": severity,
            "date": (data.TODAY - timedelta(days=offset)).isoformat(),
            "text": text,
        })

    for a in data.get_accounts():
        idx = 0
        adoption = a["seats_active"] / a["seats"] if a["seats"] else 0

        if a["usage"] <= 45:
            add(a, idx, "usage_drop", "negative", "high" if a["arr"] >= 200_000 else "medium",
                f"Weekly active usage down to {a['usage']}/100"); idx += 1
        elif a["usage"] >= 85:
            add(a, idx, "usage_surge", "positive", "low",
                f"Usage at {a['usage']}/100 — among the most engaged accounts"); idx += 1

        if a["churn_risk"] >= 0.50:
            add(a, idx, "sponsor_change", "negative", "high",
                "Executive sponsor departed — relationship owner unknown"); idx += 1
        if a["churn_risk"] >= 0.45:
            add(a, idx, "competitor_mention", "negative", "medium",
                "Stakeholder mentioned evaluating a competitor"); idx += 1

        if a["seats"] >= 50 and adoption < 0.45:
            add(a, idx, "login_gap", "negative", "medium",
                f"{a['seats'] - a['seats_active']} of {a['seats']} seats inactive 14+ days"); idx += 1

        if a["health"] == "at_risk":
            add(a, idx, "support_escalation", "negative", "high",
                "P1 support ticket escalated — migration blocker"); idx += 1
            add(a, idx, "nps_detractor", "negative", "medium",
                "Submitted NPS 4 (detractor)"); idx += 1

        if a["expansion_potential"] >= 60_000 and a["usage"] >= 75:
            add(a, idx, "expansion_intent", "positive", "high",
                f"Seat saturation + new business unit — ~{a['expansion_potential'] // 1000}K expansion signal"); idx += 1

        if a["renewal_in_days"] <= 30:
            pol = "negative" if a["churn_risk"] >= 0.40 else "neutral"
            sev = "high" if a["churn_risk"] >= 0.40 else "low"
            add(a, idx, "renewal_approaching", pol, sev,
                f"Renewal in {a['renewal_in_days']} days"); idx += 1

        if a["health"] == "healthy":
            if a["usage"] >= 80:
                add(a, idx, "nps_promoter", "positive", "low",
                    "Submitted NPS 9 (promoter)"); idx += 1
            add(a, idx, "invoice_paid", "positive", "low",
                "Annual invoice paid on time"); idx += 1

    sigs.sort(key=lambda s: s["date"], reverse=True)
    return sigs


def signals_context() -> str:
    notable = [s for s in signal_feed() if s["severity"] in ("high", "medium")]
    lines = [
        f"- ({s['polarity']}/{s['severity']}) {s['account']} ({s['arr']//1000}K): {s['text']}"
        for s in notable[:24]
    ]
    return "\n".join(lines)


def anomalies_context() -> str:
    """Compact text block of detected anomalies for the AI grounding snapshot."""
    anomalies = detect_anomalies()
    if not anomalies:
        return "No anomalies detected by the rule-based scan."
    lines = []
    for a in anomalies:
        scope = f" [{a['account']}]" if a["account"] else ""
        lines.append(f"- ({a['severity'].upper()}){scope} {a['title']}: {a['detail']}")
    return "\n".join(lines)
