import { useEffect, useState } from "react";
import { Loader2, Table2 } from "lucide-react";
import { useDashboard } from "../lib/dashboard";
import { fetchDeals } from "../lib/api";
import type { Deal } from "../types";

/**
 * Raw Data screen — the tables behind the dashboard, plus a data dictionary that
 * explains every column and names the source subsystem it comes from (CRM,
 * Billing, Product analytics, Support, or a derived value).
 */

type Source = "CRM" | "Billing" | "Product" | "Support" | "Derived";

interface Col {
  key: string;
  type: string;
  source: Source;
  meaning: string;
}

const SOURCE_COLOR: Record<Source, string> = {
  CRM: "var(--brand)",
  Billing: "var(--good)",
  Product: "var(--accent)",
  Support: "var(--warn)",
  Derived: "#a78bfa",
};

const ACCOUNT_COLS: Col[] = [
  { key: "id", type: "string", source: "CRM", meaning: "Stable account identifier (acct_001…)." },
  { key: "name", type: "string", source: "CRM", meaning: "Customer / account name." },
  { key: "segment", type: "string", source: "CRM", meaning: "Size band bucketed from employee count: SMB (<500), Mid-Market (500–5k), Enterprise (>5k)." },
  { key: "stage", type: "string", source: "Derived", meaning: "Lifecycle stage inferred from contract tenure, product adoption, and renewal proximity." },
  { key: "owner", type: "string", source: "CRM", meaning: "Account owner — the rep with the most deals on the account." },
  { key: "arr", type: "number ($)", source: "CRM", meaning: "Annual recurring revenue = Σ of the account's won-deal value." },
  { key: "nrr", type: "number (ratio)", source: "Billing", meaning: "Net revenue retention = current MRR ÷ MRR twelve months ago." },
  { key: "healthScore", type: "number (0–100)", source: "Derived", meaning: "Composite of usage (product), NPS/tickets (support), NRR and churn." },
  { key: "health", type: "string", source: "Derived", meaning: "Health band from healthScore: ≥75 healthy, 55–74 watch, <55 at risk." },
  { key: "churnRisk", type: "number (0–1)", source: "CRM", meaning: "The account's own lost-deal ratio: lost ÷ (won + lost) deals." },
  { key: "expansionPotential", type: "number ($)", source: "CRM", meaning: "Σ value of the account's open opportunities." },
  { key: "usage", type: "number (0–100)", source: "Product", meaning: "Engagement index: 50% active-users ÷ seats, 30% feature breadth, 20% login frequency." },
  { key: "seats", type: "number", source: "Billing", meaning: "Licensed seats on the contract." },
  { key: "seatsActive", type: "number", source: "Product", meaning: "Seats active in the last 30 days." },
  { key: "renewalDate", type: "date", source: "Billing", meaning: "Contract renewal date = contract start + term." },
  { key: "lastTouch", type: "date", source: "Support", meaning: "Date of the most recent customer interaction." },
];

const DEAL_COLS: Col[] = [
  { key: "id", type: "string", source: "CRM", meaning: "Deal identifier (deal_001…)." },
  { key: "name", type: "string", source: "CRM", meaning: "Opportunity name." },
  { key: "account", type: "string | null", source: "CRM", meaning: "Linked account; null means a new-business logo." },
  { key: "type", type: "string", source: "CRM", meaning: "expansion (existing account) or new_business." },
  { key: "segment", type: "string", source: "CRM", meaning: "Size band of the associated account." },
  { key: "owner", type: "string", source: "CRM", meaning: "Sales rep who owns the deal." },
  { key: "amount", type: "number ($)", source: "CRM", meaning: "Deal value — won value, else the product list price." },
  { key: "stage", type: "string", source: "CRM", meaning: "Pipeline stage (Qualified … Negotiation)." },
  { key: "ageDays", type: "number", source: "Derived", meaning: "Days since the opportunity was created (rebased into a recent window)." },
  { key: "daysToClose", type: "number", source: "CRM", meaning: "Days until expected close (from deal-hygiene signals)." },
  { key: "lastActivityDays", type: "number", source: "CRM", meaning: "Days since the last recorded activity." },
  { key: "hasNextStep", type: "boolean", source: "CRM", meaning: "Whether a next step is scheduled." },
  { key: "multithreaded", type: "boolean", source: "CRM", meaning: "More than one contact engaged in the deal." },
  { key: "competitor", type: "boolean", source: "CRM", meaning: "A competitor is active in the deal." },
  { key: "pushedCount", type: "number", source: "CRM", meaning: "How many times the close date has slipped." },
  { key: "riskScore", type: "number (0–100)", source: "Derived", meaning: "Deterministic deal-risk score (higher = riskier)." },
  { key: "riskBand", type: "string", source: "Derived", meaning: "high / medium / low, from riskScore." },
  { key: "riskFactors", type: "string[]", source: "Derived", meaning: "The specific factors driving the risk score." },
];

