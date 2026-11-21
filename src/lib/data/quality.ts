import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { type RunTask, TASKS } from "@/lib/run-status";
import type { PipelineRun } from "./evaporation";

// Read models for the "Calidad de datos" page (RF-03, RF-04, RF-10).

export type Gap = { startDate: string; endDate: string; days: number; reasons: string[] };

export type StationHealth = {
  dgaCode: string;
  name: string;
  kind: "meteo" | "elevation";
  expectedVariables: number;
  windowDays: number;
  completeDays: number;
  lastObservationDate: string | null;
};

export type RunsPage = { runs: (PipelineRun & { durationS: number | null })[]; total: number };

/** Daily variables each station must deliver for a day to count as complete. */
const EXPECTED_VARIABLES: Record<StationHealth["kind"], number> = { meteo: 7, elevation: 1 };

export async function getGaps(from: string, to: string): Promise<Gap[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("daily-series");
  const { data, error } = await createPublicClient()
    .from("v_gaps")
    .select("start_date, end_date, days, reasons")
    .lte("start_date", to)
    .gte("end_date", from)
    .order("start_date", { ascending: false });
  if (error) throw new Error(error.message);
  return data.map((g) => ({
    startDate: g.start_date,
    endDate: g.end_date,
    days: Number(g.days),
    reasons: String(g.reasons ?? "").split(" · ").filter(Boolean),
  }));
}

/** Completeness of each DGA station over the last `windowDays` closed days. */
export async function getStationHealth(lastDay: string, windowDays = 30): Promise<StationHealth[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("observations");
  const db = createPublicClient();
  const start = new Date(`${lastDay}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (windowDays - 1));
  const from = start.toISOString().slice(0, 10);

  const [stations, observations, latest] = await Promise.all([
    db.from("stations").select("id, dga_code, name, kind").eq("active", true).order("id"),
    db.from("observations").select("date, station_id").gte("date", from).lte("date", lastDay).range(0, 9999),
    db.from("observations").select("station_id, date").order("date", { ascending: false }).limit(50),
  ]);
  for (const r of [stations, observations, latest]) if (r.error) throw new Error(r.error.message);

  return stations.data!.map((s) => {
    const kind = s.kind as StationHealth["kind"];
    const perDay = new Map<string, number>();
    for (const o of observations.data!) {
      if (o.station_id === s.id) perDay.set(o.date, (perDay.get(o.date) ?? 0) + 1);
    }
    const completeDays = [...perDay.values()].filter((n) => n >= EXPECTED_VARIABLES[kind]).length;
    return {
      dgaCode: s.dga_code,
      name: s.name,
      kind,
      expectedVariables: EXPECTED_VARIABLES[kind],
      windowDays,
      completeDays,
      lastObservationDate: latest.data!.find((o) => o.station_id === s.id)?.date ?? null,
    };
  });
}

/** Days in [from, to] that have at least one observation from the station. */
export async function getObservedDays(dgaCode: string, from: string, to: string): Promise<string[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("observations");
  const db = createPublicClient();
  const station = await db.from("stations").select("id").eq("dga_code", dgaCode).single();
  if (station.error) throw new Error(station.error.message);
  const { data, error } = await db
    .from("observations")
    .select("date")
    .eq("station_id", station.data.id)
    .gte("date", from)
    .lte("date", to)
    .range(0, 9999);
  if (error) throw new Error(error.message);
  return [...new Set(data.map((r) => r.date as string))];
}

export async function getRunsPage(page: number, pageSize: number, task: RunTask | null = null): Promise<RunsPage> {
  "use cache";
  cacheLife("minutes");
  cacheTag("pipeline-runs");
  const offset = (page - 1) * pageSize;
  let query = createPublicClient()
    .from("pipeline_runs")
    .select("id, task, started_at, finished_at, status, records, message", { count: "exact" });
  if (task) query = query.eq("task", task);
  const { data, error, count } = await query
    .order("started_at", { ascending: false })
    .range(offset, offset + pageSize - 1);
  if (error) throw new Error(error.message);
  return {
    total: count ?? 0,
    runs: data.map((r) => ({
      id: r.id,
      task: r.task,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      status: r.status,
      records: r.records,
      message: r.message,
      durationS: r.finished_at ? (Date.parse(r.finished_at) - Date.parse(r.started_at)) / 1000 : null,
    })),
  };
}

/**
 * Latest run of each task. One query per task, so a burst of runs of one task
 * (e.g. a Sentinel-2 backfill) can never hide the others.
 */
export async function getLatestRunByTask(): Promise<Partial<Record<RunTask, PipelineRun>>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("pipeline-runs");
  const client = createPublicClient();
  const rows = await Promise.all(
    TASKS.map(async (task) => {
      const { data, error } = await client
        .from("pipeline_runs")
        .select("id, task, started_at, finished_at, status, records, message")
        .eq("task", task)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }),
  );
  const latest: Partial<Record<RunTask, PipelineRun>> = {};
  for (const r of rows) {
    if (!r) continue;
    latest[r.task as RunTask] = {
      id: r.id,
      task: r.task,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      status: r.status,
      records: r.records,
      message: r.message,
    };
  }
  return latest;
}
