import type {
  Account,
  ActivityItem,
  AgentWorkflow,
  ForecastPoint,
  HealthBand,
  HealthDriver,
  KpiPoint,
  PipelineStage,
  Scenario,
  TrendPoint,
} from "../types";
import { formatCurrency } from "../lib/format";

/**
 * Reference "now" for the demo dataset. Pinning this keeps renewal countdowns and
 * relative dates stable regardless of when the dashboard is opened.
 */
export const TODAY = new Date("2026-06-17T00:00:00Z");

export const kpis: KpiPoint[] = [
  { label: "Annual Recurring Revenue", value: 14_820_000, delta: 0.083, goodDirection: "up", format: "currency" },
  { label: "Net Revenue Retention", value: 1.118, delta: 0.021, goodDirection: "up", format: "percent" },
  { label: "Gross Churn (TTM)", value: 0.071, delta: -0.012, goodDirection: "down", format: "percent" },
  { label: "Active Accounts", value: 482, delta: 0.044, goodDirection: "up", format: "number" },
];

export const mrrTrend: TrendPoint[] = [
  { month: "Jan", mrr: 1_012_000, newMrr: 58_000, expansionMrr: 31_000, churnedMrr: -22_000 },
  { month: "Feb", mrr: 1_058_000, newMrr: 61_000, expansionMrr: 29_000, churnedMrr: -44_000 },
  { month: "Mar", mrr: 1_104_000, newMrr: 67_000, expansionMrr: 35_000, churnedMrr: -56_000 },
  { month: "Apr", mrr: 1_141_000, newMrr: 54_000, expansionMrr: 41_000, churnedMrr: -58_000 },
  { month: "May", mrr: 1_189_000, newMrr: 72_000, expansionMrr: 38_000, churnedMrr: -62_000 },
  { month: "Jun", mrr: 1_235_000, newMrr: 69_000, expansionMrr: 44_000, churnedMrr: -67_000 },
];

export const pipeline: PipelineStage[] = [
  { stage: "Qualified", count: 64, value: 3_840_000 },
  { stage: "Discovery", count: 41, value: 2_870_000 },
  { stage: "Proposal", count: 23, value: 1_955_000 },
  { stage: "Negotiation", count: 12, value: 1_320_000 },
  { stage: "Commit", count: 7, value: 910_000 },
];

function band(score: number): HealthBand {
  if (score >= 75) return "healthy";
  if (score >= 55) return "watch";
  return "at_risk";
}

interface AccountSeed {
  name: string;
  segment: Account["segment"];
  stage: Account["stage"];
  owner: string;
  arr: number;
  nrr: number;
  score: number;
  churnRisk: number;
  expansionPotential: number;
  usage: number;
  seats: number;
  seatsActive: number;
  renewalDate: string;
  lastTouch: string;
}

