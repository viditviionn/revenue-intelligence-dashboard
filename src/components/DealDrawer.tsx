import { useEffect, useRef, useState } from "react";
import {
  X,
  Sparkles,
  AlertCircle,
  Check,
  Minus,
  Swords,
  History,
} from "lucide-react";
import type { Deal } from "../types";
import { streamDealAssessment } from "../lib/api";
import { formatCurrency } from "../lib/format";

const BAND_LABEL: Record<Deal["riskBand"], string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
};

function Signal({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`deal-signal ${ok ? "good" : "bad"}`}>
      {ok ? <Check size={12} /> : <Minus size={12} />}
      {label}
    </span>
  );
}

function closeClass(days: number): string {
  if (days < 0) return "renewal-urgent";
  if (days <= 14) return "renewal-soon";
  return "";
}

export default function DealDrawer({
  deal,
  onClose,
}: {
  deal: Deal;
  onClose: () => void;
}) {
  const [assessment, setAssessment] = useState("");
  const [status, setStatus] = useState<"streaming" | "done" | "error">(
    "streaming",
  );
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setAssessment("");
    setError(null);
    setStatus("streaming");
    streamDealAssessment(
      deal.id,
      (chunk) => setAssessment((t) => t + chunk),
      ctrl.signal,
    )
      .then(() => setStatus("done"))
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Something went wrong.");
        setStatus("error");
      });
    return () => ctrl.abort();
  }, [deal.id]);

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={`${deal.name} detail`}>
        <div className="drawer-head">
          <div>
            <div className="drawer-eyebrow">
              {deal.account ? "Expansion" : "New business"} · {deal.segment}
            </div>
            <h2 className="drawer-title" style={{ fontSize: 18 }}>
              {deal.name}
            </h2>
            <div className="drawer-owner">Owned by {deal.owner}</div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-badges">
          <span className={`sev-badge ${deal.riskBand}`}>
            {BAND_LABEL[deal.riskBand]} · {deal.riskScore}
          </span>
          <span className="tag">{deal.stage}</span>
          <span className={`tag ${closeClass(deal.daysToClose)}`}>
            {deal.daysToClose < 0
              ? `Overdue ${Math.abs(deal.daysToClose)}d`
              : `Closes in ${deal.daysToClose}d`}
          </span>
        </div>

        <div className="drawer-stats">
          <div className="drawer-stat">
            <div className="ds-label">Amount</div>
            <div className="ds-value">{formatCurrency(deal.amount)}</div>
          </div>
          <div className="drawer-stat">
            <div className="ds-label">Stage</div>
            <div className="ds-value" style={{ fontSize: 15 }}>
              {deal.stage}
            </div>
          </div>
          <div className="drawer-stat">
            <div className="ds-label">Age in pipeline</div>
            <div className="ds-value" style={{ fontSize: 15 }}>
              {deal.ageDays}d
            </div>
          </div>
          <div className="drawer-stat">
            <div className="ds-label">Last activity</div>
            <div className="ds-value" style={{ fontSize: 15 }}>
              {deal.lastActivityDays}d ago
            </div>
          </div>
        </div>

        <div className="drawer-section">
          <div className="drawer-section-title">Deal signals</div>
          <div className="deal-signals">
            <Signal ok={deal.hasNextStep} label="Next step booked" />
            <Signal ok={deal.multithreaded} label="Multithreaded" />
            <span className={`deal-signal ${deal.competitor ? "bad" : "good"}`}>
              <Swords size={12} />
              {deal.competitor ? "Competitor in deal" : "No competitor"}
            </span>
            <span className={`deal-signal ${deal.pushedCount > 0 ? "bad" : "good"}`}>
              <History size={12} />
              {deal.pushedCount > 0
                ? `Slipped ${deal.pushedCount}×`
                : "Never slipped"}
            </span>
          </div>
        </div>

        {deal.riskFactors.length > 0 && (
          <div className="drawer-section">
            <div className="drawer-section-title">Why it's flagged</div>
            <ul className="deal-factors">
              {deal.riskFactors.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="drawer-section">
          <div className="drawer-section-title">
            <Sparkles size={13} style={{ color: "var(--brand)" }} /> AI deal
            assessment
          </div>
          {status === "error" ? (
            <div className="narrative-error" style={{ marginTop: 0 }}>
              <AlertCircle size={14} />
              <span>
                {error}
                {error?.includes("OPENAI_API_KEY")
                  ? " — set a key in backend/.env and restart the API."
                  : ""}
              </span>
            </div>
          ) : (
            <p className="reco-body">
              {assessment}
              {status === "streaming" && <span className="caret" />}
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
