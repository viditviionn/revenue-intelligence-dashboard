// Client-side what-if forecast model. Recomputes the projected ARR path from
// three operator levers, driven by the live portfolio data. Defaults are tuned
// to land near the API's base-case projection, so moving a slider reads as a
// deviation from plan.

import type { Account, ForecastPoint, PipelineStage } from "../types";

export interface WhatIfInputs {
  /** Share of weighted open pipeline that closes (new business). */
  winRate: number;
  /** Share of at-risk ARR retained through save plays. */
  saveRate: number;
  /** Share of identified expansion potential realized. */
  expansionRate: number;
}

export const WHATIF_DEFAULTS: WhatIfInputs = {
  winRate: 0.32,
  saveRate: 0.55,
  expansionRate: 0.7,
};

export interface WhatIfResult {
  points: ForecastPoint[]; // future quarters only
  endingArr: number;
  baseEndingArr: number;
  currentArr: number;
  drivers: { newArr: number; expansionArr: number; churnedArr: number };
}

// Cumulative share of the year's net change realized by each future quarter.
const QUARTER_WEIGHTS = [0.3, 0.63, 1.0];

export function computeWhatIf(
  accounts: Account[],
  pipeline: PipelineStage[],
  baseForecast: ForecastPoint[],
  inputs: WhatIfInputs,
): WhatIfResult {
  // Anchor on the last quarter that has an actual.
  let lastActualIdx = 0;
  baseForecast.forEach((f, i) => {
    if (f.actual !== null) lastActualIdx = i;
  });
  const currentArr = baseForecast[lastActualIdx].actual ?? 0;
  const futures = baseForecast.slice(lastActualIdx + 1);

  const pipelineValue = pipeline.reduce((s, p) => s + p.value, 0);
  const atRiskArr = accounts.reduce((s, a) => s + a.arr * a.churnRisk, 0);
  const expansionTotal = accounts.reduce((s, a) => s + a.expansionPotential, 0);

  const newArr = pipelineValue * inputs.winRate;
  const expansionArr = expansionTotal * inputs.expansionRate;
  const churnedArr = atRiskArr * (1 - inputs.saveRate);
  const totalDelta = newArr + expansionArr - churnedArr;

  const points: ForecastPoint[] = futures.map((f, i) => {
    const cum = QUARTER_WEIGHTS[i] ?? (i + 1) / futures.length;
    const projected = Math.round(currentArr + totalDelta * cum);
    // Confidence band widens further out.
    const lowPct = 0.02 + 0.02 * i;
    const highPct = 0.03 + 0.03 * i;
    return {
      quarter: f.quarter,
      actual: null,
      projected,
      low: Math.round(projected * (1 - lowPct)),
      high: Math.round(projected * (1 + highPct)),
    };
  });

  return {
    points,
    endingArr: Math.round(currentArr + totalDelta),
    baseEndingArr: baseForecast[baseForecast.length - 1].projected,
    currentArr,
    drivers: {
      newArr: Math.round(newArr),
      expansionArr: Math.round(expansionArr),
      churnedArr: Math.round(churnedArr),
    },
  };
}