const seeds: AccountSeed[] = [
  { name: "Northwind Logistics", segment: "Enterprise", stage: "Renewal", owner: "Priya Nair", arr: 612_000, nrr: 0.94, score: 48, churnRisk: 0.62, expansionPotential: 80_000, usage: 41, seats: 540, seatsActive: 198, renewalDate: "2026-07-09", lastTouch: "2026-05-28" },
  { name: "Cobalt Health", segment: "Enterprise", stage: "Established", owner: "Marcus Lee", arr: 548_000, nrr: 1.21, score: 88, churnRisk: 0.07, expansionPotential: 140_000, usage: 86, seats: 410, seatsActive: 372, renewalDate: "2026-11-30", lastTouch: "2026-06-11" },
  { name: "Harbor Freight Co", segment: "Mid-Market", stage: "Expanding", owner: "Dana Whitfield", arr: 196_000, nrr: 1.34, score: 91, churnRisk: 0.05, expansionPotential: 96_000, usage: 90, seats: 180, seatsActive: 171, renewalDate: "2027-01-15", lastTouch: "2026-06-14" },
  { name: "Sable & Crane", segment: "Mid-Market", stage: "Renewal", owner: "Priya Nair", arr: 142_000, nrr: 0.88, score: 52, churnRisk: 0.55, expansionPotential: 0, usage: 38, seats: 120, seatsActive: 44, renewalDate: "2026-06-30", lastTouch: "2026-05-19" },
  { name: "Vertex Manufacturing", segment: "Enterprise", stage: "Adopting", owner: "Marcus Lee", arr: 430_000, nrr: 1.02, score: 67, churnRisk: 0.24, expansionPotential: 70_000, usage: 58, seats: 360, seatsActive: 214, renewalDate: "2026-09-22", lastTouch: "2026-06-08" },
  { name: "Lumen Retail Group", segment: "Enterprise", stage: "Expanding", owner: "Dana Whitfield", arr: 388_000, nrr: 1.28, score: 84, churnRisk: 0.09, expansionPotential: 120_000, usage: 81, seats: 300, seatsActive: 268, renewalDate: "2026-12-04", lastTouch: "2026-06-13" },
  { name: "Pinecrest Financial", segment: "Mid-Market", stage: "Established", owner: "Sam Okafor", arr: 168_000, nrr: 1.07, score: 73, churnRisk: 0.18, expansionPotential: 34_000, usage: 70, seats: 140, seatsActive: 109, renewalDate: "2026-08-17", lastTouch: "2026-06-02" },
  { name: "Atlas Robotics", segment: "Mid-Market", stage: "Onboarding", owner: "Sam Okafor", arr: 88_000, nrr: 1.0, score: 61, churnRisk: 0.3, expansionPotential: 22_000, usage: 49, seats: 90, seatsActive: 38, renewalDate: "2027-02-28", lastTouch: "2026-06-10" },
  { name: "Greywater Utilities", segment: "Enterprise", stage: "Renewal", owner: "Marcus Lee", arr: 503_000, nrr: 0.91, score: 44, churnRisk: 0.68, expansionPotential: 0, usage: 33, seats: 470, seatsActive: 142, renewalDate: "2026-07-01", lastTouch: "2026-05-12" },
  { name: "Maple & Co Accounting", segment: "SMB", stage: "Established", owner: "Sam Okafor", arr: 42_000, nrr: 1.05, score: 78, churnRisk: 0.14, expansionPotential: 9_000, usage: 74, seats: 40, seatsActive: 33, renewalDate: "2026-10-09", lastTouch: "2026-06-06" },
  { name: "Brightline Media", segment: "Mid-Market", stage: "Adopting", owner: "Dana Whitfield", arr: 134_000, nrr: 0.97, score: 59, churnRisk: 0.36, expansionPotential: 18_000, usage: 52, seats: 110, seatsActive: 61, renewalDate: "2026-08-03", lastTouch: "2026-05-30" },
  { name: "Quartz Semiconductor", segment: "Enterprise", stage: "Expanding", owner: "Priya Nair", arr: 661_000, nrr: 1.39, score: 93, churnRisk: 0.04, expansionPotential: 180_000, usage: 92, seats: 520, seatsActive: 491, renewalDate: "2027-03-11", lastTouch: "2026-06-15" },
  { name: "Riverside Clinics", segment: "Mid-Market", stage: "Established", owner: "Marcus Lee", arr: 158_000, nrr: 1.09, score: 76, churnRisk: 0.15, expansionPotential: 40_000, usage: 72, seats: 130, seatsActive: 101, renewalDate: "2026-09-05", lastTouch: "2026-06-09" },
  { name: "Onyx Capital", segment: "Enterprise", stage: "Renewal", owner: "Priya Nair", arr: 472_000, nrr: 0.99, score: 64, churnRisk: 0.28, expansionPotential: 55_000, usage: 63, seats: 380, seatsActive: 247, renewalDate: "2026-07-21", lastTouch: "2026-06-04" },
  { name: "Foundry Apparel", segment: "SMB", stage: "Adopting", owner: "Sam Okafor", arr: 36_000, nrr: 0.92, score: 50, churnRisk: 0.49, expansionPotential: 0, usage: 40, seats: 35, seatsActive: 14, renewalDate: "2026-07-15", lastTouch: "2026-05-22" },
  { name: "Cedar Point Hotels", segment: "Mid-Market", stage: "Expanding", owner: "Dana Whitfield", arr: 211_000, nrr: 1.31, score: 87, churnRisk: 0.06, expansionPotential: 78_000, usage: 83, seats: 175, seatsActive: 159, renewalDate: "2026-12-19", lastTouch: "2026-06-12" },
  { name: "Solstice Energy", segment: "Enterprise", stage: "Adopting", owner: "Marcus Lee", arr: 397_000, nrr: 1.04, score: 69, churnRisk: 0.22, expansionPotential: 64_000, usage: 60, seats: 340, seatsActive: 205, renewalDate: "2026-10-27", lastTouch: "2026-06-07" },
  { name: "Birch & Vine", segment: "SMB", stage: "Established", owner: "Sam Okafor", arr: 29_000, nrr: 1.12, score: 80, churnRisk: 0.11, expansionPotential: 7_000, usage: 77, seats: 28, seatsActive: 24, renewalDate: "2026-11-02", lastTouch: "2026-06-05" },
  { name: "Tidewater Shipping", segment: "Enterprise", stage: "Renewal", owner: "Priya Nair", arr: 534_000, nrr: 0.96, score: 57, churnRisk: 0.41, expansionPotential: 30_000, usage: 55, seats: 450, seatsActive: 233, renewalDate: "2026-07-28", lastTouch: "2026-05-31" },
  { name: "Halcyon Software", segment: "Mid-Market", stage: "Expanding", owner: "Dana Whitfield", arr: 187_000, nrr: 1.27, score: 85, churnRisk: 0.08, expansionPotential: 62_000, usage: 82, seats: 150, seatsActive: 138, renewalDate: "2027-01-30", lastTouch: "2026-06-13" },
  { name: "Aspen Biotech", segment: "Enterprise", stage: "Established", owner: "Marcus Lee", arr: 456_000, nrr: 1.14, score: 81, churnRisk: 0.1, expansionPotential: 95_000, usage: 79, seats: 360, seatsActive: 311, renewalDate: "2026-12-12", lastTouch: "2026-06-10" },
  { name: "Crescent Mobility", segment: "Mid-Market", stage: "Adopting", owner: "Sam Okafor", arr: 121_000, nrr: 0.95, score: 56, churnRisk: 0.38, expansionPotential: 15_000, usage: 50, seats: 100, seatsActive: 52, renewalDate: "2026-08-25", lastTouch: "2026-05-27" },
  { name: "Ironwood Construction", segment: "Mid-Market", stage: "Renewal", owner: "Priya Nair", arr: 176_000, nrr: 0.9, score: 53, churnRisk: 0.52, expansionPotential: 0, usage: 44, seats: 145, seatsActive: 63, renewalDate: "2026-07-06", lastTouch: "2026-05-20" },
  { name: "Meridian Insurance", segment: "Enterprise", stage: "Expanding", owner: "Dana Whitfield", arr: 589_000, nrr: 1.33, score: 90, churnRisk: 0.05, expansionPotential: 160_000, usage: 88, seats: 480, seatsActive: 441, renewalDate: "2027-02-14", lastTouch: "2026-06-15" },
];

