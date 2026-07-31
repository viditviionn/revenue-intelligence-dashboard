import { X, FileText } from "lucide-react";
import type { WorkflowArtifact } from "../types";

/** Renders any workflow artifact (quote / brief / plan) from its generic shape. */
export default function WorkflowArtifactDrawer({
  artifact,
  onClose,
}: {
  artifact: WorkflowArtifact;
  onClose: () => void;
}) {
  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={artifact.title}>
        <div className="drawer-head">
          <div>
            <div className="drawer-eyebrow">
              <FileText
                size={12}
                style={{ verticalAlign: -1, marginRight: 6 }}
              />
              {artifact.type.replace(/_/g, " ")}
            </div>
            <h2 className="drawer-title" style={{ fontSize: 19 }}>
              {artifact.title}
            </h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <p className="artifact-summary">{artifact.summary}</p>

        <div className="drawer-stats">
          {artifact.metrics.map((m) => (
            <div className="drawer-stat" key={m.label}>
              <div className="ds-label">{m.label}</div>
              <div className="ds-value" style={{ fontSize: 16 }}>
                {m.value}
              </div>
            </div>
          ))}
        </div>

        {artifact.line_items && artifact.line_items.length > 0 && (
          <div className="drawer-section">
            <div className="drawer-section-title">Line items</div>
            <table className="artifact-lines">
              <tbody>
                {artifact.line_items.map((li, i) => (
                  <tr key={i}>
                    <td>
                      <div className="li-desc">{li.desc}</div>
                      <div className="li-detail">{li.detail}</div>
                    </td>
                    <td className="li-amount">{li.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {artifact.sections.map((sec) => (
          <div className="drawer-section" key={sec.heading}>
            <div className="drawer-section-title">{sec.heading}</div>
            <ul className="artifact-list">
              {sec.items.map((it, i) => (
                <li key={i}>{it}</li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
    </>
  );
}
