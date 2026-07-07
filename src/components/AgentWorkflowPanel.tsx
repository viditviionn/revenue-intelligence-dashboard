import { useState } from "react";
import {
  Bot,
  Check,
  Loader2,
  ShieldAlert,
  TrendingUp,
  Sparkles,
  CalendarClock,
  X,
} from "lucide-react";
import type { AgentWorkflow, WorkflowKind, WorkflowStatus } from "../types";
import { useDashboard } from "../lib/dashboard";
import { formatCurrency, formatPercent } from "../lib/format";

const KIND_META: Record<
  WorkflowKind,
  { label: string; icon: typeof Bot }
> = {
  churn_save: { label: "Churn save", icon: ShieldAlert },
  expansion: { label: "Expansion", icon: TrendingUp },
  renewal_prep: { label: "Renewal prep", icon: CalendarClock },
  onboarding_nudge: { label: "Onboarding", icon: Sparkles },
};

const STATUS_LABEL: Record<WorkflowStatus, string> = {
  queued: "Queued",
  running: "Running",
  awaiting_review: "Awaiting review",
  approved: "Approved",
  dismissed: "Dismissed",
};

function StepRail({ wf }: { wf: AgentWorkflow }) {
  // The first not-yet-done step on an in-flight workflow is the "active" one.
  const activeIdx =
    wf.status === "running" || wf.status === "awaiting_review"
      ? wf.steps.findIndex((s) => !s.done)
      : -1;

  return (
    <div className="steps">
      <div className="steps-title">Agent trace</div>
      {wf.steps.map((s, i) => (
        <div
          key={s.label}
          className={`step${s.done ? " done" : ""}${
            i === activeIdx ? " active" : ""
          }`}
        >
          <div className="step-rail">
            <div className="step-node" />
            <div className="step-line" />
          </div>
          <div>
            <div className="step-label">{s.label}</div>
            <div className="step-detail">{s.detail}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

interface CardProps {
  wf: AgentWorkflow;
  onApprove: (id: string) => void;
  onDismiss: (id: string) => void;
}

function WorkflowCard({ wf, onApprove, onDismiss }: CardProps) {
  const meta = KIND_META[wf.kind];
  const Icon = meta.icon;
  const decided = wf.status === "approved" || wf.status === "dismissed";
  const impactPositive = wf.impact >= 0;

  return (
    <div className="wf">
      <div>
        <div className="wf-head">
          <span className={`wf-kind ${wf.kind}`}>
            <Icon size={13} />
            {meta.label}
          </span>
          <span className="wf-title">{wf.title}</span>
          <span className={`wf-status ${wf.status}`}>
            {wf.status === "running" && (
              <Loader2
                size={11}
                style={{ marginRight: 5, verticalAlign: -1 }}
                className="spin"
              />
            )}
            {STATUS_LABEL[wf.status]}
          </span>
        </div>

        <p className="wf-summary">{wf.summary}</p>

        <div className="wf-action">
          <b>Recommended action · </b>
          {wf.recommendedAction}
        </div>

        <div className="wf-metrics">
          <div className="wf-metric">
            <div className="m-label">
              {impactPositive ? "Expansion upside" : "Revenue at risk"}
            </div>
            <div className={`m-val ${impactPositive ? "pos" : "neg"}`}>
              {impactPositive ? "+" : ""}
              {formatCurrency(wf.impact)}
            </div>
          </div>
          <div className="wf-metric" style={{ minWidth: 130 }}>
            <div className="m-label">Agent confidence</div>
            <div className="m-val">{formatPercent(wf.confidence, 0)}</div>
            <div className="conf-bar">
              <span style={{ width: `${wf.confidence * 100}%` }} />
            </div>
          </div>
          <div className="wf-metric">
            <div className="m-label">Triggered</div>
            <div className="m-val" style={{ fontSize: 14 }}>
              {wf.createdAgo}
            </div>
          </div>
        </div>

        <div className="wf-actions">
          <button
            className="btn primary"
            disabled={decided || wf.status === "queued"}
            onClick={() => onApprove(wf.id)}
          >
            <Check size={14} />
            {wf.status === "approved" ? "Approved" : "Approve & run"}
          </button>
          <button
            className="btn ghost"
            disabled={decided}
            onClick={() => onDismiss(wf.id)}
          >
            <X size={14} />
            Dismiss
          </button>
          <button className="btn ghost" disabled={decided}>
            Edit play
          </button>
        </div>
      </div>

      <StepRail wf={wf} />
    </div>
  );
}

export default function AgentWorkflowPanel() {
  const { workflows } = useDashboard();
  const [items, setItems] = useState<AgentWorkflow[]>(workflows);
  const [toast, setToast] = useState<string | null>(null);

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }

  function approve(id: string) {
    setItems((prev) =>
      prev.map((w) =>
        w.id === id
          ? {
              ...w,
              status: "approved",
              steps: w.steps.map((s) => ({ ...s, done: true })),
            }
          : w
      )
    );
    const wf = items.find((w) => w.id === id);
    flash(`Approved — Atlas is executing the ${wf ? wf.accountName : ""} play.`);
  }

  function dismiss(id: string) {
    setItems((prev) =>
      prev.map((w) => (w.id === id ? { ...w, status: "dismissed" } : w))
    );
    flash("Workflow dismissed and logged for model feedback.");
  }

  const pending = items.filter(
    (w) => w.status === "awaiting_review" || w.status === "running"
  ).length;

  return (
    <section>
      <div className="section-head" style={{ marginBottom: 14 }}>
        <h2>
          <Bot
            size={16}
            style={{ verticalAlign: -3, marginRight: 8, color: "var(--brand)" }}
          />
          Agent Workflows
        </h2>
        <span className="muted">
          {pending} awaiting operator review · human-in-the-loop
        </span>
      </div>

      <div className="agent-list">
        {items.map((wf) => (
          <WorkflowCard
            key={wf.id}
            wf={wf}
            onApprove={approve}
            onDismiss={dismiss}
          />
        ))}
      </div>

      {toast && (
        <div className="toast">
          <Check size={15} style={{ color: "var(--good)" }} />
          {toast}
        </div>
      )}
    </section>
  );
}
