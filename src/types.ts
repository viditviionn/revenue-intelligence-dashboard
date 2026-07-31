export type View =
  | "overview"
  | "accounts"
  | "deals"
  | "sentiment"
  | "workflows"
  | "forecasting"
  | "rawdata";


export interface Comm {
  date: string;
  channel: "email" | "call" | "ticket" | "chat";
  snippet: string;
  tone: number;
}

export interface SentimentSignal {
  account: string;
  segment: string;
  owner: string;
  arr: number;
  usage: number;
  health: string;
  score: number;
  label: "positive" | "neutral" | "negative";
  trend: "declining" | "stable" | "improving";
  earlyWarning: boolean;
  latest: string;
  comms: Comm[];
}

export interface Deal {
  id: string;
  name: string;
  account: string | null;
  type: "expansion" | "new_business";
  segment: string;
  owner: string;
  amount: number;
  stage: string;
  ageDays: number;
  daysToClose: number;
  lastActivityDays: number;
  hasNextStep: boolean;
  multithreaded: boolean;
  competitor: boolean;
  pushedCount: number;
  riskScore: number;
  riskBand: "high" | "medium" | "low";
  riskFactors: string[];
}

export type HealthBand = "healthy" | "watch" | "at_risk";

export type AccountStage =
  | "Onboarding"
  | "Adopting"
  | "Established"
  | "Expanding"
  | "Renewal";

export type Segment = "SMB" | "Mid-Market" | "Enterprise";

export interface Account {
  id: string;
  name: string;
  segment: Segment;
  stage: AccountStage;
  owner: string;
  /** Annual recurring revenue, in USD. */
  arr: number;
  /** Net revenue retention over the trailing 12 months, as a ratio (1.12 = 112%). */
  nrr: number;
  /** 0–100 composite health score. */
  healthScore: number;
  health: HealthBand;
  /** Probability of churn at next renewal, 0–1. */
  churnRisk: number;
  /** Estimated expansion potential in ARR, USD. */
  expansionPotential: number;
  /** Product engagement, 0–100. */
  usage: number;
  seats: number;
  seatsActive: number;
  renewalDate: string; // ISO date
  lastTouch: string; // ISO date
}

export interface KpiPoint {
  label: string;
  value: number;
  /** Period-over-period delta as a ratio (0.083 = +8.3%). */
  delta: number;
  /** For most KPIs up is good; for churn, down is good. */
  goodDirection: "up" | "down";
  format: "currency" | "percent" | "number";
}

export interface TrendPoint {
  month: string;
  mrr: number;
  newMrr: number;
  expansionMrr: number;
  churnedMrr: number;
}

export interface PipelineStage {
  stage: string;
  count: number;
  value: number;
}

export interface ForecastPoint {
  quarter: string;
  /** Closed/actual ARR for past quarters; null for future quarters. */
  actual: number | null;
  /** Model projection (committed + weighted pipeline). */
  projected: number;
  /** Low/high bounds of the projection's confidence band. */
  low: number;
  high: number;
}

export interface Scenario {
  name: string;
  description: string;
  endingArr: number;
  /** Growth vs. current ARR, as a ratio. */
  growth: number;
  probability: number;
  tone: "good" | "base" | "bad";
}

export interface CallInsights {
  sentiment: "positive" | "neutral" | "mixed" | "negative";
  sentiment_reason: string;
  risk_signals: string[];
  opportunities: string[];
  next_steps: string[];
  suggested_health_delta: number;
  summary: string;
  error?: string;
}

export interface Anomaly {
  id: string;
  severity: "high" | "medium" | "low";
  kind: string;
  title: string;
  detail: string;
  account: string | null;
}

export interface HealthDriver {
  label: string;
  /** Contribution to the composite score, can be negative. */
  weight: number;
  detail: string;
}

export interface ActivityItem {
  date: string; // ISO
  kind: "meeting" | "email" | "usage" | "support" | "agent" | "billing";
  text: string;
}

export type WorkflowStatus =
  | "queued"
  | "running"
  | "awaiting_review"
  | "approved"
  | "dismissed";

export type WorkflowKind =
  | "churn_save"
  | "expansion"
  | "renewal_prep"
  | "onboarding_nudge";

export interface AgentStep {
  label: string;
  detail: string;
  done: boolean;
}

export interface ArtifactMetric {
  label: string;
  value: string;
}
export interface ArtifactLineItem {
  desc: string;
  detail: string;
  amount: string;
}
export interface ArtifactSection {
  heading: string;
  items: string[];
}
export interface WorkflowArtifact {
  type: string;
  title: string;
  summary: string;
  metrics: ArtifactMetric[];
  line_items: ArtifactLineItem[] | null;
  sections: ArtifactSection[];
}

export interface AgentWorkflow {
  id: string;
  kind: WorkflowKind;
  title: string;
  accountId: string;
  accountName: string;
  /** Agent's confidence in the recommendation, 0–1. */
  confidence: number;
  /** Projected ARR impact, USD (negative = revenue at risk being protected). */
  impact: number;
  status: WorkflowStatus;
  summary: string;
  recommendedAction: string;
  steps: AgentStep[];
  createdAgo: string;
  /** The recorded action from an approved & run play; null until run. */
  runLog?: string | null;
  /** The generated deliverable (quote / brief / plan); null until prepared. */
  artifact?: WorkflowArtifact | null;
}
