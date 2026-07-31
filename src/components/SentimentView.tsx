import { useEffect, useRef, useState } from "react";
import {
  Loader2,
  AlertCircle,
  Sparkles,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Mail,
  Phone,
  LifeBuoy,
  MessagesSquare,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from "lucide-react";
import type { Comm, SentimentSignal } from "../types";
import { fetchSentiment, streamSentimentBrief } from "../lib/api";
import { formatCurrency } from "../lib/format";

const CHANNEL_ICON = {
  email: Mail,
  call: Phone,
  ticket: LifeBuoy,
  chat: MessagesSquare,
} as const;

function TrendBadge({ trend }: { trend: SentimentSignal["trend"] }) {
  if (trend === "declining")
    return (
      <span className="trend-badge declining">
        <ArrowDownRight size={13} /> Declining
      </span>
    );
  if (trend === "improving")
    return (
      <span className="trend-badge improving">
        <ArrowUpRight size={13} /> Improving
      </span>
    );
  return (
    <span className="trend-badge stable">
      <Minus size={13} /> Stable
    </span>
  );
}

function toneColor(tone: number): string {
  return tone <= -1 ? "var(--bad)" : tone >= 1 ? "var(--good)" : "var(--text-faint)";
}

function CommRow({ c }: { c: Comm }) {
  const Icon = CHANNEL_ICON[c.channel];
  return (
    <div className="act-row">
      <div className="act-icon" style={{ color: toneColor(c.tone) }}>
        <Icon size={13} />
      </div>
      <div>
        <div className="act-text">{c.snippet}</div>
        <div className="act-date">
          {new Date(c.date).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}{" "}
          · {c.channel}
        </div>
      </div>
    </div>
  );
}

function SentimentBrief() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"streaming" | "done" | "error">(
    "streaming",
  );
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    streamSentimentBrief((c) => setText((t) => t + c), ctrl.signal)
      .then(() => setStatus("done"))
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Something went wrong.");
        setStatus("error");
      });
    return () => ctrl.abort();
  }, []);

  return (
    <div className="card card-pad narrative">
      <div className="reco-head" style={{ marginBottom: 8 }}>
        <Sparkles size={13} style={{ color: "var(--brand)" }} /> AI early-warning brief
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
        <p className="narrative-body" style={{ marginTop: 0 }}>
          {text}
          {status === "streaming" && <span className="caret" />}
        </p>
      )}
    </div>
  );
}

export default function SentimentView() {
  const [data, setData] = useState<{
    declining: number;
    early_warning: number;
    accounts: SentimentSignal[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchSentiment(ctrl.signal)
      .then((r) => setData(r))
      .catch((e) => {
        if (!ctrl.signal.aborted)
          setError(e instanceof Error ? e.message : "Failed to load sentiment.");
      });
    return () => ctrl.abort();
  }, []);

  if (error) {
    return (
      <div className="data-state">
        <AlertCircle size={22} style={{ color: "var(--bad)" }} />
        <div className="data-state-title">Couldn’t load sentiment</div>
        <div className="data-state-sub">{error}</div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="data-state">
        <Loader2 size={22} className="spin" style={{ color: "var(--brand)" }} />
        <div className="data-state-title">Scanning communications…</div>
      </div>
    );
  }

  const leading = data.accounts.filter((s) => s.earlyWarning);

  return (
    <section>
      <div className="section-head" style={{ marginBottom: 14 }}>
        <h2>Sentiment Early-Warning</h2>
        <span className="muted">
          {data.declining} accounts trending down · {data.early_warning} leading
          indicators (sentiment sliding while usage still healthy) · click a row
          for the comms
        </span>
      </div>

      <div style={{ marginBottom: 18 }}>
        <SentimentBrief />
      </div>

      {leading.length > 0 && (
        <div className="card card-pad ew-callout" style={{ marginBottom: 18 }}>
          <div className="chart-head">
            <div>
              <h3 style={{ fontSize: 14 }}>
                <AlertTriangle
                  size={15}
                  style={{ verticalAlign: -2, marginRight: 7, color: "var(--warn)" }}
                />
                Leading indicators
                <span className="ew-count">{leading.length}</span>
              </h3>
              <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
                Sentiment sliding while product usage is still healthy — act before it
                shows up in the metrics
              </div>
            </div>
          </div>
          <div className="ew-grid">
            {leading.map((s) => (
              <button
                key={s.account}
                className="ew-card"
                onClick={() => setOpen(s.account)}
                title="Show recent communications"
              >
                <div className="ew-card-top">
                  <span className="ew-card-name">{s.account}</span>
                  <span className="ew-card-score">{s.score}</span>
                </div>
                <div className="ew-card-sub">
                  {s.segment} · usage {s.usage}/100 · {formatCurrency(s.arr)} ARR
                </div>
                <div className="ew-card-latest">“{s.latest}”</div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="sentiment-list">
          {data.accounts.map((s) => {
            const isOpen = open === s.account;
            return (
              <div key={s.account} className="sentiment-item">
                <button
                  className="sentiment-row"
                  onClick={() => setOpen(isOpen ? null : s.account)}
                >
                  <TrendBadge trend={s.trend} />
                  <div className="sentiment-main">
                    <div className="sentiment-name">
                      {s.account}
                      {s.earlyWarning && (
                        <span className="ew-tag">Leading indicator</span>
                      )}
                    </div>
                    <div className="sentiment-sub">
                      {s.segment} · {s.owner} · usage {s.usage}/100 ·{" "}
                      {formatCurrency(s.arr)} ARR
                    </div>
                    <div className="sentiment-latest">“{s.latest}”</div>
                  </div>
                  <div className="sentiment-score-wrap">
                    <div
                      className="sentiment-score"
                      style={{
                        color:
                          s.score <= -30
                            ? "var(--bad)"
                            : s.score >= 30
                              ? "var(--good)"
                              : "var(--text-dim)",
                      }}
                    >
                      {s.score > 0 ? "+" : ""}
                      {s.score}
                    </div>
                    {isOpen ? (
                      <ChevronUp size={15} style={{ color: "var(--text-faint)" }} />
                    ) : (
                      <ChevronDown
                        size={15}
                        style={{ color: "var(--text-faint)" }}
                      />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="sentiment-comms">
                    <div className="drawer-section-title">
                      Recent communications
                    </div>
                    {s.comms
                      .slice()
                      .reverse()
                      .map((c, i) => (
                        <CommRow c={c} key={i} />
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
