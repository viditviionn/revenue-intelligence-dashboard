import { useEffect, useMemo, useState } from "react";
import {
  Loader2,
  AlertCircle,
  TrendingDown,
  TrendingUp,
  UserMinus,
  Swords,
  Clock,
  LifeBuoy,
  ArrowUpRight,
  CalendarClock,
  ThumbsUp,
  ThumbsDown,
  Receipt,
  Activity,
} from "lucide-react";
import type { Signal } from "../types";
import { fetchSignals, streamSignalsBrief } from "../lib/api";
import { formatCurrency } from "../lib/format";
import StreamingBrief from "./StreamingBrief";

const TYPE_META: Record<string, { icon: typeof Activity; cat: string }> = {
  usage_drop: { icon: TrendingDown, cat: "Usage" },
  usage_surge: { icon: TrendingUp, cat: "Usage" },
  sponsor_change: { icon: UserMinus, cat: "Relationship" },
  competitor_mention: { icon: Swords, cat: "Competitive" },
  login_gap: { icon: Clock, cat: "Adoption" },
  support_escalation: { icon: LifeBuoy, cat: "Support" },
  expansion_intent: { icon: ArrowUpRight, cat: "Expansion" },
  renewal_approaching: { icon: CalendarClock, cat: "Renewal" },
  nps_promoter: { icon: ThumbsUp, cat: "NPS" },
  nps_detractor: { icon: ThumbsDown, cat: "NPS" },
  invoice_paid: { icon: Receipt, cat: "Billing" },
};

type Filter = "all" | "positive" | "risk";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "risk", label: "Risk" },
  { key: "positive", label: "Positive" },
];

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export default function SignalsView() {
  const [signals, setSignals] = useState<Signal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    const ctrl = new AbortController();
    fetchSignals(ctrl.signal)
      .then((r) => setSignals(r.signals))
      .catch((e) => {
        if (!ctrl.signal.aborted)
          setError(e instanceof Error ? e.message : "Failed to load signals.");
      });
    return () => ctrl.abort();
  }, []);

  const rows = useMemo(() => {
    if (!signals) return [];
    if (filter === "positive") return signals.filter((s) => s.polarity === "positive");
    if (filter === "risk") return signals.filter((s) => s.polarity === "negative");
    return signals;
  }, [signals, filter]);

  if (error) {
    return (
      <div className="data-state">
        <AlertCircle size={22} style={{ color: "var(--bad)" }} />
        <div className="data-state-title">Couldn’t load signals</div>
        <div className="data-state-sub">{error}</div>
      </div>
    );
  }
  if (!signals) {
    return (
      <div className="data-state">
        <Loader2 size={22} className="spin" style={{ color: "var(--brand)" }} />
        <div className="data-state-title">Aggregating signals…</div>
      </div>
    );
  }

  const positives = signals.filter((s) => s.polarity === "positive").length;
  const risks = signals.filter((s) => s.polarity === "negative").length;

  return (
    <section>
      <div className="section-head" style={{ marginBottom: 14 }}>
        <h2>Signal Feed</h2>
        <span className="muted">
          {signals.length} signals across the book · {positives} positive ·{" "}
          {risks} risk · newest first
        </span>
      </div>

      <div style={{ marginBottom: 18 }}>
        <StreamingBrief label="What's notable right now" run={streamSignalsBrief} />
      </div>

      <div className="card">
        <div className="table-toolbar">
          <div className="seg">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                className={filter === f.key ? "active" : ""}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="row-count">
            {rows.length} of {signals.length}
          </div>
        </div>

        <div className="signal-feed">
          {rows.map((s) => {
            const meta = TYPE_META[s.type] ?? { icon: Activity, cat: "Signal" };
            const Icon = meta.icon;
            return (
              <div key={s.id} className={`signal-row ${s.polarity}`}>
                <div className={`signal-icon ${s.polarity}`}>
                  <Icon size={15} />
                </div>
                <div className="signal-main">
                  <div className="signal-top">
                    <span className="signal-account">{s.account}</span>
                    <span className="signal-cat">{meta.cat}</span>
                    {s.severity === "high" && (
                      <span className="signal-sev">High</span>
                    )}
                  </div>
                  <div className="signal-text">{s.text}</div>
                  <div className="signal-meta">
                    {s.owner} · {formatCurrency(s.arr)} ARR
                  </div>
                </div>
                <div className="signal-date">{shortDate(s.date)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
