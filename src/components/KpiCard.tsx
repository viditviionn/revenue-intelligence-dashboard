import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import type { KpiPoint } from "../types";
import InfoTip from "./InfoTip";
import { KPI_TIP, KPI_CALC } from "../lib/glossary";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatSignedPercent,
} from "../lib/format";

function formatValue(kpi: KpiPoint): string {
  switch (kpi.format) {
    case "currency":
      return formatCurrency(kpi.value);
    case "percent":
      return formatPercent(kpi.value);
    case "number":
      return formatNumber(kpi.value);
  }
}

/** A delta is "good" when it moves in the KPI's preferred direction. */
function isGood(kpi: KpiPoint): boolean {
  return kpi.goodDirection === "up" ? kpi.delta >= 0 : kpi.delta <= 0;
}

interface Props {
  kpi: KpiPoint;
  spark: number[];
}

export default function KpiCard({ kpi, spark }: Props) {
  const good = isGood(kpi);
  const data = spark.map((v, i) => ({ i, v }));
  const stroke = good ? "var(--good)" : "var(--bad)";

  return (
    <div className="card kpi">
      <div className="kpi-label">
        {kpi.label}
        {KPI_TIP[kpi.label] && (
          <InfoTip text={KPI_TIP[kpi.label]} calc={KPI_CALC[kpi.label]} />
        )}
      </div>
      <div className="kpi-value">{formatValue(kpi)}</div>
      <div>
        <span className={`delta ${good ? "up" : "down"}`}>
          {kpi.delta >= 0 ? (
            <ArrowUpRight size={13} />
          ) : (
            <ArrowDownRight size={13} />
          )}
          {formatSignedPercent(kpi.delta)}
        </span>
        <span className="kpi-foot">vs. last quarter</span>
      </div>
      <div className="spark">
        <ResponsiveContainer width="100%" height={36}>
          <AreaChart data={data} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}>
            <defs>
              <linearGradient id={`sp-${kpi.label}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity={0.35} />
                <stop offset="100%" stopColor={stroke} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey="v"
              stroke={stroke}
              strokeWidth={2}
              fill={`url(#sp-${kpi.label})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
