// Plain-English definitions for every field on the dashboard, surfaced as
// hover tooltips. Mirrors the backend glossary (/api/glossary) so the on-screen
// explanations match how the AI assistant defines the same terms.

export const KPI_TIP: Record<string, string> = {
  "Annual Recurring Revenue":
    "The annualized value of all active subscriptions — your run-rate revenue if nothing changed.",
  "Net Revenue Retention":
    "Revenue from existing customers over the last 12 months, including upsell and minus churn. Above 100% means the base grows on its own.",
  "Gross Churn (TTM)":
    "Share of recurring revenue lost to cancellations and downgrades over the trailing twelve months. Lower is better.",
  "Active Accounts": "Customers with at least one paid, in-use subscription.",
};

export const COLUMN_TIP: Record<string, string> = {
  Account: "The customer, with the assigned account owner below the name.",
  Segment: "Company-size band: SMB, Mid-Market, or Enterprise.",
  Stage: "Where the account is in its lifecycle: Onboarding → Adopting → Established → Expanding → Renewal.",
  ARR: "Annual Recurring Revenue for this account.",
  NRR: "Net Revenue Retention over the trailing 12 months. Green ≥ 100% (growing), red < 100% (shrinking).",
  Health:
    "A 0–100 composite of usage, retention, renewal proximity, and engagement. 75+ healthy, 55–74 watch, below 55 at risk.",
  "Churn risk": "Model-estimated probability the account does not renew at its next renewal date.",
  Usage: "A 0–100 index of product engagement — logins, active features, and seat activation.",
  Renewal: "Days until the next contract renewal. Amber within 45 days, red within 14.",
};

// How each field is actually computed by the backend — shown under the
// definition in the same tooltip. Names the source subsystem for each field.
export const KPI_CALC: Record<string, string> = {
  "Annual Recurring Revenue":
    "Σ ARR across all active accounts. The Δ compares this quarter's bookings with last quarter's.",
  "Net Revenue Retention":
    "ARR-weighted mean of per-account NRR: Σ(NRR × ARR) ÷ Σ ARR.",
  "Gross Churn (TTM)":
    "Book-wide lost-deal ratio: lost ÷ (won + lost). Δ is the quarter-over-quarter change in that rate.",
  "Active Accounts": "Count of accounts with an active subscription.",
};

export const COLUMN_CALC: Record<string, string> = {
  Segment:
    "Bucketed from employee count: <500 = SMB, 500–5,000 = Mid-Market, >5,000 = Enterprise.",
  ARR: "Sum of the account's won-deal value (CRM).",
  NRR: "Current MRR ÷ MRR twelve months ago (billing system).",
  Health:
    "0–100 composite of usage (product), NPS/tickets (support), NRR/churn — band ≥75 healthy, 55–74 watch, <55 at risk.",
  "Churn risk":
    "The account's own lost-deal ratio: lost ÷ (won + lost) deals (CRM).",
  Usage:
    "Product-analytics index: 50% active-users ÷ seats, 30% feature breadth, 20% login frequency.",
  Renewal: "Contract start + term, minus today (billing system).",
};
