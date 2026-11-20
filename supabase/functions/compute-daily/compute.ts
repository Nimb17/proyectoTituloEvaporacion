import { addDays, daysBetweenInclusive, eachDay, isIsoDate, lastClosedDay } from "../_shared/dates.ts";
import { areaAt, type CurveNode } from "./area-curve.ts";
import { type DayInputs, type ModelParameters, priestleyTaylor } from "./priestley-taylor.ts";

export const DEFAULT_LOOKBACK_DAYS = 7;
export const MAX_RANGE_DAYS = 400;

export type Model = ModelParameters & {
  id: string;
  areaCurveVersion: string;
  minElevationM: number;
  maxElevationM: number;
};

export type ObservationValue = { date: string; variable: string; value: number };

export type EstimateRow = {
  date: string;
  model_version: string;
  status: "evaluated" | "not_evaluable";
  reason: string | null;
  solar_radiation: number | null;
  air_temp_min: number | null;
  air_temp_max: number | null;
  air_temp_mean: number | null;
  relative_humidity_min: number | null;
  relative_humidity_max: number | null;
  air_pressure: number | null;
  reservoir_elevation: number | null;
  net_radiation: number | null;
  evaporation_mm: number | null;
  area_m2: number | null;
  volume_m3: number | null;
  run_id: number;
  computed_at: string;
};

export class ComputeRequestError extends Error {}

export function parseComputeRequest(body: unknown, now: Date): { from: string; to: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const latest = lastClosedDay(now);
  const to = input.to === undefined ? latest : input.to;
  if (!isIsoDate(to)) throw new ComputeRequestError("to must be YYYY-MM-DD");
  if (to > latest) throw new ComputeRequestError(`to must be a closed day (<= ${latest})`);
  const from = input.from === undefined ? addDays(to, -(DEFAULT_LOOKBACK_DAYS - 1)) : input.from;
  if (!isIsoDate(from) || from > to) throw new ComputeRequestError("from must be YYYY-MM-DD and <= to");
  if (daysBetweenInclusive(from, to) > MAX_RANGE_DAYS) {
    throw new ComputeRequestError(`range must be at most ${MAX_RANGE_DAYS} days`);
  }
  return { from, to };
}

/** One daily_estimates row per day of the range, evaluated or with its reason. */
export function computeRange(input: {
  from: string;
  to: string;
  model: Model;
  curve: readonly CurveNode[];
  observations: readonly ObservationValue[];
  runId: number;
  computedAt: string;
}): EstimateRow[] {
  const byDay = new Map<string, Map<string, number>>();
  for (const o of input.observations) {
    if (!byDay.has(o.date)) byDay.set(o.date, new Map());
    byDay.get(o.date)!.set(o.variable, o.value);
  }

  return eachDay(input.from, input.to).map((date) => {
    const values = byDay.get(date) ?? new Map<string, number>();
    const get = (variable: string) => values.get(variable) ?? null;
    const day: DayInputs = {
      date,
      solarRadiationWm2: get("solar_radiation"),
      airTempMin: get("air_temp_min"),
      airTempMax: get("air_temp_max"),
      airTempMean: get("air_temp_mean"),
      relativeHumidityMin: get("relative_humidity_min"),
      relativeHumidityMax: get("relative_humidity_max"),
      airPressureMb: get("air_pressure"),
    };
    const elevation = get("reservoir_elevation");
    const base = {
      date,
      model_version: input.model.id,
      solar_radiation: day.solarRadiationWm2,
      air_temp_min: day.airTempMin,
      air_temp_max: day.airTempMax,
      air_temp_mean: day.airTempMean,
      relative_humidity_min: day.relativeHumidityMin,
      relative_humidity_max: day.relativeHumidityMax,
      air_pressure: day.airPressureMb,
      reservoir_elevation: elevation,
      run_id: input.runId,
      computed_at: input.computedAt,
    };

    const evaporation = priestleyTaylor(day, input.model);
    const inCurve = elevation !== null &&
      elevation >= input.model.minElevationM && elevation <= input.model.maxElevationM;
    const area = inCurve ? areaAt(input.curve, elevation) : null;
    const netRadiation = evaporation.ok ? evaporation.netRadiation.rnMj : null;

    let reason: string | null = null;
    if (!evaporation.ok) reason = evaporation.reason;
    else if (elevation === null) reason = "Falta cota del embalse";
    else if (area === null) {
      reason = `Cota ${elevation} m fuera de la curva A(H) (${input.model.minElevationM}–${input.model.maxElevationM} m)`;
    }

    if (reason !== null || !evaporation.ok || area === null) {
      return {
        ...base,
        status: "not_evaluable",
        reason: reason ?? "Insumos incompletos",
        net_radiation: netRadiation,
        evaporation_mm: null,
        area_m2: area,
        volume_m3: null,
      };
    }
    return {
      ...base,
      status: "evaluated",
      reason: null,
      net_radiation: netRadiation,
      evaporation_mm: evaporation.evaporationMm,
      area_m2: area,
      volume_m3: (evaporation.evaporationMm / 1000) * area,
    };
  });
}
