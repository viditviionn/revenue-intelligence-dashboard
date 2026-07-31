"""OpenAI-powered narrative + grounded Q&A over the revenue dataset.

Both endpoints stream. The model is given a compact, factual snapshot of the
same data the dashboard renders, and is instructed to answer only from it — so
the assistant tells a coherent story and answers questions without inventing
numbers the operator can't see on screen.
"""
from __future__ import annotations

import json
import os
from typing import AsyncIterator, Iterable

from openai import AsyncOpenAI

from . import analytics, data

# Configurable; the EasierNow key has access to gpt-4o / gpt-4.1 / gpt-4o-mini.
MODEL = os.getenv("OPENAI_MODEL", "gpt-4o")

_client: AsyncOpenAI | None = None


def get_client() -> AsyncOpenAI:
    """Lazily construct the client so the API can boot without a key set
    (the dashboard JSON endpoints still work; only AI calls require the key)."""
    global _client
    if _client is None:
        if not os.getenv("OPENAI_API_KEY"):
            raise RuntimeError(
                "OPENAI_API_KEY is not set. Add it to backend/.env to enable the AI assistant."
            )
        _client = AsyncOpenAI()
    return _client


def _fmt_usd(n: float) -> str:
    return f"${n/1_000_000:.2f}M" if abs(n) >= 1_000_000 else f"${n/1_000:.0f}K"


def build_context() -> str:
    """A compact, model-readable snapshot of the current dashboard state."""
    accounts = data.get_accounts()
    total_arr = sum(a["arr"] for a in accounts)
    at_risk = [a for a in accounts if a["health"] == "at_risk"]
    arr_at_risk = sum(a["arr"] * a["churn_risk"] for a in at_risk)
    expansion = sum(a["expansion_potential"] for a in accounts)
    soon = sorted(
        (a for a in accounts if 0 <= a["renewal_in_days"] <= 45),
        key=lambda a: a["renewal_in_days"],
    )

    lines: list[str] = []
    lines.append(f"As of {data.TODAY.isoformat()}.")
    lines.append("\n## Headline KPIs")
    for k in data.get_kpis():
        if k["format"] == "currency":
            v = _fmt_usd(k["value"])
        elif k["format"] == "percent":
            v = f"{k['value']*100:.1f}%"
        else:
            v = f"{k['value']:,}"
        lines.append(f"- {k['label']}: {v} ({k['delta']*100:+.1f}% vs last quarter)")

    lines.append("\n## Portfolio rollup")
    lines.append(f"- {len(accounts)} accounts, {_fmt_usd(total_arr)} total book ARR")
    lines.append(f"- {len(at_risk)} at-risk accounts; {_fmt_usd(arr_at_risk)} churn-weighted ARR at risk")
    lines.append(f"- {_fmt_usd(expansion)} total identified expansion potential")

    lines.append("\n## Renewals in the next 45 days")
    for a in soon:
        lines.append(
            f"- {a['name']} ({a['segment']}, {_fmt_usd(a['arr'])}, owner {a['owner']}): "
            f"renews in {a['renewal_in_days']}d, churn risk {a['churn_risk']*100:.0f}%, "
            f"health {a['health_score']}"
        )

    lines.append("\n## All accounts (name | segment | ARR | NRR | health | churn risk | renews in)")
    for a in accounts:
        lines.append(
            f"- {a['name']} | {a['segment']} | {_fmt_usd(a['arr'])} | {a['nrr']*100:.0f}% | "
            f"{a['health_score']} | {a['churn_risk']*100:.0f}% | {a['renewal_in_days']}d"
        )

    lines.append("\n## Open AI agent workflows (operator queue)")
    for w in data.get_workflows():
        lines.append(
            f"- [{w['status']}] {w['title']} — confidence {w['confidence']*100:.0f}%, "
            f"impact {_fmt_usd(w['impact'])}. {w['recommended_action']}"
        )

    lines.append("\n## ARR forecast (FY2026)")
    for f in data.get_forecast():
        if f["actual"] is not None:
            lines.append(f"- {f['quarter']}: actual {_fmt_usd(f['actual'])}")
        else:
            lines.append(
                f"- {f['quarter']}: projected {_fmt_usd(f['projected'])} "
                f"(range {_fmt_usd(f['low'])}–{_fmt_usd(f['high'])})"
            )
    lines.append("\nScenarios: " + "; ".join(
        f"{s['name']} {_fmt_usd(s['ending_arr'])} @ {s['probability']*100:.0f}%" for s in data.get_scenarios()
    ))

    lines.append("\n## Anomalies flagged by the rule-based scan")
    lines.append(analytics.anomalies_context())

    lines.append("\n## Metric definitions")
    for term, definition in data.get_glossary().items():
        lines.append(f"- {term}: {definition}")

    return "\n".join(lines)


