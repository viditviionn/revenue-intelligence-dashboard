import {
  LayoutDashboard,
  Building2,
  Briefcase,
  HeartPulse,
  Rss,
  Bot,
  LineChart,
  Table2,
  Settings,
  TrendingUp,
  LogOut,
} from "lucide-react";
import type { View } from "../types";
import { useAuth } from "../lib/auth";

const nav: { view: View; icon: typeof Bot; label: string; badge?: number }[] = [
  { view: "overview", icon: LayoutDashboard, label: "Overview" },
  { view: "accounts", icon: Building2, label: "Accounts" },
  { view: "deals", icon: Briefcase, label: "Deals" },
  { view: "sentiment", icon: HeartPulse, label: "Sentiment" },
  { view: "signals", icon: Rss, label: "Signal Feed" },
  { view: "workflows", icon: Bot, label: "Agent Workflows", badge: 3 },
  { view: "forecasting", icon: LineChart, label: "Forecasting" },
  { view: "rawdata", icon: Table2, label: "Raw Data" },
];

interface Props {
  view: View;
  onNavigate: (view: View) => void;
}

export default function Sidebar({ view, onNavigate }: Props) {
  const { user, signOut } = useAuth();
  const email = user?.email ?? "";
  const name = (user?.user_metadata?.full_name as string | undefined) ?? email;
  const initials =
    email
      .split("@")[0]
      .split(/[.\-_]/)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("")
      .slice(0, 2) || "U";

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <TrendingUp size={18} />
        </div>
        <div>
          <div className="brand-name">Atlas</div>
          <div className="brand-sub">Revenue Intelligence</div>
        </div>
      </div>

      <div className="nav-label">Workspace</div>
      {nav.map((item) => (
        <button
          key={item.view}
          className={`nav-item${view === item.view ? " active" : ""}`}
          onClick={() => onNavigate(item.view)}
          aria-current={view === item.view ? "page" : undefined}
        >
          <item.icon size={17} />
          <span>{item.label}</span>
          {item.badge ? <span className="badge">{item.badge}</span> : null}
        </button>
      ))}

      <div className="nav-label">System</div>
      <button className="nav-item">
        <Settings size={17} />
        <span>Settings</span>
      </button>

      <div className="sidebar-foot">
        <div className="avatar">{initials}</div>
        <div className="sidebar-foot-id">
          <div className="sidebar-foot-name">{name}</div>
          <div className="sidebar-foot-role">RevOps Operator</div>
        </div>
        <button
          className="sidebar-signout"
          onClick={() => void signOut()}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}
