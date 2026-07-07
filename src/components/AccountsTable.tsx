import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import type { Account, HealthBand } from "../types";
import {
  formatCurrency,
  formatPercent,
  daysUntil,
  formatDate,
} from "../lib/format";
import { useDashboard } from "../lib/dashboard";
import InfoTip from "./InfoTip";
import { COLUMN_TIP, COLUMN_CALC } from "../lib/glossary";

type SortKey =
  | "name"
  | "arr"
  | "nrr"
  | "healthScore"
  | "churnRisk"
  | "usage"
  | "renewalDate";

type HealthFilter = "all" | HealthBand;

const HEALTH_FILTERS: { key: HealthFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "at_risk", label: "At risk" },
  { key: "watch", label: "Watch" },
  { key: "healthy", label: "Healthy" },
];

const HEALTH_LABEL: Record<HealthBand, string> = {
  healthy: "Healthy",
  watch: "Watch",
  at_risk: "At risk",
};

function healthColor(band: HealthBand): string {
  return band === "healthy"
    ? "var(--good)"
    : band === "watch"
      ? "var(--warn)"
      : "var(--bad)";
}

function RenewalCell({ iso }: { iso: string }) {
  const { today } = useDashboard();
  const days = daysUntil(iso, today);
  const cls = days <= 14 ? "renewal-urgent" : days <= 45 ? "renewal-soon" : "";
  return (
    <span className={cls} title={formatDate(iso)}>
      {days <= 0 ? "Due now" : `${days}d`}
    </span>
  );
}

interface Props {
  accounts: Account[];
  selectedId?: string;
  onSelect?: (account: Account) => void;
}

export default function AccountsTable({ accounts, selectedId, onSelect }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("churnRisk");
  const [asc, setAsc] = useState(false);
  const [health, setHealth] = useState<HealthFilter>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = accounts.filter((a) => {
      if (health !== "all" && a.health !== health) return false;
      if (
        q &&
        !a.name.toLowerCase().includes(q) &&
        !a.owner.toLowerCase().includes(q) &&
        !a.segment.toLowerCase().includes(q)
      )
        return false;
      return true;
    });

    const dir = asc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" && typeof bv === "string") {
        return av.localeCompare(bv) * dir;
      }
      return ((av as number) - (bv as number)) * dir;
    });
  }, [accounts, sortKey, asc, health, query]);

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setAsc((v) => !v);
    } else {
      setSortKey(key);
      // Text sorts default to A→Z; numeric sorts default to high→low.
      setAsc(key === "name");
    }
  }

  const header = (key: SortKey, label: string, num = false) => (
    <th
      className={`sortable${num ? " num" : ""}`}
      onClick={() => toggleSort(key)}
    >
      {label}
      {COLUMN_TIP[label] && (
        <InfoTip text={COLUMN_TIP[label]} calc={COLUMN_CALC[label]} />
      )}
      {sortKey === key &&
        (asc ? (
          <ArrowUp size={12} className="arrow" />
        ) : (
          <ArrowDown size={12} className="arrow" />
        ))}
    </th>
  );

  return (
    <div className="card">
      <div className="table-toolbar">
        <div className="seg">
          {HEALTH_FILTERS.map((f) => (
            <button
              key={f.key}
              className={health === f.key ? "active" : ""}
              onClick={() => setHealth(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="table-search">
          <Search size={14} />
          <input
            placeholder="Filter by account, owner…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="row-count">
          {rows.length} of {accounts.length} accounts
        </div>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {header("name", "Account")}
              <th>
                Segment
                <InfoTip text={COLUMN_TIP.Segment} calc={COLUMN_CALC.Segment} />
              </th>
              <th>
                Stage
                <InfoTip text={COLUMN_TIP.Stage} />
              </th>
              {header("arr", "ARR", true)}
              {header("nrr", "NRR", true)}
              {header("healthScore", "Health", true)}
              {header("churnRisk", "Churn risk", true)}
              {header("usage", "Usage", true)}
              {header("renewalDate", "Renewal", true)}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr
                key={a.id}
                className={`${onSelect ? "clickable" : ""}${
                  a.id === selectedId ? " selected" : ""
                }`}
                onClick={onSelect ? () => onSelect(a) : undefined}
              >
                <td>
                  <div className="acct-name">{a.name}</div>
                  <div className="acct-owner">{a.owner}</div>
                </td>
                <td>
                  <span className="tag">{a.segment}</span>
                </td>
                <td style={{ color: "var(--text-dim)" }}>{a.stage}</td>
                <td className="num">{formatCurrency(a.arr)}</td>
                <td
                  className="num"
                  style={{ color: a.nrr >= 1 ? "var(--good)" : "var(--bad)" }}
                >
                  {formatPercent(a.nrr, 0)}
                </td>
                <td className="num">
                  <span className="health">
                    <span className={`health-dot ${a.health}`} />
                    <span className="score">{a.healthScore}</span>
                  </span>
                </td>
                <td className="num">
                  <span
                    className="bar"
                    title={formatPercent(a.churnRisk, 0)}
                    aria-label={`Churn risk ${formatPercent(a.churnRisk, 0)}`}
                  >
                    <span
                      style={{
                        width: `${a.churnRisk * 100}%`,
                        background:
                          a.churnRisk >= 0.5
                            ? "var(--bad)"
                            : a.churnRisk >= 0.3
                              ? "var(--warn)"
                              : "var(--good)",
                      }}
                    />
                  </span>
                </td>
                <td className="num">
                  <span
                    className="bar"
                    title={`${a.usage}/100`}
                    aria-label={`Usage ${a.usage} of 100`}
                  >
                    <span
                      style={{
                        width: `${a.usage}%`,
                        background: healthColor(a.health),
                      }}
                    />
                  </span>
                </td>
                <td className="num">
                  <RenewalCell iso={a.renewalDate} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  style={{
                    textAlign: "center",
                    color: "var(--text-faint)",
                    padding: 28,
                  }}
                >
                  No accounts match “{query}” in the {HEALTH_LABEL[health as HealthBand] ?? "selected"} view.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
