import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ForecastPoint, Scenario } from "../types";
import { forecast, scenarios } from "../data/mockData";
import { formatCurrency, formatPercent, formatSignedPercent } from "../lib/format";

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ForecastPoint }>;
  label?: string;
}

function ForecastTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="tooltip">
      <div className="t-title">{label}</div>
      {d.actual !== null ? (
        <div className="t-row">
          <span style={{ color: "var(--good)" }}>Actual</span>
          <b>{formatCurrency(d.actual)}</b>
        </div>
      ) : (
        <>
          <div className="t-row">
            <span style={{ color: "var(--brand)" }}>Projected</span>
            <b>{formatCurrency(d.projected)}</b>
          </div>
          <div className="t-row">
            <span style={{ color: "var(--text-dim)" }}>Range</span>
            <span>
              {formatCurrency(d.low)} – {formatCurrency(d.high)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function ScenarioCard({ s }: { s: Scenario }) {
  const color =
    s.tone === "good"
      ? "var(--good)"
      : s.tone === "bad"
        ? "var(--bad)"
        : "var(--brand)";
  return (
    <div className="card card-pad scenario">
      <div className="scenario-head">
        <span className="scenario-name" style={{ color }}>
          {s.name}
        </span>
        <span className="scenario-prob">{formatPercent(s.probability, 0)} likely</span>
      </div>
      <div className="scenario-arr">{formatCurrency(s.endingArr)}</div>
      <div className="scenario-growth" style={{ color }}>
        {formatSignedPercent(s.growth)} vs. today
      </div>
      <p className="scenario-desc">{s.description}</p>
      <div className="conf-bar" style={{ marginTop: 10 }}>
        <span
          style={{ width: `${s.probability * 100}%`, background: color }}
        />
      </div>
    </div>
  );
}

export default function ForecastView() {
  const base = scenarios.find((s) => s.tone === "base")!;
  const last = forecast[forecast.length - 1];

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="section-head">
        <h2>ARR Forecast · FY2026</h2>
        <span className="muted">
          Model blends committed pipeline, trailing NRR, and renewal risk
        </span>
      </div>

      <div className="grid forecast-summary">
        <div className="card kpi">
          <div className="kpi-label">Projected year-end ARR</div>
          <div className="kpi-value">{formatCurrency(last.projected)}</div>
          <span className="delta up">{formatSignedPercent(base.growth)}</span>
          <span className="kpi-foot">base case</span>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Confidence range</div>
          <div className="kpi-value" style={{ fontSize: 20 }}>
            {formatCurrency(last.low)} – {formatCurrency(last.high)}
          </div>
          <span className="kpi-foot" style={{ marginLeft: 0 }}>
            80% interval at Q4 '26
          </span>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Quota attainment (FY)</div>
          <div className="kpi-value">94%</div>
          <span className="delta up">+6 pts</span>
          <span className="kpi-foot">vs. plan</span>
        </div>
      </div>

      <div className="card card-pad">
        <div className="chart-head">
          <div>
            <h3 style={{ fontSize: 14 }}>Actual vs. Projected ARR</h3>
            <div style={{ color: "var(--text-faint)", fontSize: 12 }}>
              Shaded band shows the projection's 80% confidence interval
            </div>
          </div>
          <div className="legend">
            <span>
              <i className="dot" style={{ background: "var(--good)" }} /> Actual
            </span>
            <span>
              <i className="dot" style={{ background: "var(--brand)" }} /> Projected
            </span>
            <span>
              <i className="dot" style={{ background: "var(--border-strong)" }} />{" "}
              Confidence band
            </span>
          </div>
        </div>

        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart
            data={forecast}
            margin={{ top: 10, right: 10, bottom: 0, left: 10 }}
          >
            <defs>
              <linearGradient id="band" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="quarter"
              tick={{ fill: "var(--text-faint)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "var(--text-faint)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={52}
              domain={["dataMin - 1000000", "dataMax + 1000000"]}
              tickFormatter={(v) => formatCurrency(v)}
            />
            <Tooltip content={<ForecastTooltip />} />
            <Area
              type="monotone"
              dataKey="high"
              stroke="none"
              fill="url(#band)"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="low"
              stroke="none"
              fill="var(--bg)"
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="actual"
              stroke="var(--good)"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "var(--good)" }}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="projected"
              stroke="var(--brand)"
              strokeWidth={2.5}
              strokeDasharray="5 4"
              dot={{ r: 3, fill: "var(--brand)" }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="section-head">
        <h2 style={{ fontSize: 15 }}>Scenarios</h2>
        <span className="muted">Probability-weighted outcomes for year-end</span>
      </div>
      <div className="grid scenario-grid">
        {scenarios.map((s) => (
          <ScenarioCard s={s} key={s.name} />
        ))}
      </div>
    </section>
  );
}