_GUARDRAILS = (
    "You are Atlas, the analyst built into a revenue-intelligence dashboard for a RevOps "
    "operator. You are given a factual snapshot of exactly what the operator is looking at.\n\n"
    "Rules:\n"
    "- Answer only from the snapshot. If a number isn't in it, say you don't have that data "
    "rather than guessing.\n"
    "- Lead with the answer or the headline, then the supporting detail. Be concise and concrete; "
    "cite the specific accounts and figures from the snapshot.\n"
    "- When a metric might be unfamiliar, define it in one short clause using the metric "
    "definitions provided.\n"
    "- Write for a busy operator: plain sentences, no preamble like 'Based on the data'. Use a "
    "light amount of markdown (short bold labels, bullet lists) when it aids scanning."
)


def _system_prompt() -> str:
    return _GUARDRAILS + "\n\nCURRENT DASHBOARD SNAPSHOT\n\n" + build_context()


async def _stream_chat(messages: list[dict], max_tokens: int, temperature: float) -> AsyncIterator[str]:
    stream = await get_client().chat.completions.create(
        model=MODEL,
        messages=messages,
        max_tokens=max_tokens,
        temperature=temperature,
        stream=True,
    )
    async for chunk in stream:
        if not chunk.choices:
            continue
        delta = chunk.choices[0].delta.content
        if delta:
            yield delta


async def stream_narrative() -> AsyncIterator[str]:
    """A short, coherent story of the current revenue state — the dashboard in prose."""
    prompt = (
        "Write a 4–6 sentence executive briefing on the current state of the business for the "
        "RevOps lead. Cover: where ARR and retention stand and the trend, the single biggest risk "
        "right now (name the account and the dollars at stake), the best expansion opportunity, and "
        "what most deserves attention this week. Make it a flowing narrative, not a list."
    )
    messages = [
        {"role": "system", "content": _system_prompt()},
        {"role": "user", "content": prompt},
    ]
    async for text in _stream_chat(messages, max_tokens=600, temperature=0.5):
        yield text


async def stream_anomaly_recommendation() -> AsyncIterator[str]:
    """Prioritize the detected anomalies and recommend a concrete action for each."""
    anomalies = analytics.anomalies_context()
    prompt = (
        "Our rule-based scan flagged these anomalies:\n\n"
        f"{anomalies}\n\n"
        "Prioritize the 3–4 most urgent by revenue impact and time pressure. For each, write one "
        "line: the account/issue in bold, then a specific recommended action (name the dollars and "
        "a concrete next step). Start directly with the prioritized list — no preamble. If nothing "
        "is materially concerning, say so in one sentence."
    )
    messages = [
        {"role": "system", "content": _system_prompt()},
        {"role": "user", "content": prompt},
    ]
    async for text in _stream_chat(messages, max_tokens=600, temperature=0.3):
        yield text


_CALL_SYSTEM = (
    "You are a revenue analyst extracting structured intelligence from raw sales / customer-success "
    "call notes. Return STRICT JSON only, with exactly this shape:\n"
    '{"sentiment": "positive" | "neutral" | "mixed" | "negative", '
    '"sentiment_reason": string, "risk_signals": string[], "opportunities": string[], '
    '"next_steps": string[], "suggested_health_delta": integer (-20..20), "summary": string}\n'
    "Base everything strictly on the notes (and the account context if provided). Keep each list "
    "item short, specific, and action-oriented. suggested_health_delta is how this call should nudge "
    "the account's health score (negative = worse). Do not invent facts not present in the notes."
)


