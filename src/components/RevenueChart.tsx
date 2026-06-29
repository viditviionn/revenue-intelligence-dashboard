import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TrendPoint } from "../types";
import { formatCurrency } from "../lib/format";

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload: TrendPoint }>;
  label?: string;
}

function ChartTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="tooltip">
      <div className="t-title">{label}</div>
      <div className="t-row">
        <span style={{ color: "var(--text-dim)" }}>MRR</span>
        <b>{formatCurrency(d.mrr)}</b>
      </div>
      <div className="t-row">
        <span style={{ color: "var(--good)" }}>New</span>
        <span>{formatCurrency(d.newMrr)}</span>
      </div>
      <div className="t-row">
        <span style={{ color: "var(--accent)" }}>Expansion</span>
        <span>{formatCurrency(d.expansionMrr)}</span>
      </div>
      <div className="t-row">
        <span style={{ color: "var(--bad)" }}>Churned</span>
        <span>{formatCurrency(d.churnedMrr)}</span>
      </div>
    </div>
  );
}

export default function RevenueChart({ data }: { data: TrendPoint[] }) {
  return (
    <div className="card card-pad">
      <div className="chart-head">
        <div>
          <h3 style={{ fontSize: 14 }}>MRR Movement</h3>
          <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
            New & expansion vs. churned, with net MRR
          </div>
        </div>
        <div className="legend">
          <span>
            <i className="dot" style={{ background: "var(--good)" }} /> New
          </span>
          <span>
            <i className="dot" style={{ background: "var(--accent)" }} />{" "}
            Expansion
          </span>
          <span>
            <i className="dot" style={{ background: "var(--bad)" }} /> Churned
          </span>
          <span>
            <i className="dot" style={{ background: "var(--brand)" }} /> Net MRR
          </span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 8, bottom: 0, left: 8 }}
        >
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fill: "var(--text-faint)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--text-faint)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={48}
            tickFormatter={(v) => formatCurrency(v)}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ fill: "rgba(255,255,255,0.03)" }}
          />
          <Bar
            dataKey="newMrr"
            stackId="a"
            fill="var(--good)"
            radius={[0, 0, 0, 0]}
            barSize={26}
          />
          <Bar
            dataKey="expansionMrr"
            stackId="a"
            fill="var(--accent)"
            radius={[4, 4, 0, 0]}
            barSize={26}
          />
          <Line
            type="monotone"
            dataKey="mrr"
            stroke="var(--brand)"
            strokeWidth={2.5}
            dot={{ r: 3, fill: "var(--brand)" }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
