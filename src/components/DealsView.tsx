import { useEffect, useState } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import type { Deal } from "../types";
import { fetchDeals } from "../lib/api";
import { formatCurrency } from "../lib/format";
import DealDrawer from "./DealDrawer";

const BAND_LABEL: Record<Deal["riskBand"], string> = {
  high: "High",
  medium: "Med",
  low: "Low",
};

function bandColor(band: Deal["riskBand"]): string {
  return band === "high"
    ? "var(--bad)"
    : band === "medium"
      ? "var(--warn)"
      : "var(--good)";
}

function CloseCell({ days }: { days: number }) {
  const cls = days < 0 ? "renewal-urgent" : days <= 14 ? "renewal-soon" : "";
  return (
    <span className={cls}>{days < 0 ? `${Math.abs(days)}d overdue` : `${days}d`}</span>
  );
}

export default function DealsView() {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Deal | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchDeals(ctrl.signal)
      .then((r) => setDeals(r.deals))
      .catch((e) => {
        if (!ctrl.signal.aborted)
          setError(e instanceof Error ? e.message : "Failed to load deals.");
      });
    return () => ctrl.abort();
  }, []);

  if (error) {
    return (
      <div className="data-state">
        <AlertCircle size={22} style={{ color: "var(--bad)" }} />
        <div className="data-state-title">Couldn’t load deals</div>
        <div className="data-state-sub">{error}</div>
      </div>
    );
  }
  if (!deals) {
    return (
      <div className="data-state">
        <Loader2 size={22} className="spin" style={{ color: "var(--brand)" }} />
        <div className="data-state-title">Loading deals…</div>
      </div>
    );
  }

  const openValue = deals.reduce((s, d) => s + d.amount, 0);
  const atRisk = deals.filter((d) => d.riskBand === "high");
  const atRiskValue = atRisk.reduce((s, d) => s + d.amount, 0);

  return (
    <section>
      <div className="section-head" style={{ marginBottom: 14 }}>
        <h2>Open Deals</h2>
        <span className="muted">
          {deals.length} deals · {formatCurrency(openValue)} open ·{" "}
          {atRisk.length} high-risk ({formatCurrency(atRiskValue)}) · sorted by
          risk · click a deal for the AI read
        </span>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Deal</th>
                <th>Stage</th>
                <th className="num">Amount</th>
                <th className="num">Age</th>
                <th className="num">Close</th>
                <th className="num">Risk</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((d) => (
                <tr
                  key={d.id}
                  className={`clickable${selected?.id === d.id ? " selected" : ""}`}
                  onClick={() => setSelected(d)}
                >
                  <td>
                    <div className="acct-name">{d.name}</div>
                    <div className="acct-owner">
                      {d.owner} ·{" "}
                      {d.account ? "Expansion" : "New business"}
                    </div>
                  </td>
                  <td style={{ color: "var(--text-dim)" }}>{d.stage}</td>
                  <td className="num">{formatCurrency(d.amount)}</td>
                  <td className="num">{d.ageDays}d</td>
                  <td className="num">
                    <CloseCell days={d.daysToClose} />
                  </td>
                  <td className="num">
                    <span className="deal-risk">
                      <span className="bar" title={`${d.riskScore}/100`}>
                        <span
                          style={{
                            width: `${d.riskScore}%`,
                            background: bandColor(d.riskBand),
                          }}
                        />
                      </span>
                      <span
                        className="deal-risk-score"
                        style={{ color: bandColor(d.riskBand) }}
                      >
                        {d.riskScore} {BAND_LABEL[d.riskBand]}
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <DealDrawer deal={selected} onClose={() => setSelected(null)} />
      )}
    </section>
  );
}
