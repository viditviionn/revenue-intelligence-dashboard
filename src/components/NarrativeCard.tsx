import { useEffect, useRef, useState } from "react";
import { Sparkles, RefreshCw, AlertCircle } from "lucide-react";
import { streamNarrative } from "../lib/api";

/** Auto-generates a streamed, AI-written executive briefing of the current state. */
export default function NarrativeCard() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "streaming" | "done" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function generate() {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setText("");
    setError(null);
    setStatus("streaming");
    try {
      await streamNarrative((chunk) => setText((t) => t + chunk), ctrl.signal);
      setStatus("done");
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setStatus("error");
    }
  }

  useEffect(() => {
    generate();
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="card card-pad narrative">
      <div className="chart-head">
        <div>
          <h3 style={{ fontSize: 14 }}>
            <Sparkles
              size={15}
              style={{ verticalAlign: -2, marginRight: 7, color: "var(--brand)" }}
            />
            Atlas Briefing
          </h3>
          <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
            AI-written summary of the numbers on this page
          </div>
        </div>
        <button
          className="btn ghost"
          onClick={generate}
          disabled={status === "streaming"}
          style={{ padding: "6px 10px" }}
        >
          <RefreshCw
            size={13}
            className={status === "streaming" ? "spin" : undefined}
          />
          Regenerate
        </button>
      </div>

      {status === "error" ? (
        <div className="narrative-error">
          <AlertCircle size={15} />
          <span>
            {error}
            {error?.includes("OPENAI_API_KEY")
              ? " — set a key in backend/.env and restart the API."
              : ""}
          </span>
        </div>
      ) : (
        <p className="narrative-body">
          {text}
          {status === "streaming" && <span className="caret" />}
        </p>
      )}
    </div>
  );
}
