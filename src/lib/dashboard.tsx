import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { fetchDashboard, type Dashboard } from "./api";

const DashboardCtx = createContext<Dashboard | null>(null);

/** Access the dashboard data loaded from the API. Must be used under <DashboardProvider>. */
export function useDashboard(): Dashboard {
  const value = useContext(DashboardCtx);
  if (!value) {
    throw new Error("useDashboard must be used within <DashboardProvider>");
  }
  return value;
}

/** Fetches /api/dashboard once and gates its children behind loading/error states. */
export function DashboardProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setError(null);
    setData(null);
    fetchDashboard(ctrl.signal)
      .then(setData)
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Failed to load dashboard.");
      });
    return () => ctrl.abort();
  }, [reloadKey]);

  if (error) {
    return (
      <div className="data-state">
        <AlertCircle size={22} style={{ color: "var(--bad)" }} />
        <div className="data-state-title">Couldn’t load dashboard data</div>
        <div className="data-state-sub">{error}</div>
        <button className="btn primary" onClick={() => setReloadKey((k) => k + 1)}>
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="data-state">
        <Loader2 size={22} className="spin" style={{ color: "var(--brand)" }} />
        <div className="data-state-title">Loading dashboard…</div>
      </div>
    );
  }

  return <DashboardCtx.Provider value={data}>{children}</DashboardCtx.Provider>;
}
