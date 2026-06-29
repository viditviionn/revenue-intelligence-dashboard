import { useState } from "react";
import {
  X,
  Bot,
  CalendarDays,
  Mail,
  LifeBuoy,
  Activity as ActivityIcon,
  Receipt,
  Users,
  MessagesSquare,
  Loader2,
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import type { Account, ActivityItem, CallInsights } from "../types";
import { accountActivity, healthDrivers } from "../lib/derive";
import { useDashboard } from "../lib/dashboard";
import { analyzeCallNotes } from "../lib/api";
import {
  formatCurrency,
  formatPercent,
  formatDate,
  daysUntil,
} from "../lib/format";

const HEALTH_LABEL = {
  healthy: "Healthy",
  watch: "Watch",
  at_risk: "At risk",
} as const;

const ACT_ICON = {
  meeting: CalendarDays,
  email: Mail,
  support: LifeBuoy,
  usage: ActivityIcon,
  agent: Bot,
  billing: Receipt,
} as const;

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="drawer-stat">
      <div className="ds-label">{label}</div>
      <div className="ds-value" style={tone ? { color: tone } : undefined}>
        {value}
      </div>
    </div>
  );
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const Icon = ACT_ICON[item.kind];
  return (
    <div className="act-row">
      <div className="act-icon">
        <Icon size={13} />
      </div>
      <div>
        <div className="act-text">{item.text}</div>
        <div className="act-date">{formatDate(item.date)}</div>
      </div>
    </div>
  );
}

const SENTIMENT_TONE: Record<CallInsights["sentiment"], string> = {
  positive: "var(--good)",
  neutral: "var(--text-dim)",
  mixed: "var(--warn)",
  negative: "var(--bad)",
};

