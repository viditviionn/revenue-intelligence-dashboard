// Pure derivations used by the account drawer. These compute plausible health
// drivers and an activity timeline from an account's own signals, so they work
// regardless of where the account data came from (API or mock).

import type { Account, ActivityItem, HealthDriver } from "../types";
import { daysUntil, formatCurrency } from "./format";

function shift(iso: string, days: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Components of the composite health score, derived from account signals. */
export function healthDrivers(a: Account, today: Date): HealthDriver[] {
  const adoption = Math.round((a.seatsActive / a.seats) * 100);
  const renewalDays = daysUntil(a.renewalDate, today);
  const touchDays = daysUntil(a.lastTouch, today);
  return [
    {
      label: "Product usage",
      weight: Math.round((a.usage - 50) / 2),
      detail: `${a.usage}/100 engagement, ${adoption}% of seats active`,
    },
    {
      label: "Net revenue retention",
      weight: Math.round((a.nrr - 1) * 80),
      detail: `${Math.round(a.nrr * 100)}% trailing-12-month NRR`,
    },
    {
      label: "Renewal proximity",
      weight: renewalDays <= 30 ? -12 : 4,
      detail:
        renewalDays <= 30
          ? "Renewal inside 30 days with open risk"
          : "No near-term renewal pressure",
    },
    {
      label: "Engagement recency",
      weight: touchDays <= -21 ? -10 : 6,
      detail: `Last meaningful touch ${Math.abs(touchDays)} days ago`,
    },
  ];
}

/** A short, plausible activity timeline derived from the account's signals. */
export function accountActivity(a: Account): ActivityItem[] {
  return [
    {
      date: a.lastTouch,
      kind: "meeting",
      text: `${a.owner} held a check-in with the ${a.name} team`,
    },
    {
      date: shift(a.lastTouch, -4),
      kind: "usage",
      text:
        a.usage >= 70
          ? `Weekly active usage up ${4 + (a.healthScore % 5)}% week-over-week`
          : `Weekly active usage down ${6 + (Math.round(a.churnRisk * 100) % 7)}% week-over-week`,
    },
    {
      date: shift(a.lastTouch, -9),
      kind: a.health === "at_risk" ? "support" : "email",
      text:
        a.health === "at_risk"
          ? "Escalated support ticket opened (priority: high)"
          : "Quarterly business review recap sent to champion",
    },
    {
      date: shift(a.lastTouch, -16),
      kind: "agent",
      text: `Atlas recomputed health score → ${a.healthScore}`,
    },
    {
      date: shift(a.lastTouch, -23),
      kind: "billing",
      text: `Invoice ${formatCurrency(a.arr / 12, false)} paid on time`,
    },
  ];
}
