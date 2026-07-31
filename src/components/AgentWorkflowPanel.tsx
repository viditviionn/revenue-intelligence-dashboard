import { useRef, useState } from "react";
import {
  Bot,
  Check,
  Loader2,
  ShieldAlert,
  TrendingUp,
  Sparkles,
  CalendarClock,
  AlertCircle,
  FileText,
  X,
} from "lucide-react";
import type {
  AgentWorkflow,
  WorkflowArtifact,
  WorkflowKind,
  WorkflowStatus,
} from "../types";
import { useDashboard, useDashboardRefresh } from "../lib/dashboard";
import {
  approveWorkflow,
  dismissWorkflow,
  prepareWorkflow,
  streamWorkflowDraft,
} from "../lib/api";
import { formatCurrency, formatPercent } from "../lib/format";
import WorkflowArtifactDrawer from "./WorkflowArtifactDrawer";

const KIND_META: Record<WorkflowKind, { label: string; icon: typeof Bot }> = {
  churn_save: { label: "Churn save", icon: ShieldAlert },
  expansion: { label: "Expansion", icon: TrendingUp },
  renewal_prep: { label: "Renewal prep", icon: CalendarClock },
  onboarding_nudge: { label: "Onboarding", icon: Sparkles },
};

const DELIVERABLE_NOUN: Record<WorkflowKind, string> = {
  churn_save: "brief",
  expansion: "quote",
  renewal_prep: "brief",
  onboarding_nudge: "plan",
};

const STATUS_LABEL: Record<WorkflowStatus, string> = {
  queued: "Queued",
  running: "Running",
  awaiting_review: "Awaiting review",
  approved: "Approved",
  dismissed: "Dismissed",
};

function StepRail({ wf }: { wf: AgentWorkflow }) {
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
  busy: boolean;
  preparing: boolean;
  onApprove: (id: string) => void;
  onDismiss: (id: string) => void;
  onDeliverable: (wf: AgentWorkflow) => void;
}

function WorkflowCard({
  wf,
  busy,
  preparing,
  onApprove,
  onDismiss,
  onDeliverable,
}: CardProps) {
  const meta = KIND_META[wf.kind];
  const Icon = meta.icon;
  const decided = wf.status === "approved" || wf.status === "dismissed";
  const impactPositive = wf.impact >= 0;
  const noun = DELIVERABLE_NOUN[wf.kind];

  const [draft, setDraft] = useState("");
  const [instruction, setInstruction] = useState("");
  const [drafting, setDrafting] = useState<
    "idle" | "streaming" | "done" | "error"
  >("idle");
  const abortRef = useRef<AbortController | null>(null);

  async function draftPlay() {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setDraft("");
    setDrafting("streaming");
    try {
      await streamWorkflowDraft(
        wf.id,
        instruction,
        (chunk) => setDraft((t) => t + chunk),
        ctrl.signal,
      );
      setDrafting("done");
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setDraft(
        e instanceof Error && e.message.includes("OPENAI_API_KEY")
          ? "AI isn't configured — set a key in backend/.env."
          : "Couldn't draft the play (is the AI reachable?).",
      );
      setDrafting("error");
    }
  }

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

        {wf.runLog && (
          <div className="wf-runlog">
            <Check size={13} /> {wf.runLog}
          </div>
        )}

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
            disabled={decided || busy}
            onClick={() => onApprove(wf.id)}
          >
            {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
            {wf.status === "approved" ? "Approved" : "Approve & run"}
          </button>
          <button
            className="btn"
            disabled={preparing}
            onClick={() => onDeliverable(wf)}
          >
            {preparing ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <FileText size={14} />
            )}
            {wf.artifact ? `View ${noun}` : `Prepare ${noun}`}
          </button>
          <button
            className="btn ghost"
            disabled={decided || busy}
            onClick={() => onDismiss(wf.id)}
          >
            <X size={14} />
            Dismiss
          </button>
        </div>

        <div className="wf-draft-tools">
          <input
            className="wf-draft-input"
            placeholder="Instructions for the AI (optional) — e.g. write it as a Slack note to the AE"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            disabled={drafting === "streaming"}
            onKeyDown={(e) => {
              if (e.key === "Enter") draftPlay();
            }}
          />
          <button
            className="btn ghost"
            disabled={drafting === "streaming"}
            onClick={draftPlay}
          >
            <Sparkles size={14} />
            {drafting === "streaming" ? "Drafting…" : "Draft with AI"}
          </button>
        </div>

        {drafting !== "idle" && (
          <div className={`wf-draft${drafting === "error" ? " err" : ""}`}>
            <div className="wf-draft-head">
              {drafting === "error" ? (
                <AlertCircle size={12} />
              ) : (
                <Sparkles size={12} />
              )}
              AI-drafted play
              {drafting === "done" && (
                <span className="wf-draft-hint">· editable</span>
              )}
            </div>
            {drafting === "done" ? (
              <textarea
                className="wf-draft-edit"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={Math.min(14, Math.max(4, draft.split("\n").length + 1))}
              />
            ) : (
              <div className="wf-draft-body">
                {draft}
                {drafting === "streaming" && <span className="caret" />}
              </div>
            )}
          </div>
        )}
      </div>

      <StepRail wf={wf} />
    </div>
  );
}

