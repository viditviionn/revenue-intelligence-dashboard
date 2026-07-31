// Thin client for the Atlas backend. AI endpoints stream Server-Sent Events;
// we read the response body and forward each text chunk to a callback.

import type {
  Account,
  AgentWorkflow,
  Anomaly,
  CallInsights,
  Deal,
  ForecastPoint,
  KpiPoint,
  PipelineStage,
  Scenario,
  SentimentSignal,
  TrendPoint,
  WorkflowArtifact,
} from "../types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "";

export interface AskTurn {
  role: "user" | "assistant";
  content: string;
}

/** POST `path` and stream JSON SSE chunks, calling `onText` for each text delta. */
async function streamPost(
  path: string,
  body: unknown,
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE events are separated by a blank line.
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";

    for (const event of events) {
      const line = event.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;

      const evt = JSON.parse(payload) as {
        text?: string;
        error?: string;
        done?: boolean;
      };
      if (evt.error) throw new Error(evt.error);
      if (evt.done) return;
      if (evt.text) onText(evt.text);
    }
  }
}

export function streamNarrative(
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamPost("/api/narrative", {}, onText, signal);
}

export function streamAsk(
  question: string,
  history: AskTurn[],
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamPost("/api/ask", { question, history }, onText, signal);
}

export function streamAnomalyRecommendation(
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamPost("/api/anomalies/recommend", {}, onText, signal);
}

export async function fetchAnomalies(
  signal?: AbortSignal,
): Promise<{ count: number; anomalies: Anomaly[] }> {
  const res = await fetch(`${API_BASE}/api/anomalies`, { signal });
  if (!res.ok) throw new Error(`Failed to load anomalies (${res.status})`);
  return res.json();
}

export async function fetchDeals(
  signal?: AbortSignal,
): Promise<{ count: number; deals: Deal[] }> {
  const res = await fetch(`${API_BASE}/api/deals`, { signal });
  if (!res.ok) throw new Error(`Failed to load deals (${res.status})`);
  const d = await res.json();
  return {
    count: d.count,
    deals: d.deals.map((x: any) => ({
      id: x.id,
      name: x.name,
      account: x.account,
      type: x.type,
      segment: x.segment,
      owner: x.owner,
      amount: x.amount,
      stage: x.stage,
      ageDays: x.age_days,
      daysToClose: x.days_to_close,
      lastActivityDays: x.last_activity_days,
      hasNextStep: x.has_next_step,
      multithreaded: x.multithreaded,
      competitor: x.competitor,
      pushedCount: x.pushed_count,
      riskScore: x.risk_score,
      riskBand: x.risk_band,
      riskFactors: x.risk_factors,
    })),
  };
}

export function streamDealAssessment(
  dealId: string,
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamPost("/api/deals/assess", { deal_id: dealId }, onText, signal);
}

export async function fetchSentiment(signal?: AbortSignal): Promise<{
  count: number;
  declining: number;
  early_warning: number;
  accounts: SentimentSignal[];
}> {
  const res = await fetch(`${API_BASE}/api/sentiment`, { signal });
  if (!res.ok) throw new Error(`Failed to load sentiment (${res.status})`);
  const d = await res.json();
  return {
    count: d.count,
    declining: d.declining,
    early_warning: d.early_warning,
    accounts: d.accounts.map((s: any) => ({
      account: s.account,
      segment: s.segment,
      owner: s.owner,
      arr: s.arr,
      usage: s.usage,
      health: s.health,
      score: s.score,
      label: s.label,
      trend: s.trend,
      earlyWarning: s.early_warning,
      latest: s.latest,
      comms: s.comms,
    })),
  };
}

export function streamSentimentBrief(
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamPost("/api/sentiment/brief", {}, onText, signal);
}

