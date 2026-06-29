import { useEffect, useState } from "react";
import { Sparkles, AlertCircle } from "lucide-react";

/** A card that streams an AI brief from `run` and renders it with a typing caret. */
export default function StreamingBrief({
  label,
  run,
}: {
  label: string;
  run: (onText: (t: string) => void, signal: AbortSignal) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"streaming" | "done" | "error">(
    "streaming",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    run((c) => setText((t) => t + c), ctrl.signal)
      .then(() => setStatus("done"))
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Something went wrong.");
        setStatus("error");
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="card card-pad narrative">
      <div className="reco-head" style={{ marginBottom: 8 }}>
        <Sparkles size={13} style={{ color: "var(--brand)" }} /> {label}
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