function fmt(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (Array.isArray(v)) return v.length ? v.join("; ") : "—";
  return String(v);
}

function SourceBadge({ source }: { source: Source }) {
  return (
    <span className="src-badge" style={{ color: SOURCE_COLOR[source], borderColor: SOURCE_COLOR[source] }}>
      {source}
    </span>
  );
}

function Legend() {
  return (
    <div className="src-legend">
      {(Object.keys(SOURCE_COLOR) as Source[]).map((s) => (
        <SourceBadge key={s} source={s} />
      ))}
      <span className="muted">source subsystem each column comes from</span>
    </div>
  );
}

function DataDictionary({ cols }: { cols: Col[] }) {
  return (
    <div className="card card-pad">
      <div className="section-head">
        <h2>Data dictionary</h2>
        <span className="muted">what every column means</span>
      </div>
      <div className="table-scroll">
        <table className="dict-table">
          <thead>
            <tr><th>Column</th><th>Type</th><th>Source</th><th>Meaning</th></tr>
          </thead>
          <tbody>
            {cols.map((c) => (
              <tr key={c.key}>
                <td><code>{c.key}</code></td>
                <td className="dim">{c.type}</td>
                <td><SourceBadge source={c.source} /></td>
                <td>{c.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RawTable({ cols, rows }: { cols: Col[]; rows: Record<string, unknown>[] }) {
  return (
    <div className="card card-pad">
      <div className="section-head">
        <h2>Raw rows</h2>
        <span className="muted">{rows.length} records · scroll horizontally for all columns</span>
      </div>
      <div className="table-scroll">
        <table className="raw-table">
          <thead>
            <tr>{cols.map((c) => <th key={c.key}>{c.key}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map((c) => <td key={c.key} className="mono">{fmt(r[c.key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function RawDataView() {
  const { accounts } = useDashboard();
  const [dataset, setDataset] = useState<"accounts" | "deals">("accounts");
  const [deals, setDeals] = useState<Deal[] | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchDeals(ctrl.signal)
      .then((d) => setDeals(d.deals))
      .catch(() => setDeals([]));
    return () => ctrl.abort();
  }, []);

  const cols = dataset === "accounts" ? ACCOUNT_COLS : DEAL_COLS;
  const rows = dataset === "accounts"
    ? (accounts as unknown as Record<string, unknown>[])
    : (deals as unknown as Record<string, unknown>[] | null);

  return (
    <div className="raw-view">
      <div className="raw-head">
        <div className="seg">
          <button className={dataset === "accounts" ? "active" : ""} onClick={() => setDataset("accounts")}>
            <Table2 size={14} /> Accounts ({accounts.length})
          </button>
          <button className={dataset === "deals" ? "active" : ""} onClick={() => setDataset("deals")}>
            <Table2 size={14} /> Deals{deals ? ` (${deals.length})` : ""}
          </button>
        </div>
        <Legend />
      </div>

      <DataDictionary cols={cols} />

      {rows ? (
        <RawTable cols={cols} rows={rows} />
      ) : (
        <div className="data-state">
          <Loader2 size={20} className="spin" style={{ color: "var(--brand)" }} />
          <div className="data-state-title">Loading deals…</div>
        </div>
      )}
    </div>
  );
}
