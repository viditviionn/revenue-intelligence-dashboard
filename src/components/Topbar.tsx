import { Search, Sparkles } from "lucide-react";
import type { View } from "../types";

const TITLES: Record<View, { title: string; sub: string }> = {
  overview: { title: "Revenue Overview", sub: "Overview" },
  accounts: { title: "Accounts", sub: "Accounts" },
  deals: { title: "Deal Inspector", sub: "Deals" },
  sentiment: { title: "Sentiment Early-Warning", sub: "Sentiment" },
  signals: { title: "Signal Feed", sub: "Signal Feed" },
  workflows: { title: "Agent Workflows", sub: "Agent Workflows" },
  forecasting: { title: "Forecasting", sub: "Forecasting" },
  rawdata: { title: "Raw Data", sub: "Raw Data · data dictionary" },
};

export default function Topbar({
  view,
  onAskAtlas,
}: {
  view: View;
  onAskAtlas: () => void;
}) {
  const { title, sub } = TITLES[view];
  return (
    <header className="topbar">
      <div>
        <div className="crumb">Workspace / {sub}</div>
        <h1>{title}</h1>
      </div>

      <div className="search">
        <Search size={15} />
        <input placeholder="Search accounts, owners, workflows…" />
      </div>

      <button className="pill-btn" onClick={onAskAtlas}>
        <Sparkles size={15} />
        Ask Atlas
      </button>
    </header>
  );
}
