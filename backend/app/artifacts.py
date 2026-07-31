"""Real, data-grounded deliverables for each workflow play + their closed-loop
effect on the account.

An *artifact* is the tangible output of a play — an expansion quote with real
seat math, a churn-save brief, a renewal brief, an activation plan — computed
deterministically from the account's actual numbers (AI narrative is layered on
separately via the draft endpoint). Approving a play also applies an
``AccountAdjustment`` (``adjustment_for``) so the book visibly moves.

Artifacts use one generic, renderable shape so the UI needs a single viewer:
    {type, title, summary, metrics:[{label,value}], line_items:[{desc,detail,amount}]|None,
     sections:[{heading, items:[str]}]}
"""
from __future__ import annotations

from . import data


def _usd(n: float) -> str:
    n = round(n)
    return f"${n/1_000_000:.2f}M" if abs(n) >= 1_000_000 else f"${n/1_000:.0f}K"


def _account_for(w: dict) -> dict | None:
    return next((a for a in data.get_accounts_base() if a["name"] == w["account"]), None)


# --- per-play artifacts --------------------------------------------------------

def _quote(a: dict) -> dict:
    price = max(1, round(a["arr"] / a["seats"])) if a["seats"] else 2000
    added = round(a["expansion_potential"] / price) if price else 0
    if added <= 0:
        added = max(10, round(a["seats"] * 0.2))
    uplift = added * price
    new_arr = a["arr"] + uplift
    pct = uplift / a["arr"] * 100 if a["arr"] else 0
    return {
        "type": "quote",
        "title": f"Seat-expansion quote — {a['name']}",
        "summary": (
            f"Proposed {added}-seat expansion at ${price:,}/seat/yr → +{_usd(uplift)} ARR "
            f"({pct:.0f}% uplift), taking {a['name']} to {_usd(new_arr)}."
        ),
        "metrics": [
            {"label": "Price / seat / yr", "value": f"${price:,}"},
            {"label": "Added seats", "value": str(added)},
            {"label": "ARR uplift", "value": f"+{_usd(uplift)}"},
            {"label": "New ARR", "value": _usd(new_arr)},
        ],
        "line_items": [
            {"desc": f"{a['segment']} platform seats",
             "detail": f"{added} seats × ${price:,}/yr", "amount": _usd(uplift)},
        ],
        "sections": [
            {"heading": "Why now", "items": [
                f"Usage {a['usage']}/100 with {a['seats_active']}/{a['seats']} seats active — near saturation",
                f"NRR {a['nrr']*100:.0f}% — the account is already expanding",
                f"{_usd(a['expansion_potential'])} identified expansion headroom",
            ]},
            {"heading": "Next steps", "items": [
                "Send quote + ROI one-pager to the champion",
                "Confirm provisioning timeline for the new seats",
                "Route to the AE to close within the quarter",
            ]},
        ],
    }


def _save_brief(a: dict) -> dict:
    offer = round(a["arr"] / 6)  # ~2-month success extension
    return {
        "type": "save_brief",
        "title": f"Churn-save brief — {a['name']}",
        "summary": (
            f"Save play protecting {_usd(a['arr'])} ARR — exec business review + a {_usd(offer)} "
            f"success extension, ahead of the {a['renewal_in_days']}-day renewal."
        ),
        "metrics": [
            {"label": "ARR at risk", "value": _usd(a["arr"])},
            {"label": "Churn risk", "value": f"{a['churn_risk']*100:.0f}%"},
            {"label": "Extension offer", "value": _usd(offer)},
            {"label": "Renews in", "value": f"{a['renewal_in_days']}d"},
        ],
        "line_items": None,
        "sections": [
            {"heading": "Risk factors", "items": [
                f"Health {a['health_score']}/100 ({a['health']})",
                f"Usage {a['usage']}/100, {a['seats_active']}/{a['seats']} seats active",
                f"Churn risk {a['churn_risk']*100:.0f}% with renewal in {a['renewal_in_days']}d",
            ]},
            {"heading": "EBR agenda", "items": [
                "Review value delivered & ROI to date",
                "Surface and commit to resolving open issues",
                "Align on a success plan for the next term",
                f"Present the {_usd(offer)} success extension",
            ]},
            {"heading": "Next steps", "items": [
                "Book the EBR with sponsor + champion",
                "Loop support on the migration blocker",
                "Send the extension offer",
            ]},
        ],
    }


