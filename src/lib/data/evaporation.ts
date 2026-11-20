import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

// Public, read-only data. Results are cached for a few minutes: the pipeline
// writes once a day, so a short lifetime keeps pages fast and still fresh.

export type DayStatus = "evaluated" | "not_evaluable";

export type DailyPoint = {
  date: string;
  status: DayStatus;
  reason: string | null;
  evaporationMm: number | null;
  areaM2: number | null;
  volumeM3: number | null;
  elevationM: number | null;
  netRadiationMj: number | null;
  solarRadiationWm2: number | null;
  airTempMin: number | null;
  airTempMax: number | null;
  airTempMean: number | null;
  humidityMin: number | null;
  humidityMax: number | null;
  pressureMb: number | null;
  modelVersion: string;
};

export type MonthCoverage = {
  month: string;
  daysInPeriod: number;
  evaluatedDays: number;
  coveragePct: number;
  coverageOk: boolean;
  evaporationMm: number | null;
  volumePublishedM3: number | null;
};

export type PipelineRun = {
  id: number;
  task: "ingest_meteo" | "ingest_elevation" | "compute_daily" | "sentinel_sync";
  startedAt: string;
  finishedAt: string | null;
  status: "running" | "ok" | "warning" | "failed";
  records: number | null;
  message: string | null;
};

export type ModelVersion = {
  id: string;
  alpha: number;
  waterAlbedo: number;
  soilHeatFluxMj: number;
  minElevationM: number;
  maxElevationM: number;
};

const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));

function toPoint(row: Record<string, unknown>): DailyPoint {
  return {
    date: row.date as string,
    status: row.status as DayStatus,
    reason: (row.reason as string | null) ?? null,
    evaporationMm: num(row.evaporation_mm),
    areaM2: num(row.area_m2),
    volumeM3: num(row.volume_m3),
    elevationM: num(row.reservoir_elevation),
    netRadiationMj: num(row.net_radiation),
    solarRadiationWm2: num(row.solar_radiation),
    airTempMin: num(row.air_temp_min),
    airTempMax: num(row.air_temp_max),
    airTempMean: num(row.air_temp_mean),
    humidityMin: num(row.relative_humidity_min),
    humidityMax: num(row.relative_humidity_max),
    pressureMb: num(row.air_pressure),
    modelVersion: row.model_version as string,
  };
}

/** First and last day of the published series (current model). */
export async function getSeriesBounds(): Promise<{ first: string; last: string } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("daily-series");
  const db = createPublicClient();
  const [first, last] = await Promise.all([
    db.from("v_daily_series").select("date").order("date", { ascending: true }).limit(1).maybeSingle(),
    db.from("v_daily_series").select("date").order("date", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (first.error) throw new Error(first.error.message);
  if (last.error) throw new Error(last.error.message);
  if (!first.data || !last.data) return null;
  return { first: first.data.date, last: last.data.date };
}

/** Every day in [from, to], evaluated or not. */
export async function getDailySeries(from: string, to: string): Promise<DailyPoint[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("daily-series");
  const db = createPublicClient();
  const points: DailyPoint[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db
      .from("v_daily_series")
      .select("*")
      .gte("date", from)
      .lte("date", to)
      .order("date")
      .range(offset, offset + 999);
    if (error) throw new Error(error.message);
    points.push(...data.map(toPoint));
    if (data.length < 1000) return points;
  }
}

export async function getMonthCoverage(month: string): Promise<MonthCoverage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("daily-series");
  const { data, error } = await createPublicClient()
    .from("v_monthly_coverage")
    .select("*")
    .eq("month", month)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    month: data.month,
    daysInPeriod: Number(data.days_in_period),
    evaluatedDays: Number(data.evaluated_days),
    coveragePct: Number(data.coverage_pct),
    coverageOk: Boolean(data.coverage_ok),
    evaporationMm: num(data.evaporation_mm_evaluated),
    volumePublishedM3: num(data.volume_m3_published),
  };
}

export async function getRecentRuns(limit = 4): Promise<PipelineRun[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("pipeline-runs");
  const { data, error } = await createPublicClient()
    .from("pipeline_runs")
    .select("id, task, started_at, finished_at, status, records, message")
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data.map((r) => ({
    id: r.id,
    task: r.task,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    status: r.status,
    records: r.records,
    message: r.message,
  }));
}

export async function getCurrentModel(): Promise<ModelVersion> {
  "use cache";
  cacheLife("hours");
  cacheTag("model");
  const { data, error } = await createPublicClient()
    .from("model_versions")
    .select("id, alpha, water_albedo, soil_heat_flux_mj, min_elevation_m, max_elevation_m")
    .eq("is_current", true)
    .single();
  if (error) throw new Error(error.message);
  return {
    id: data.id,
    alpha: Number(data.alpha),
    waterAlbedo: Number(data.water_albedo),
    soilHeatFluxMj: Number(data.soil_heat_flux_mj),
    minElevationM: Number(data.min_elevation_m),
    maxElevationM: Number(data.max_elevation_m),
  };
}