export async function approveWorkflow(
  id: string,
): Promise<{ status: string; run_log?: string; artifact?: WorkflowArtifact | null }> {
  const res = await fetch(`${API_BASE}/api/workflows/${id}/approve`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(`Approve failed (${res.status})`);
  return res.json();
}

export async function prepareWorkflow(
  id: string,
): Promise<{ artifact: WorkflowArtifact | null }> {
  const res = await fetch(`${API_BASE}/api/workflows/${id}/prepare`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(`Prepare failed (${res.status})`);
  return res.json();
}

export async function dismissWorkflow(id: string): Promise<{ status: string }> {
  const res = await fetch(`${API_BASE}/api/workflows/${id}/dismiss`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(`Dismiss failed (${res.status})`);
  return res.json();
}

export function streamWorkflowDraft(
  id: string,
  instruction: string,
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamPost(
    `/api/workflows/${id}/draft`,
    { instruction: instruction || null },
    onText,
    signal,
  );
}

export async function analyzeCallNotes(
  accountName: string | null,
  notes: string,
  signal?: AbortSignal,
): Promise<CallInsights> {
  const res = await fetch(`${API_BASE}/api/insights/call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account_name: accountName, notes }),
    signal,
  });
  if (!res.ok) throw new Error(`Analysis failed (${res.status})`);
  return res.json();
}

export interface HealthResponse {
  status: string;
  ai_enabled: boolean;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/health`);
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return res.json();
}

// --- Dashboard data -----------------------------------------------------------

export interface Dashboard {
  today: Date;
  kpis: KpiPoint[];
  mrrTrend: TrendPoint[];
  pipeline: PipelineStage[];
  accounts: Account[];
  workflows: AgentWorkflow[];
  forecast: ForecastPoint[];
  scenarios: Scenario[];
  glossary: Record<string, string>;
}

/** Load the full dashboard from the API and map snake_case → the frontend types. */
export async function fetchDashboard(signal?: AbortSignal): Promise<Dashboard> {
  const res = await fetch(`${API_BASE}/api/dashboard`, { signal });
  if (!res.ok) throw new Error(`Failed to load dashboard (${res.status})`);
  const d = await res.json();

  return {
    today: new Date(`${d.today}T00:00:00Z`),
    kpis: d.kpis.map((k: any) => ({
      label: k.label,
      value: k.value,
      delta: k.delta,
      goodDirection: k.good_direction,
      format: k.format,
    })),
    mrrTrend: d.mrr_trend.map((m: any) => ({
      month: m.month,
      mrr: m.mrr,
      newMrr: m.new_mrr,
      expansionMrr: m.expansion_mrr,
      churnedMrr: m.churned_mrr,
    })),
    pipeline: d.pipeline,
    accounts: d.accounts.map((a: any) => ({
      id: a.id,
      name: a.name,
      segment: a.segment,
      stage: a.stage,
      owner: a.owner,
      arr: a.arr,
      nrr: a.nrr,
      healthScore: a.health_score,
      health: a.health,
      churnRisk: a.churn_risk,
      expansionPotential: a.expansion_potential,
      usage: a.usage,
      seats: a.seats,
      seatsActive: a.seats_active,
      renewalDate: a.renewal_date,
      lastTouch: a.last_touch,
    })),
    workflows: d.workflows.map((w: any) => ({
      id: w.id,
      kind: w.kind,
      title: w.title,
      accountId: "",
      accountName: w.account,
      confidence: w.confidence,
      impact: w.impact,
      status: w.status,
      summary: w.summary,
      recommendedAction: w.recommended_action,
      steps: w.steps.map((s: any) => ({
        label: s.label,
        detail: s.detail,
        done: s.done,
      })),
      createdAgo: w.created_ago,
      runLog: w.run_log ?? null,
      artifact: w.artifact ?? null,
    })),
    forecast: d.forecast,
    scenarios: d.scenarios.map((s: any) => ({
      name: s.name,
      description: s.description,
      endingArr: s.ending_arr,
      growth: s.growth,
      probability: s.probability,
      tone: s.tone,
    })),
    glossary: d.glossary,
  };
}