function CallIntelligence({ account }: { account: Account }) {
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle",
  );
  const [insights, setInsights] = useState<CallInsights | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    if (notes.trim().length < 12 || status === "loading") return;
    setStatus("loading");
    setError(null);
    try {
      const result = await analyzeCallNotes(account.name, notes);
      if (result.error) {
        setError(
          result.error.includes("OPENAI_API_KEY")
            ? "AI isn't configured — set OPENAI_API_KEY in backend/.env and restart the API."
            : result.error,
        );
        setStatus("error");
        return;
      }
      setInsights(result);
      setStatus("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setStatus("error");
    }
  }

  const delta = insights?.suggested_health_delta ?? 0;

  return (
    <div className="drawer-section">
      <div className="drawer-section-title">
        <MessagesSquare size={13} /> Call intelligence
      </div>
      <textarea
        className="call-notes"
        placeholder="Paste call or meeting notes — Atlas extracts sentiment, risks, opportunities, and next steps…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={4}
      />
      <div className="call-actions">
        <button
          className="btn primary"
          onClick={analyze}
          disabled={status === "loading" || notes.trim().length < 12}
        >
          {status === "loading" ? (
            <Loader2 size={14} className="spin" />
          ) : (
            <MessagesSquare size={14} />
          )}
          {status === "loading" ? "Analyzing…" : "Analyze notes"}
        </button>
      </div>

      {status === "error" && (
        <div className="narrative-error" style={{ marginTop: 10 }}>
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      )}

      {status === "done" && insights && (
        <div className="call-insights">
          <div className="ci-row">
            <span
              className="ci-sentiment"
              style={{ color: SENTIMENT_TONE[insights.sentiment] }}
            >
              {insights.sentiment}
            </span>
            <span className="ci-reason">{insights.sentiment_reason}</span>
            {delta !== 0 && (
              <span
                className="ci-delta"
                style={{ color: delta > 0 ? "var(--good)" : "var(--bad)" }}
              >
                {delta > 0 ? (
                  <ArrowUpRight size={12} />
                ) : (
                  <ArrowDownRight size={12} />
                )}
                health {delta > 0 ? "+" : ""}
                {delta}
              </span>
            )}
          </div>

          {insights.summary && <p className="ci-summary">{insights.summary}</p>}

          {insights.risk_signals.length > 0 && (
            <div className="ci-block">
              <div className="ci-block-title" style={{ color: "var(--bad)" }}>
                Risk signals
              </div>
              <ul>
                {insights.risk_signals.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          {insights.opportunities.length > 0 && (
            <div className="ci-block">
              <div className="ci-block-title" style={{ color: "var(--good)" }}>
                Opportunities
              </div>
              <ul>
                {insights.opportunities.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </div>
          )}
          {insights.next_steps.length > 0 && (
            <div className="ci-block">
              <div className="ci-block-title" style={{ color: "var(--accent)" }}>
                Next steps
              </div>
              <ul>
                {insights.next_steps.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AccountDrawer({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const { today } = useDashboard();
  const drivers = healthDrivers(account, today);
  const activity = accountActivity(account);
  const renewalDays = daysUntil(account.renewalDate, today);
  const adoption = Math.round((account.seatsActive / account.seats) * 100);

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={`${account.name} detail`}>
        <div className="drawer-head">
          <div>
            <div className="drawer-eyebrow">
              {account.segment} · {account.stage}
            </div>
            <h2 className="drawer-title">{account.name}</h2>
            <div className="drawer-owner">Owned by {account.owner}</div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-badges">
          <span className={`health-badge ${account.health}`}>
            {HEALTH_LABEL[account.health]} · {account.healthScore}
          </span>
          <span
            className="tag"
            style={{
              color: renewalDays <= 30 ? "var(--bad)" : "var(--text-dim)",
            }}
          >
            Renews {formatDate(account.renewalDate)} ({Math.max(0, renewalDays)}d)
          </span>
        </div>

        <div className="drawer-stats">
          <Stat label="ARR" value={formatCurrency(account.arr)} />
          <Stat
            label="NRR"
            value={formatPercent(account.nrr, 0)}
            tone={account.nrr >= 1 ? "var(--good)" : "var(--bad)"}
          />
          <Stat
            label="Churn risk"
            value={formatPercent(account.churnRisk, 0)}
            tone={account.churnRisk >= 0.4 ? "var(--bad)" : "var(--text)"}
          />
          <Stat
            label="Expansion"
            value={
              account.expansionPotential > 0
                ? `+${formatCurrency(account.expansionPotential)}`
                : "—"
            }
            tone={account.expansionPotential > 0 ? "var(--good)" : undefined}
          />
        </div>

        <div className="drawer-section">
          <div className="drawer-section-title">
            <Users size={13} /> Seats &amp; adoption
          </div>
          <div className="adopt-row">
            <div className="bar" style={{ width: "100%", height: 8 }}>
              <span
                style={{
                  width: `${adoption}%`,
                  background:
                    adoption >= 70
                      ? "var(--good)"
                      : adoption >= 40
                        ? "var(--warn)"
                        : "var(--bad)",
                }}
              />
            </div>
            <div className="adopt-label">
              {account.seatsActive} / {account.seats} active ({adoption}%)
            </div>
          </div>
        </div>

        <div className="drawer-section">
          <div className="drawer-section-title">Health drivers</div>
          {drivers.map((d) => (
            <div className="driver-row" key={d.label}>
              <div className="driver-main">
                <div className="driver-label">{d.label}</div>
                <div className="driver-detail">{d.detail}</div>
              </div>
              <div
                className="driver-weight"
                style={{ color: d.weight >= 0 ? "var(--good)" : "var(--bad)" }}
              >
                {d.weight >= 0 ? "+" : ""}
                {d.weight}
              </div>
            </div>
          ))}
        </div>

        <div className="drawer-section">
          <div className="drawer-section-title">Recent activity</div>
          <div className="act-list">
            {activity.map((item, i) => (
              <ActivityRow item={item} key={i} />
            ))}
          </div>
        </div>

        <CallIntelligence account={account} />

        <div className="drawer-foot">
          <button className="btn primary" style={{ flex: 1 }}>
            <Bot size={14} /> Run agent play
          </button>
          <button className="btn ghost">Open in CRM</button>
        </div>
      </aside>
    </>
  );
}