export default function AgentWorkflowPanel() {
  const { workflows } = useDashboard();
  const refreshDashboard = useDashboardRefresh();
  const [items, setItems] = useState<AgentWorkflow[]>(workflows);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<WorkflowArtifact | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }

  const patch = (id: string, changes: Partial<AgentWorkflow>) =>
    setItems((prev) => prev.map((w) => (w.id === id ? { ...w, ...changes } : w)));

  async function approve(id: string) {
    setBusyId(id);
    try {
      const r = await approveWorkflow(id);
      patch(id, {
        status: "approved",
        runLog: r.run_log ?? null,
        artifact: r.artifact ?? null,
        steps: items
          .find((w) => w.id === id)!
          .steps.map((s) => ({ ...s, done: true })),
      });
      flash(r.run_log ?? "Approved & run.");
      refreshDashboard(); // closed loop: KPIs / accounts move
    } catch {
      flash("Couldn't run the play — is the API reachable?");
    } finally {
      setBusyId(null);
    }
  }

  async function dismiss(id: string) {
    setBusyId(id);
    try {
      await dismissWorkflow(id);
      patch(id, { status: "dismissed" });
      flash("Workflow dismissed and logged for model feedback.");
    } catch {
      flash("Couldn't dismiss — is the API reachable?");
    } finally {
      setBusyId(null);
    }
  }

  async function deliverable(wf: AgentWorkflow) {
    if (wf.artifact) {
      setViewing(wf.artifact);
      return;
    }
    setPreparingId(wf.id);
    try {
      const { artifact } = await prepareWorkflow(wf.id);
      if (artifact) {
        patch(wf.id, { artifact });
        setViewing(artifact);
      }
    } catch {
      flash("Couldn't prepare the deliverable — is the API reachable?");
    } finally {
      setPreparingId(null);
    }
  }

  const pending = items.filter(
    (w) => w.status === "awaiting_review" || w.status === "running",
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
          {items.length} generated from live signals · {pending} awaiting review
          · approving updates the account
        </span>
      </div>

      <div className="agent-list">
        {items.map((wf) => (
          <WorkflowCard
            key={wf.id}
            wf={wf}
            busy={busyId === wf.id}
            preparing={preparingId === wf.id}
            onApprove={approve}
            onDismiss={dismiss}
            onDeliverable={deliverable}
          />
        ))}
      </div>

      {viewing && (
        <WorkflowArtifactDrawer
          artifact={viewing}
          onClose={() => setViewing(null)}
        />
      )}

      {toast && (
        <div className="toast">
          <Check size={15} style={{ color: "var(--good)" }} />
          {toast}
        </div>
      )}
    </section>
  );
}
