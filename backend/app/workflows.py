"""AI agent workflows — generated from live data, with persisted decisions.

The operator queue is no longer hardcoded. Each request, deterministic triggers
scan the accounts and emit one workflow per account for its most pressing
situation (churn risk, expansion intent, renewal, onboarding stall). Ids are
stable (``wf_<kind>_<account-slug>``) so an operator's approve/dismiss decision —
stored in ``workflow_states`` — sticks across reloads even though the workflow
list is regenerated. Approving also records a concrete "run" log.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone

from sqlalchemy import select

from . import artifacts, data, models
from .db import SessionLocal

MAX_WORKFLOWS = 12


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _usd(n: float) -> str:
    return f"${n/1_000_000:.2f}M" if abs(n) >= 1_000_000 else f"${n/1_000:.0f}K"


def _steps(*labels_details: tuple[str, str], done_through: int) -> list[dict]:
    return [
        {"label": lbl, "detail": det, "done": i < done_through}
        for i, (lbl, det) in enumerate(labels_details)
    ]


def _churn_save(a: dict) -> dict:
    return {
        "id": f"wf_churn_save_{_slug(a['name'])}",
        "kind": "churn_save",
        "title": f"Churn-save play for {a['name']}",
        "account": a["name"],
        "confidence": round(a["churn_risk"], 2),
        "impact": -a["arr"],
        "status": "awaiting_review",
        "created_ago": "just now",
        "summary": (
            f"Health {a['health_score']}/{a['health']}, churn risk "
            f"{a['churn_risk']*100:.0f}%, usage {a['usage']}/100, renews in "
            f"{a['renewal_in_days']}d. {_usd(a['arr'])} ARR exposed."
        ),
        "recommended_action": (
            f"Escalate to a save play: book an executive business review, surface "
            f"open issues to support, and offer a success extension ahead of the "
            f"{a['renewal_in_days']}-day renewal."
        ),
        "steps": _steps(
            ("Detect risk", "Health + churn-risk signals crossed threshold"),
            ("Assemble context", "Pulled usage, tickets, contract terms"),
            ("Draft save play", "Generated EBR agenda + extension offer"),
            ("Operator review", "Awaiting AE approval before outreach"),
            ("Execute", "Send sequence + book EBR"),
            done_through=3,
        ),
    }


def _expansion(a: dict) -> dict:
    return {
        "id": f"wf_expansion_{_slug(a['name'])}",
        "kind": "expansion",
        "title": f"Seat expansion at {a['name']}",
        "account": a["name"],
        "confidence": round(min(0.95, a["usage"] / 100), 2),
        "impact": a["expansion_potential"],
        "status": "awaiting_review",
        "created_ago": "just now",
        "summary": (
            f"Usage {a['usage']}/100, NRR {a['nrr']*100:.0f}%, "
            f"{a['seats_active']}/{a['seats']} seats active — "
            f"{_usd(a['expansion_potential'])} expansion headroom."
        ),
        "recommended_action": (
            f"Build a {_usd(a['expansion_potential'])} expansion quote with usage "
            f"evidence and a champion ROI one-pager, then route to the AE."
        ),
        "steps": _steps(
            ("Detect signal", "Seat saturation + strong usage"),
            ("Size opportunity", "Modeled incremental seats"),
            ("Draft quote + ROI", "Generated quote and champion deck"),
            ("Operator review", "Awaiting AE approval"),
            ("Execute", "Send to champion"),
            done_through=3,
        ),
    }


def _renewal_prep(a: dict) -> dict:
    return {
        "id": f"wf_renewal_prep_{_slug(a['name'])}",
        "kind": "renewal_prep",
        "title": f"Renewal prep for {a['name']}",
        "account": a["name"],
        "confidence": 0.72,
        "impact": a["arr"],
        "status": "awaiting_review",
        "created_ago": "just now",
        "summary": (
            f"Renews in {a['renewal_in_days']}d. Health {a['health_score']}/"
            f"{a['health']}, churn risk {a['churn_risk']*100:.0f}%. "
            f"{_usd(a['arr'])} up for renewal."
        ),
        "recommended_action": (
            "Compile a renewal brief, attach the latest security documentation, and "
            "pre-draft a flat renewal with an optional premium-support upsell."
        ),
        "steps": _steps(
            ("Detect milestone", "Renewal window opened"),
            ("Assemble brief", "Compiled usage, NPS, open tickets"),
            ("Draft renewal", "Generated renewal + upsell options"),
            ("Operator review", "Awaiting AE approval"),
            ("Execute", "Send renewal package"),
            done_through=3,
        ),
    }


def _onboarding(a: dict) -> dict:
    adoption = round((a["seats_active"] / a["seats"]) * 100) if a["seats"] else 0
    return {
        "id": f"wf_onboarding_nudge_{_slug(a['name'])}",
        "kind": "onboarding_nudge",
        "title": f"Onboarding nudge for {a['name']}",
        "account": a["name"],
        "confidence": 0.68,
        "impact": -a["arr"],
        "status": "awaiting_review",
        "created_ago": "just now",
        "summary": (
            f"{a['stage']} stage with only {a['seats_active']}/{a['seats']} seats "
            f"active ({adoption}%). First-value at risk on {_usd(a['arr'])} ARR."
        ),
        "recommended_action": (
            "Trigger a 3-touch activation sequence to admins and book a guided "
            "setup session with the onboarding specialist."
        ),
        "steps": _steps(
            ("Detect stall", f"Activation at {adoption}% below target"),
            ("Draft sequence", "Generated 3-touch activation plan"),
            ("Operator review", "Awaiting CSM approval"),
            ("Execute", "Sequence + guided setup"),
            done_through=2,
        ),
    }


def _for_account(a: dict) -> dict | None:
    """Pick the single most pressing play for one account (priority-ordered)."""
    adoption = (a["seats_active"] / a["seats"]) if a["seats"] else 0
    if a["health"] == "at_risk" or a["churn_risk"] >= 0.50:
        return _churn_save(a)
    if a["stage"] in ("Onboarding", "Adopting") and adoption < 0.50:
        return _onboarding(a)
    if a["expansion_potential"] >= 60_000 and a["usage"] >= 70 and a["health"] != "at_risk":
        return _expansion(a)
    if 0 <= a["renewal_in_days"] <= 45:
        return _renewal_prep(a)
    return None


_PER_KIND_CAP = 4


def generate_workflows() -> list[dict]:
    """Deterministic queue derived from the current accounts.

    One play per account (its most pressing situation). To keep the queue varied
    rather than all churn, take the top few of each play type by impact, then sort
    the combined set biggest-impact first.
    """
    by_kind: dict[str, list[dict]] = {}
    for a in data.get_accounts_base():
        w = _for_account(a)
        if w:
            by_kind.setdefault(w["kind"], []).append(w)

    selected: list[dict] = []
    for group in by_kind.values():
        group.sort(key=lambda w: abs(w["impact"]), reverse=True)
        selected.extend(group[:_PER_KIND_CAP])

    selected.sort(key=lambda w: abs(w["impact"]), reverse=True)
    return selected[:MAX_WORKFLOWS]


def list_workflows() -> list[dict]:
    """The queue with persisted operator decisions overlaid."""
    wfs = generate_workflows()
    with SessionLocal() as s:
        states = {st.workflow_id: st for st in s.scalars(select(models.WorkflowState)).all()}
    for w in wfs:
        st = states.get(w["id"])
        if st:
            w["status"] = st.status
            w["run_log"] = st.run_log
            w["artifact"] = st.artifact
            if st.status == "approved":
                w["steps"] = [{**step, "done": True} for step in w["steps"]]
        else:
            w["run_log"] = None
            w["artifact"] = None
    return wfs


def find(workflow_id: str) -> dict | None:
    return next((w for w in generate_workflows() if w["id"] == workflow_id), None)


def run_log_for(w: dict) -> str:
    """The concrete action recorded when a play is approved & run."""
    name = w["account"]
    return {
        "churn_save": f"Executed churn-save play for {name}: booked exec business "
        "review, queued a 2-touch save sequence, and flagged open issues to support.",
        "expansion": f"Executed expansion play for {name}: generated the seat-expansion "
        "quote + ROI one-pager and routed it to the AE.",
        "renewal_prep": f"Executed renewal prep for {name}: compiled the renewal brief, "
        "attached security docs, and drafted renewal + upsell options.",
        "onboarding_nudge": f"Executed onboarding nudge for {name}: triggered the 3-touch "
        "activation sequence and booked a guided setup session.",
    }.get(w["kind"], f"Executed play for {name}.")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def decide(workflow_id: str, status: str, run_log: str | None, artifact: dict | None = None) -> None:
    with SessionLocal() as s:
        st = s.get(models.WorkflowState, workflow_id)
        if st is None:
            s.add(models.WorkflowState(workflow_id=workflow_id, status=status,
                                       decided_at=_now(), run_log=run_log, artifact=artifact))
        else:
            st.status, st.decided_at, st.run_log = status, _now(), run_log
            if artifact is not None:
                st.artifact = artifact
        s.commit()


def prepare(workflow_id: str) -> dict | None:
    """Generate + persist the play's artifact without deciding on it."""
    w = find(workflow_id)
    if w is None:
        return None
    artifact = artifacts.build_artifact(w)
    with SessionLocal() as s:
        st = s.get(models.WorkflowState, workflow_id)
        if st is None:
            s.add(models.WorkflowState(workflow_id=workflow_id, status="awaiting_review",
                                       decided_at=_now(), run_log=None, artifact=artifact))
        else:
            st.artifact = artifact
        s.commit()
    return artifact


def apply_approval(w: dict, run_log: str) -> dict | None:
    """Approve: persist status + run log + artifact, and apply the closed-loop
    account adjustment. Returns the generated artifact."""
    artifact = artifacts.build_artifact(w)
    decide(w["id"], "approved", run_log, artifact)
    deltas = artifacts.adjustment_for(w, artifact)
    with SessionLocal() as s:
        adj = s.get(models.AccountAdjustment, w["id"])
        if adj is None:
            adj = models.AccountAdjustment(workflow_id=w["id"], account=w["account"], created_at=_now())
            s.add(adj)
        for k, v in deltas.items():
            setattr(adj, k, v)
        s.commit()
    return artifact


def reset(workflow_id: str) -> None:
    """Undo a decision and reverse any account adjustment it applied."""
    with SessionLocal() as s:
        st = s.get(models.WorkflowState, workflow_id)
        if st:
            s.delete(st)
        adj = s.get(models.AccountAdjustment, workflow_id)
        if adj:
            s.delete(adj)
        s.commit()
