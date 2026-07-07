import { ChevronRight, AlertTriangle } from "lucide-react";
import type { Account } from "../types";
import { useDashboard } from "../lib/dashboard";
import { formatCurrency, formatPercent, daysUntil } from "../lib/format";

interface Props {
  onOpenAccount: (a: Account) => void;
}

/** Accounts that most need a human: weight ARR at stake by churn risk and renewal proximity. */
function priorityScore(a: Account, today: Date): number {
  const days = Math.max(1, daysUntil(a.renewalDate, today));
  const renewalPressure = days <= 45 ? 1.6 : days <= 90 ? 1.2 : 1;
  return a.arr * a.churnRisk * renewalPressure;
}

export default function NeedsAttention({ onOpenAccount }: Props) {
  const { accounts, today: TODAY } = useDashboard();
  const top = [...accounts]
    .filter((a) => a.health !== "healthy")
    .sort((b, c) => priorityScore(c, TODAY) - priorityScore(b, TODAY))
    .slice(0, 5);

  const atRisk = accounts.filter((a) => a.health === "at_risk");
  const arrAtRisk = atRisk.reduce((sum, a) => sum + a.arr * a.churnRisk, 0);

  return (
    <div className="card card-pad">
      <div className="chart-head">
        <div>
          <h3 style={{ fontSize: 14 }}>
            <AlertTriangle
              size={15}
              style={{ verticalAlign: -2, marginRight: 7, color: "var(--warn)" }}
            />
            Needs Attention
          </h3>
          <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
            {formatCurrency(arrAtRisk)} weighted ARR at risk across {atRisk.length}{" "}
            accounts
          </div>
        </div>
      </div>

      <div className="attn-list">
        {top.map((a) => {
          const days = daysUntil(a.renewalDate, TODAY);
          return (
            <button
              key={a.id}
              className="attn-row"
              onClick={() => onOpenAccount(a)}
            >
              <span className={`health-dot ${a.health}`} />
              <div className="attn-main">
                <div className="attn-name">{a.name}</div>
                <div className="attn-sub">
                  {a.segment} · {a.owner} · renews in {Math.max(0, days)}d
                </div>
              </div>
              <div className="attn-metrics">
                <div className="attn-arr">{formatCurrency(a.arr)}</div>
                <div className="attn-risk">
                  {formatPercent(a.churnRisk, 0)} churn risk
                </div>
              </div>
              <ChevronRight size={16} style={{ color: "var(--text-faint)" }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
