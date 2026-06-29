import { useEffect, useRef, useState } from "react";
import { Sparkles, X, ArrowUp, AlertCircle } from "lucide-react";
import { streamAsk, type AskTurn } from "../lib/api";

const SUGGESTIONS = [
  "Which accounts are most at risk of churning?",
  "What's our biggest expansion opportunity?",
  "Summarize the renewals due in the next 30 days.",
  "What does NRR mean and how are we doing?",
];

interface Message extends AskTurn {
  streaming?: boolean;
  error?: boolean;
}

export default function AskAtlas({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  useEffect(() => {
    if (!open) abortRef.current?.abort();
  }, [open]);

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");

    // History sent to the model = the confirmed turns so far (exclude errors).
    const history: AskTurn[] = messages
      .filter((m) => !m.error)
      .map(({ role, content }) => ({ role, content }));

    setMessages((m) => [
      ...m,
      { role: "user", content: q },
      { role: "assistant", content: "", streaming: true },
    ]);
    setBusy(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const appendToLast = (fn: (prev: Message) => Message) =>
      setMessages((m) => {
        const next = [...m];
        next[next.length - 1] = fn(next[next.length - 1]);
        return next;
      });

    try {
      await streamAsk(
        q,
        history,
        (chunk) =>
          appendToLast((prev) => ({ ...prev, content: prev.content + chunk })),
        ctrl.signal,
      );
      appendToLast((prev) => ({ ...prev, streaming: false }));
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      appendToLast(() => ({
        role: "assistant",
        content: msg.includes("OPENAI_API_KEY")
          ? "The AI assistant isn't configured yet — set OPENAI_API_KEY in backend/.env and restart the API."
          : `Couldn't reach the assistant (${msg}).`,
        error: true,
      }));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="drawer assistant" role="dialog" aria-label="Ask Atlas">
        <div className="drawer-head">
          <div>
            <div className="drawer-eyebrow">AI Assistant</div>
            <h2 className="drawer-title" style={{ fontSize: 18 }}>
              <Sparkles
                size={17}
                style={{ verticalAlign: -2, marginRight: 7, color: "var(--brand)" }}
              />
              Ask Atlas
            </h2>
            <div className="drawer-owner">Answers grounded in your live dashboard</div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="chat-scroll" ref={scrollRef}>
          {messages.length === 0 && (
            <div className="chat-empty">
              <p style={{ color: "var(--text-dim)", fontSize: 13 }}>
                Ask about accounts, churn risk, renewals, pipeline, or the
                forecast. Try:
              </p>
              <div className="suggestions">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="suggestion" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`bubble ${m.role}${m.error ? " err" : ""}`}>
              {m.error && (
                <AlertCircle
                  size={13}
                  style={{ verticalAlign: -2, marginRight: 6 }}
                />
              )}
              {m.content}
              {m.streaming && !m.content && <span className="caret" />}
              {m.streaming && m.content && <span className="caret" />}
            </div>
          ))}
        </div>

        <form
          className="chat-input"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your revenue…"
            disabled={busy}
            autoFocus
          />
          <button
            type="submit"
            className="send-btn"
            disabled={busy || !input.trim()}
            aria-label="Send"
          >
            <ArrowUp size={16} />
          </button>
        </form>
      </aside>
    </>
  );
}
