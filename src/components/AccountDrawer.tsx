import {
  X,
  Bot,
  CalendarDays,
  Mail,
  LifeBuoy,
  Activity as ActivityIcon,
  Receipt,
  Users,
} from "lucide-react";
import type { Account, ActivityItem } from "../types";
import {
  accountActivity,
  healthDrivers,
  TODAY,
} from "../data/mockData";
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

export default function AccountDrawer({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const drivers = healthDrivers(account);
  const activity = accountActivity(account);
  const renewalDays = daysUntil(account.renewalDate, TODAY);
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
