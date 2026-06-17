import { useState } from "react";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import KpiCard from "./components/KpiCard";
import RevenueChart from "./components/RevenueChart";
import PipelineFunnel from "./components/PipelineFunnel";
import NeedsAttention from "./components/NeedsAttention";
import AccountsView from "./components/AccountsView";
import AgentWorkflowPanel from "./components/AgentWorkflowPanel";
import ForecastView from "./components/ForecastView";
import { kpis, mrrTrend, pipeline } from "./data/mockData";
import type { Account, View } from "./types";

// Tiny deterministic sparkline series per KPI so cards feel alive without a backend.
const SPARKS: Record<string, number[]> = {
  "Annual Recurring Revenue": [11.4, 11.9, 12.3, 12.6, 13.1, 13.7, 14.2, 14.8],
  "Net Revenue Retention": [1.07, 1.08, 1.09, 1.1, 1.1, 1.11, 1.11, 1.12],
  "Gross Churn (TTM)": [8.6, 8.4, 8.1, 7.9, 7.7, 7.5, 7.3, 7.1],
  "Active Accounts": [442, 451, 458, 463, 469, 473, 478, 482],
};

export default function App() {
  const [view, setView] = useState<View>("overview");
  const [pendingAccount, setPendingAccount] = useState<Account | null>(null);

  function openAccount(account: Account) {
    setPendingAccount(account);
    setView("accounts");
  }

  return (
    <div className="app">
      <Sidebar view={view} onNavigate={setView} />
      <div className="main">
        <Topbar view={view} />
        <div className="content">
          {view === "overview" && (
            <>
              <div className="grid kpi-grid">
                {kpis.map((kpi) => (
                  <KpiCard key={kpi.label} kpi={kpi} spark={SPARKS[kpi.label]} />
                ))}
              </div>

              <div className="grid charts-grid">
                <RevenueChart data={mrrTrend} />
                <PipelineFunnel data={pipeline} />
              </div>

              <NeedsAttention onOpenAccount={openAccount} />
            </>
          )}

          {view === "accounts" && <AccountsView initial={pendingAccount} />}

          {view === "workflows" && <AgentWorkflowPanel />}

          {view === "forecasting" && <ForecastView />}
        </div>
      </div>
    </div>
  );
}