export const accounts: Account[] = seeds.map((s, i) => ({
  id: `acct_${String(i + 1).padStart(3, "0")}`,
  name: s.name,
  segment: s.segment,
  stage: s.stage,
  owner: s.owner,
  arr: s.arr,
  nrr: s.nrr,
  healthScore: s.score,
  health: band(s.score),
  churnRisk: s.churnRisk,
  expansionPotential: s.expansionPotential,
  usage: s.usage,
  seats: s.seats,
  seatsActive: s.seatsActive,
  renewalDate: s.renewalDate,
  lastTouch: s.lastTouch,
}));

export const workflows: AgentWorkflow[] = [
  {
    id: "wf_2041",
    kind: "churn_save",
    title: "Churn-save play for Greywater Utilities",
    accountId: "acct_009",
    accountName: "Greywater Utilities",
    confidence: 0.86,
    impact: -503_000,
    status: "awaiting_review",
    summary:
      "Usage dropped 31% over 60 days and the executive sponsor left in May. Renewal is 14 days out with no mutual close plan on file.",
    recommendedAction:
      "Escalate to a save play: schedule an exec business review, surface the migration-blocker ticket to support, and offer a 2-month success extension.",
    steps: [
      { label: "Detect risk", detail: "Usage + sponsor-change signals crossed threshold", done: true },
      { label: "Assemble context", detail: "Pulled 90d usage, support tickets, contract terms", done: true },
      { label: "Draft save play", detail: "Generated EBR agenda + extension offer", done: true },
      { label: "Operator review", detail: "Awaiting AE approval before outreach", done: false },
      { label: "Execute", detail: "Send sequence + book EBR", done: false },
    ],
    createdAgo: "12m ago",
  },
  {
    id: "wf_2042",
    kind: "expansion",
    title: "Seat expansion at Quartz Semiconductor",
    accountId: "acct_012",
    accountName: "Quartz Semiconductor",
    confidence: 0.79,
    impact: 180_000,
    status: "awaiting_review",
    summary:
      "94% of seats active with a 3-week waitlist on provisioning. Two new business units onboarded last quarter. NRR trending 139%.",
    recommendedAction:
      "Generate a 120-seat expansion quote and route to the AE with usage evidence and a tailored ROI one-pager for the champion.",
    steps: [
      { label: "Detect signal", detail: "Seat saturation + new-BU adoption", done: true },
      { label: "Size opportunity", detail: "Modeled 120 incremental seats", done: true },
      { label: "Draft quote + ROI", detail: "Generated quote and champion deck", done: true },
      { label: "Operator review", detail: "Awaiting AE approval", done: false },
      { label: "Execute", detail: "Send to champion", done: false },
    ],
    createdAgo: "34m ago",
  },
  {
    id: "wf_2043",
    kind: "renewal_prep",
    title: "Renewal prep for Onyx Capital",
    accountId: "acct_014",
    accountName: "Onyx Capital",
    confidence: 0.72,
    impact: 472_000,
    status: "running",
    summary:
      "Renewal in 34 days. Health is mixed (64). Agent is compiling a renewal brief and flagging two unresolved security-review items.",
    recommendedAction:
      "Compile renewal brief, attach updated SOC 2 report, and pre-draft a flat renewal with an optional premium-support upsell.",
    steps: [
      { label: "Detect milestone", detail: "Renewal window opened", done: true },
      { label: "Assemble brief", detail: "Compiling usage, NPS, open tickets", done: true },
      { label: "Draft renewal", detail: "Generating renewal + upsell options", done: false },
      { label: "Operator review", detail: "Pending", done: false },
    ],
    createdAgo: "1h ago",
  },
  {
    id: "wf_2044",
    kind: "onboarding_nudge",
    title: "Onboarding nudge for Foundry Apparel",
    accountId: "acct_015",
    accountName: "Foundry Apparel",
    confidence: 0.68,
    impact: -36_000,
    status: "approved",
    summary:
      "Only 14 of 35 seats activated 40 days post-kickoff. First-value milestone not reached. Approved nudge sequence is now live.",
    recommendedAction:
      "Trigger a 3-touch activation sequence to admins and book a guided setup session with the onboarding specialist.",
    steps: [
      { label: "Detect stall", detail: "Activation below 50% at day 40", done: true },
      { label: "Draft sequence", detail: "Generated 3-touch activation plan", done: true },
      { label: "Operator review", detail: "Approved by Sam Okafor", done: true },
      { label: "Execute", detail: "Sequence sending", done: true },
    ],
    createdAgo: "3h ago",
  },
  {
    id: "wf_2045",
    kind: "churn_save",
    title: "Churn-save play for Ironwood Construction",
    accountId: "acct_023",
    accountName: "Ironwood Construction",
    confidence: 0.74,
    impact: -176_000,
    status: "queued",
    summary:
      "NRR slipped to 90% and the renewal is 19 days out. Last meaningful touch was 28 days ago. Agent is queued to assemble context.",
    recommendedAction:
      "Awaiting capacity — agent will assemble a save play and route to Priya Nair on start.",
    steps: [
      { label: "Detect risk", detail: "NRR decline + stale engagement", done: true },
      { label: "Assemble context", detail: "Queued", done: false },
      { label: "Draft save play", detail: "Queued", done: false },
      { label: "Operator review", detail: "Queued", done: false },
    ],
    createdAgo: "5h ago",
  },
];