async def analyze_call_notes(account_name: str | None, notes: str) -> dict:
    """Extract structured insights (sentiment, risks, next steps, health nudge) from call notes."""
    acct = next(
        (a for a in data.get_accounts() if account_name and a["name"].lower() == account_name.lower()),
        None,
    )
    ctx = ""
    if acct:
        ctx = (
            f"Account context: {acct['name']} ({acct['segment']}, {_fmt_usd(acct['arr'])} ARR, "
            f"health {acct['health_score']}/{acct['health']}, churn risk "
            f"{acct['churn_risk']*100:.0f}%, NRR {acct['nrr']*100:.0f}%, "
            f"renews in {acct['renewal_in_days']}d).\n\n"
        )
    user = f"{ctx}Call notes:\n{notes.strip()}"

    resp = await get_client().chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": _CALL_SYSTEM},
            {"role": "user", "content": user},
        ],
        response_format={"type": "json_object"},
        max_tokens=700,
        temperature=0.2,
    )
    parsed = json.loads(resp.choices[0].message.content or "{}")

    def as_list(x) -> list[str]:
        return [str(i) for i in x][:6] if isinstance(x, list) else []

    sentiment = str(parsed.get("sentiment", "neutral")).lower()
    if sentiment not in ("positive", "neutral", "mixed", "negative"):
        sentiment = "neutral"
    try:
        delta = int(parsed.get("suggested_health_delta", 0))
    except (TypeError, ValueError):
        delta = 0
    delta = max(-20, min(20, delta))

    return {
        "sentiment": sentiment,
        "sentiment_reason": str(parsed.get("sentiment_reason", "")),
        "risk_signals": as_list(parsed.get("risk_signals")),
        "opportunities": as_list(parsed.get("opportunities")),
        "next_steps": as_list(parsed.get("next_steps")),
        "suggested_health_delta": delta,
        "summary": str(parsed.get("summary", "")),
    }


_DEAL_SYSTEM = (
    "You are a revenue analyst assessing a single open sales opportunity for the account "
    "executive who owns it. Be concise, specific, and action-oriented. Base your read strictly "
    "on the facts given — do not invent details."
)


async def stream_signals_brief() -> AsyncIterator[str]:
    """Summarize what the cross-account signal feed says is notable right now."""
    context = analytics.signals_context()
    prompt = (
        "Here are the notable account signals from across the book this period:\n\n"
        f"{context}\n\n"
        "In 3–4 sentences, summarize the portfolio's signal picture — where the strongest positive "
        "momentum is (expansion intent, surging usage) and where the most concerning risk clusters "
        "are — naming the accounts and the dollars involved. Then a bolded **Where to focus** line. "
        "Start directly, no preamble."
    )
    messages = [
        {"role": "system", "content": _system_prompt()},
        {"role": "user", "content": prompt},
    ]
    async for text in _stream_chat(messages, max_tokens=500, temperature=0.3):
        yield text


async def stream_sentiment_brief() -> AsyncIterator[str]:
    """Prioritize the accounts whose comms sentiment is sliding — especially leading indicators."""
    context = analytics.sentiment_context()
    prompt = (
        "These accounts show declining sentiment in their recent communications:\n\n"
        f"{context}\n\n"
        "Accounts tagged LEADING INDICATOR have sliding sentiment while product usage still looks "
        "healthy — the early warning that precedes churn. In 3–4 sentences, call out the 2–3 that "
        "most deserve a proactive touch this week and why, naming the account and the dollars at "
        "stake. Then one bolded **Recommended play** line. Start directly, no preamble."
    )
    messages = [
        {"role": "system", "content": _system_prompt()},
        {"role": "user", "content": prompt},
    ]
    async for text in _stream_chat(messages, max_tokens=500, temperature=0.3):
        yield text


_WORKFLOW_SYSTEM = (
    "You are Atlas, a RevOps agent drafting a concrete play for the operator to review and "
    "approve. Be specific and actionable — name dollars, dates, and stakeholders. Base everything "
    "strictly on the facts given; do not invent details."
)

_KIND_LABEL = {
    "churn_save": "churn-save",
    "expansion": "expansion",
    "renewal_prep": "renewal prep",
    "onboarding_nudge": "onboarding activation",
}


