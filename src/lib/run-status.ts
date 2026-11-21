import type { BadgeTone } from "@/components/status-badge";

// Display rules for pipeline runs, shared by the Panel and "Calidad de datos".
// Pure module: safe to import from server and client code.

export type RunTask = "ingest_meteo" | "ingest_elevation" | "compute_daily" | "sentinel_sync";
export type RunStatus = "running" | "ok" | "warning" | "failed";

/** Fixed display order: data flows from ingestion to calculation, then the visual reference. */
export const TASKS: readonly RunTask[] = ["ingest_meteo", "ingest_elevation", "compute_daily", "sentinel_sync"];

export const TASK_LABELS: Record<RunTask, string> = {
  ingest_meteo: "Ingesta meteorológica",
  ingest_elevation: "Lectura de cota DGA",
  compute_daily: "Cálculo Priestley-Taylor",
  sentinel_sync: "Búsqueda Sentinel-2",
};

/** Short labels for the task filter chips. */
export const TASK_SHORT: Record<RunTask, string> = {
  ingest_meteo: "Meteorología",
  ingest_elevation: "Cota",
  compute_daily: "Cálculo",
  sentinel_sync: "Sentinel-2",
};

/** URL values for ?tarea= (Spanish, like the rest of the query string). */
export const TASK_PARAM: Record<RunTask, string> = {
  ingest_meteo: "meteo",
  ingest_elevation: "cota",
  compute_daily: "calculo",
  sentinel_sync: "sentinel",
};

export function taskFromParam(value: string | undefined): RunTask | null {
  return TASKS.find((task) => TASK_PARAM[task] === value) ?? null;
}

const STATUS: Record<RunStatus, { tone: BadgeTone; label: string }> = {
  ok: { tone: "evaluado", label: "OK" },
  warning: { tone: "advertencia", label: "Con advertencias" },
  failed: { tone: "fallo", label: "Falló" },
  running: { tone: "fijo", label: "En curso" },
};

/**
 * Badge for a run. A Sentinel-2 search that finds cloudy weeks has still done its
 * job: cloud cover is an expected outcome, not a pipeline fault, so it reads as OK
 * (the run message keeps the "n de m semanas con escena apta" detail).
 */
export function runStatusView(run: { task: RunTask; status: RunStatus }): { tone: BadgeTone; label: string } {
  if (run.task === "sentinel_sync" && run.status === "warning") return STATUS.ok;
  return STATUS[run.status];
}

/** A run needs attention only when it failed (or a task has never run). */
export function needsAttention(run: { task: RunTask; status: RunStatus } | undefined): boolean {
  return run === undefined || run.status === "failed";
}