export const forecast: ForecastPoint[] = [
  { quarter: "Q1 '25", actual: 11_200_000, projected: 11_200_000, low: 11_200_000, high: 11_200_000 },
  { quarter: "Q2 '25", actual: 11_950_000, projected: 11_950_000, low: 11_950_000, high: 11_950_000 },
  { quarter: "Q3 '25", actual: 12_780_000, projected: 12_780_000, low: 12_780_000, high: 12_780_000 },
  { quarter: "Q4 '25", actual: 13_690_000, projected: 13_690_000, low: 13_690_000, high: 13_690_000 },
  { quarter: "Q1 '26", actual: 14_820_000, projected: 14_820_000, low: 14_820_000, high: 14_820_000 },
  { quarter: "Q2 '26", actual: null, projected: 15_910_000, low: 15_510_000, high: 16_280_000 },
  { quarter: "Q3 '26", actual: null, projected: 17_140_000, low: 16_360_000, high: 17_920_000 },
  { quarter: "Q4 '26", actual: null, projected: 18_530_000, low: 17_240_000, high: 19_810_000 },
];

export const scenarios: Scenario[] = [
  {
    name: "Upside",
    description: "Top expansion plays land and at-risk renewals are saved.",
    endingArr: 19_810_000,
    growth: 0.336,
    probability: 0.2,
    tone: "good",
  },
  {
    name: "Base",
    description: "Weighted pipeline converts at trailing rates; NRR holds at 112%.",
    endingArr: 18_530_000,
    growth: 0.25,
    probability: 0.55,
    tone: "base",
  },
  {
    name: "Downside",
    description: "Two enterprise renewals slip and SMB churn ticks up.",
    endingArr: 17_240_000,
    growth: 0.163,
    probability: 0.25,
    tone: "bad",
  },
];

/** Components of the composite health score, derived from account signals. */
export function healthDrivers(a: Account): HealthDriver[] {
  const adoption = Math.round((a.seatsActive / a.seats) * 100);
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
      weight: daysUntilLocal(a.renewalDate) <= 30 ? -12 : 4,
      detail:
        daysUntilLocal(a.renewalDate) <= 30
          ? "Renewal inside 30 days with open risk"
          : "No near-term renewal pressure",
    },
    {
      label: "Engagement recency",
      weight: daysUntilLocal(a.lastTouch) <= -21 ? -10 : 6,
      detail: `Last meaningful touch ${Math.abs(
        daysUntilLocal(a.lastTouch)
      )} days ago`,
    },
  ];
}

/** A short, plausible activity timeline derived from the account's signals. */
export function accountActivity(a: Account): ActivityItem[] {
  const items: ActivityItem[] = [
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
          ? `Escalated support ticket opened (priority: high)`
          : `Quarterly business review recap sent to champion`,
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
  return items;
}

function shift(iso: string, days: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysUntilLocal(iso: string): number {
  return Math.round((new Date(iso).getTime() - TODAY.getTime()) / 86_400_000);
}