def _renewal_brief(a: dict) -> dict:
    upsell = round(a["arr"] * 0.12)
    return {
        "type": "renewal_brief",
        "title": f"Renewal brief — {a['name']}",
        "summary": (
            f"Renewal brief for {_usd(a['arr'])} ARR renewing in {a['renewal_in_days']}d — "
            f"flat renewal plus a {_usd(upsell)} premium-support upsell."
        ),
        "metrics": [
            {"label": "ARR", "value": _usd(a["arr"])},
            {"label": "Renews in", "value": f"{a['renewal_in_days']}d"},
            {"label": "Flat renewal", "value": _usd(a["arr"])},
            {"label": "Upsell option", "value": f"+{_usd(upsell)}"},
        ],
        "line_items": None,
        "sections": [
            {"heading": "Brief", "items": [
                f"Current ARR {_usd(a['arr'])}, health {a['health_score']}/100",
                f"NRR {a['nrr']*100:.0f}%, usage {a['usage']}/100",
                f"{a['renewal_in_days']}d to renewal",
            ]},
            {"heading": "Options", "items": [
                f"Flat renewal at {_usd(a['arr'])}",
                f"+ Premium support {_usd(upsell)}/yr",
                "2-year term with a 5% discount",
            ]},
            {"heading": "Next steps", "items": [
                "Attach the latest SOC 2 / security docs",
                "Pre-draft the renewal + upsell options",
                "Confirm signer and timeline",
            ]},
        ],
    }


def _activation_plan(a: dict) -> dict:
    inactive = max(0, a["seats"] - a["seats_active"])
    adoption = round((a["seats_active"] / a["seats"]) * 100) if a["seats"] else 0
    return {
        "type": "activation_plan",
        "title": f"Onboarding activation plan — {a['name']}",
        "summary": (
            f"Activation plan for {a['name']} — {inactive} of {a['seats']} seats inactive "
            f"({adoption}% adoption); 3-touch sequence + guided setup to reach first value."
        ),
        "metrics": [
            {"label": "Seats active", "value": f"{a['seats_active']}/{a['seats']}"},
            {"label": "Inactive seats", "value": str(inactive)},
            {"label": "Adoption", "value": f"{adoption}%"},
            {"label": "ARR", "value": _usd(a["arr"])},
        ],
        "line_items": None,
        "sections": [
            {"heading": "3-touch sequence", "items": [
                "Touch 1 — admin activation email + setup checklist",
                "Touch 2 — guided setup session invite",
                "Touch 3 — value check-in + power-user tips",
            ]},
            {"heading": "Next steps", "items": [
                f"Trigger the sequence to {inactive} inactive admins",
                "Book a guided setup with the onboarding specialist",
                "Set a 30-day activation goal (target 80% adoption)",
            ]},
        ],
    }


_BUILDERS = {
    "expansion": _quote,
    "churn_save": _save_brief,
    "renewal_prep": _renewal_brief,
    "onboarding_nudge": _activation_plan,
}


def build_artifact(w: dict) -> dict | None:
    a = _account_for(w)
    if a is None:
        return None
    builder = _BUILDERS.get(w["kind"])
    return builder(a) if builder else None


# --- closed-loop effect on the account ----------------------------------------

def adjustment_for(w: dict, artifact: dict | None) -> dict:
    """Deltas to apply to the account when this play is approved & run."""
    a = _account_for(w) or {}
    kind = w["kind"]
    if kind == "expansion" and artifact:
        # Parse the uplift/seats we quoted back out of the artifact numbers.
        price = max(1, round(a["arr"] / a["seats"])) if a.get("seats") else 2000
        added = round(a.get("expansion_potential", 0) / price) if price else 0
        added = added if added > 0 else max(10, round(a.get("seats", 0) * 0.2))
        uplift = added * price
        return {"arr_delta": uplift, "expansion_delta": -uplift,
                "seats_delta": added, "seats_active_delta": added, "health_delta": 2}
    if kind == "churn_save":
        return {"churn_risk_delta": -round(a.get("churn_risk", 0) * 0.6, 2),
                "health_delta": 12, "usage_delta": 5}
    if kind == "renewal_prep":
        return {"churn_risk_delta": -0.05, "health_delta": 5}
    if kind == "onboarding_nudge":
        inactive = max(0, a.get("seats", 0) - a.get("seats_active", 0))
        return {"seats_active_delta": round(inactive * 0.5), "usage_delta": 15, "health_delta": 10}
    return {}
