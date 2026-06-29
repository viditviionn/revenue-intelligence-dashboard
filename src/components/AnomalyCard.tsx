import { useEffect, useRef, useState } from "react";
import { Radar, Sparkles, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import type { Anomaly } from "../types";
import { fetchAnomalies, streamAnomalyRecommendation } from "../lib/api";

const SEV_LABEL: Record<Anomaly["severity"], string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const MAX_SHOWN = 6;

export default function AnomalyCard() {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [reco, setReco] = useState("");
  const [recoStatus, setRecoStatus] = useState<
    "idle" | "streaming" | "done" | "error"
  >("idle");
  const [recoError, setRecoError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    fetchAnomalies(ctrl.signal)
      .then((r) => {
        setAnomalies(r.anomalies);
        setLoaded(true);
        if (r.anomalies.length === 0) {
          setRecoStatus("done");
          return;
        }
        setRecoStatus("streaming");
        return streamAnomalyRecommendation(
          (chunk) => setReco((t) => t + chunk),
          ctrl.signal,
        )
          .then(() => setRecoStatus("done"))
          .catch((e) => {
            if (ctrl.signal.aborted) return;
            setRecoError(e instanceof Error ? e.message : "Something went wrong.");
            setRecoStatus("error");
          });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLoaded(true);
      });

    return () => ctrl.abort();
  }, []);

  const counts = {
    high: anomalies.filter((a) => a.severity === "high").length,
    medium: anomalies.filter((a) => a.severity === "medium").length,
    low: anomalies.filter((a) => a.severity === "low").length,
  };
  const shown = expanded ? anomalies : anomalies.slice(0, MAX_SHOWN);
  const overflow = anomalies.length - MAX_SHOWN;

  return (
    <div className="card card-pad anomaly">
      <div className="chart-head">
        <div>
          <h3 style={{ fontSize: 14 }}>
            <Radar
              size={15}
              style={{ verticalAlign: -2, marginRight: 7, color: "var(--warn)" }}
            />
            Anomaly Radar
          </h3>
          <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
            {loaded
              ? `${anomalies.length} flagged · ${counts.high} high, ${counts.medium} medium`
              : "Scanning…"}
          </div>
        </div>
      </div>

      {loaded && anomalies.length === 0 ? (
        <p className="narrative-body">No anomalies detected in the current data.</p>
      ) : (
        <div className="anomaly-grid">
          <div className="anomaly-list">
            {shown.map((a) => (
              <div key={a.id} className="anomaly-row">
                <span className={`sev-badge ${a.severity}`}>
                  {SEV_LABEL[a.severity]}
                </span>
                <div>
                  <div className="anomaly-title">{a.title}</div>
                  <div className="anomaly-detail">{a.detail}</div>
                </div>
              </div>
            ))}
            {overflow > 0 && (
              <button
                className="anomaly-more"
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? (
                  <>
                    <ChevronUp size={13} /> Show less
                  </>
                ) : (
                  <>
                    <ChevronDown size={13} /> Show {overflow} more flagged
                  </>
                )}
              </button>
            )}
          </div>

          <div className="anomaly-reco">
            <div className="reco-head">
              <Sparkles size={13} style={{ color: "var(--brand)" }} />
              AI recommended actions
            </div>
            {recoStatus === "error" ? (
              <div className="narrative-error" style={{ marginTop: 0 }}>
                <AlertCircle size={14} />
                <span>
                  {recoError}
                  {recoError?.includes("OPENAI_API_KEY")
                    ? " — set a key in backend/.env and restart the API."
                    : ""}
                </span>
              </div>
            ) : (
              <p className="reco-body">
                {reco}
                {recoStatus === "streaming" && <span className="caret" />}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