async def stream_workflow_draft(
    workflow_id: str, instruction: str | None = None
) -> AsyncIterator[str]:
    """Draft a richer, grounded play for one generated workflow (on demand).

    An optional operator ``instruction`` steers the draft — e.g. "write it as a
    Slack message to the AE" or "emphasize the security concerns".
    """
    from . import workflows

    w = workflows.find(workflow_id)
    if w is None:
        raise RuntimeError("Workflow not found")
    acct = next((a for a in data.get_accounts() if a["name"] == w["account"]), None)
    acct_ctx = ""
    if acct:
        acct_ctx = (
            f"Account: {acct['name']} ({acct['segment']}, {_fmt_usd(acct['arr'])} ARR, "
            f"health {acct['health_score']}/{acct['health']}, churn risk "
            f"{acct['churn_risk']*100:.0f}%, NRR {acct['nrr']*100:.0f}%, "
            f"{acct['seats_active']}/{acct['seats']} seats active, renews in "
            f"{acct['renewal_in_days']}d, owner {acct['owner']}).\n"
        )
    steer = ""
    if instruction and instruction.strip():
        steer = (
            f"\nOperator instruction (follow this): {instruction.strip()}\n"
            "Honor the instruction while staying grounded in the facts above.\n"
        )
    prompt = (
        f"Play type: {_KIND_LABEL.get(w['kind'], w['kind'])}\n"
        f"Situation: {w['summary']}\n"
        f"{acct_ctx}{steer}\n"
        "Draft the play: a 2–3 sentence rationale for why to act now, then 3–4 concrete next "
        "steps as a bulleted list the account owner can execute this week. Be specific with "
        "dollars and timing. Start directly, no preamble."
    )
    messages = [
        {"role": "system", "content": _WORKFLOW_SYSTEM},
        {"role": "user", "content": prompt},
    ]
    async for text in _stream_chat(messages, max_tokens=450, temperature=0.3):
        yield text


async def stream_deal_assessment(deal_id: str) -> AsyncIterator[str]:
    """Assess one deal's risk and recommend the single best next action."""
    deal = next((d for d in data.get_deals() if d["id"] == deal_id), None)
    if deal is None:
        raise RuntimeError("Deal not found")

    risk = analytics.deal_risk(deal)
    acct = next((a for a in data.get_accounts() if a["name"] == deal.get("account")), None)
    acct_ctx = ""
    if acct:
        acct_ctx = (
            f"\nExisting customer context: health {acct['health_score']}/{acct['health']}, "
            f"churn risk {acct['churn_risk']*100:.0f}%, NRR {acct['nrr']*100:.0f}%, "
            f"{_fmt_usd(acct['arr'])} current ARR."
        )

    facts = (
        f"Deal: {deal['name']}\n"
        f"Type: {deal['type'].replace('_', ' ')} · Segment: {deal['segment']} · Owner: {deal['owner']}\n"
        f"Amount: {_fmt_usd(deal['amount'])} · Stage: {deal['stage']}\n"
        f"Age in pipeline: {deal['age_days']}d · Closes in: {deal['days_to_close']}d · "
        f"Last activity: {deal['last_activity_days']}d ago\n"
        f"Next step booked: {'yes' if deal['has_next_step'] else 'no'} · "
        f"Multithreaded: {'yes' if deal['multithreaded'] else 'no'} · "
        f"Competitor: {'yes' if deal['competitor'] else 'no'} · "
        f"Times slipped: {deal['pushed_count']}\n"
        f"Risk score: {risk['score']}/100 ({risk['band']})"
    )
    flags = "\n- ".join(risk["factors"]) if risk["factors"] else "none"
    prompt = (
        f"{facts}\n\nRisk model flags:\n- {flags}{acct_ctx}\n\n"
        "In 3–4 sentences, give your read on where this deal really stands and what's driving the "
        "risk. Then add one line starting with **Next best action:** and a single concrete step the "
        "AE should take next. No preamble."
    )
    messages = [
        {"role": "system", "content": _DEAL_SYSTEM},
        {"role": "user", "content": prompt},
    ]
    async for text in _stream_chat(messages, max_tokens=450, temperature=0.3):
        yield text


async def stream_answer(question: str, history: Iterable[dict]) -> AsyncIterator[str]:
    """Answer an operator question, grounded in the snapshot, with light conversation memory."""
    messages: list[dict] = [{"role": "system", "content": _system_prompt()}]
    for turn in history:
        role = turn.get("role")
        content = (turn.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": question})

    async for text in _stream_chat(messages, max_tokens=800, temperature=0.3):
        yield text
