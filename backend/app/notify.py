"""Outbound notifications for approved workflow runs.

Pluggable and env-driven, so "run" fires a *real* notification the moment a
channel is configured — with no hardcoded secrets:

  SLACK_WEBHOOK_URL                          Slack incoming webhook (recommended)
  SMTP_HOST / SMTP_PORT / SMTP_USER /
  SMTP_PASSWORD / SMTP_FROM + NOTIFY_EMAIL_TO   email

Delivery never blocks or breaks the approval — every failure is caught and
folded into the returned status string, which is appended to the run log.
"""
from __future__ import annotations

import json
import os
import smtplib
import urllib.request
from email.message import EmailMessage


def _fmt_usd(n: float) -> str:
    n = abs(n)
    return f"${n/1_000_000:.2f}M" if n >= 1_000_000 else f"${n/1_000:.0f}K"


def _slack(text: str) -> bool:
    url = os.getenv("SLACK_WEBHOOK_URL")
    if not url:
        return False
    req = urllib.request.Request(
        url,
        data=json.dumps({"text": text}).encode(),
        headers={"Content-Type": "application/json"},
    )
    urllib.request.urlopen(req, timeout=8).read()
    return True


def _email(subject: str, body: str) -> bool:
    host, to = os.getenv("SMTP_HOST"), os.getenv("NOTIFY_EMAIL_TO")
    if not host or not to:
        return False
    msg = EmailMessage()
    msg["From"] = os.getenv("SMTP_FROM", "atlas@datallmai.com")
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=10) as s:
        if os.getenv("SMTP_STARTTLS", "true").lower() == "true":
            try:
                s.starttls()
            except smtplib.SMTPException:
                pass
        user, pw = os.getenv("SMTP_USER"), os.getenv("SMTP_PASSWORD")
        if user and pw:
            s.login(user, pw)
        s.send_message(msg)
    return True


def notify_workflow_run(w: dict, run_log: str) -> str:
    """Send the approved play to every configured channel; return a delivery note."""
    sign = "-" if w["impact"] < 0 else "+"
    text = (
        f":rotating_light: *Play approved & run* — {w['title']}\n"
        f"{run_log}\n"
        f"Impact {sign}{_fmt_usd(w['impact'])} · confidence "
        f"{w['confidence']*100:.0f}% · {w['account']}"
    )
    subject = f"Atlas: play approved — {w['title']}"

    delivered: list[str] = []
    errors: list[str] = []
    for name, fn in (
        ("Slack", lambda: _slack(text)),
        ("email", lambda: _email(subject, text)),
    ):
        try:
            if fn():
                delivered.append(name)
        except Exception:  # a notification must never break the approval
            errors.append(f"{name} failed")

    if delivered:
        note = "notified via " + ", ".join(delivered)
        return note + (f" ({', '.join(errors)})" if errors else "")
    if errors:
        return "; ".join(errors)
    return "no notification channel configured"
