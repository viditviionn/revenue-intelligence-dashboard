import type { PipelineStage } from "../types";
import { formatCurrency, formatNumber } from "../lib/format";

export default function PipelineFunnel({ data }: { data: PipelineStage[] }) {
  const max = Math.max(...data.map((d) => d.value));
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="card card-pad">
      <div className="chart-head">
        <div>
          <h3 style={{ fontSize: 14 }}>Open Pipeline</h3>
          <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
            {formatCurrency(total)} across {data.reduce((s, d) => s + d.count, 0)}{" "}
            opportunities
          </div>
        </div>
      </div>

      <div className="funnel">
        {data.map((d) => (
          <div className="funnel-row" key={d.stage}>
            <div className="stage">{d.stage}</div>
            <div
              className="funnel-bar"
              style={{ width: `${Math.max(18, (d.value / max) * 100)}%` }}
            >
              {formatNumber(d.count)}
            </div>
            <div className="val">{formatCurrency(d.value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
