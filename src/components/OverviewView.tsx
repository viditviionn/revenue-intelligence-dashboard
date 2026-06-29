import KpiCard from "./KpiCard";
import RevenueChart from "./RevenueChart";
import PipelineFunnel from "./PipelineFunnel";
import NeedsAttention from "./NeedsAttention";
import NarrativeCard from "./NarrativeCard";
import AnomalyCard from "./AnomalyCard";
import { useDashboard } from "../lib/dashboard";
import type { Account } from "../types";

// Tiny deterministic sparkline series per KPI so cards feel alive without a backend feed.
const SPARKS: Record<string, number[]> = {
  "Annual Recurring Revenue": [11.4, 11.9, 12.3, 12.6, 13.1, 13.7, 14.2, 14.8],
  "Net Revenue Retention": [1.07, 1.08, 1.09, 1.1, 1.1, 1.11, 1.11, 1.12],
  "Gross Churn (TTM)": [8.6, 8.4, 8.1, 7.9, 7.7, 7.5, 7.3, 7.1],
  "Active Accounts": [442, 451, 458, 463, 469, 473, 478, 482],
};

export default function OverviewView({
  onOpenAccount,
}: {
  onOpenAccount: (a: Account) => void;
}) {
  const { kpis, mrrTrend, pipeline } = useDashboard();

  return (
    <>
      <div className="grid kpi-grid">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.label} kpi={kpi} spark={SPARKS[kpi.label] ?? []} />
        ))}
      </div>

      <NarrativeCard />

      <AnomalyCard />

      <div className="grid charts-grid">
        <RevenueChart data={mrrTrend} />
        <PipelineFunnel data={pipeline} />
      </div>

      <NeedsAttention onOpenAccount={onOpenAccount} />
    </>
  );
}
