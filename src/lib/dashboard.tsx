import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { fetchDashboard, type Dashboard } from "./api";

const DashboardCtx = createContext<Dashboard | null>(null);
const RefreshCtx = createContext<() => void>(() => {});

/** Access the dashboard data loaded from the API. Must be used under <DashboardProvider>. */
export function useDashboard(): Dashboard {
  const value = useContext(DashboardCtx);
  if (!value) {
    throw new Error("useDashboard must be used within <DashboardProvider>");
  }
  return value;
}

/** Re-fetch the dashboard in place (no loading flash) — e.g. after a workflow
 *  approval changes the underlying data. */
export function useDashboardRefresh(): () => void {
  return useContext(RefreshCtx);
}

/** Fetches /api/dashboard and gates its children behind loading/error states. */
export function DashboardProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const softRef = useRef(false); // refresh without blanking the UI

  useEffect(() => {
    const ctrl = new AbortController();
    setError(null);
    if (!softRef.current) setData(null);
    fetchDashboard(ctrl.signal)
      .then((d) => {
        setData(d);
        softRef.current = false;
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Failed to load dashboard.");
      });
    return () => ctrl.abort();
  }, [reloadKey]);

  const refresh = () => {
    softRef.current = true;
    setReloadKey((k) => k + 1);
  };

  if (error) {
    return (
      <div className="data-state">
        <AlertCircle size={22} style={{ color: "var(--bad)" }} />
        <div className="data-state-title">Couldn’t load dashboard data</div>
        <div className="data-state-sub">{error}</div>
        <button
          className="btn primary"
          onClick={() => {
            softRef.current = false;
            setReloadKey((k) => k + 1);
          }}
        >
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

  return (
    <RefreshCtx.Provider value={refresh}>
      <DashboardCtx.Provider value={data}>{children}</DashboardCtx.Provider>
    </RefreshCtx.Provider>
  );
}
