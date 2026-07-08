import { useState } from "react";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import OverviewView from "./components/OverviewView";
import AccountsView from "./components/AccountsView";
import DealsView from "./components/DealsView";
import SentimentView from "./components/SentimentView";
import SignalsView from "./components/SignalsView";
import AgentWorkflowPanel from "./components/AgentWorkflowPanel";
import ForecastView from "./components/ForecastView";
import RawDataView from "./components/RawDataView";
import AskAtlas from "./components/AskAtlas";
import { DashboardProvider } from "./lib/dashboard";
import type { Account, View } from "./types";

/** The authenticated app shell. Only rendered behind <RequireAuth>. */
export default function DashboardShell() {
  const [view, setView] = useState<View>("overview");
  const [pendingAccount, setPendingAccount] = useState<Account | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);

  function openAccount(account: Account) {
    setPendingAccount(account);
    setView("accounts");
  }

  return (
    <div className="app">
      <Sidebar view={view} onNavigate={setView} />
      <div className="main">
        <Topbar view={view} onAskAtlas={() => setAssistantOpen(true)} />
        <div className="content">
          <DashboardProvider>
            {view === "overview" && <OverviewView onOpenAccount={openAccount} />}
            {view === "accounts" && <AccountsView initial={pendingAccount} />}
            {view === "deals" && <DealsView />}
            {view === "sentiment" && <SentimentView />}
            {view === "signals" && <SignalsView />}
            {view === "workflows" && <AgentWorkflowPanel />}
            {view === "forecasting" && <ForecastView />}
            {view === "rawdata" && <RawDataView />}
          </DashboardProvider>
        </div>
      </div>

      <AskAtlas open={assistantOpen} onClose={() => setAssistantOpen(false)} />
    </div>
  );
}
