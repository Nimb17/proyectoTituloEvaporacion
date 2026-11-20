import { CircleCheck, CircleAlert } from "lucide-react";
import type { PipelineRun } from "@/lib/data/evaporation";
import { formatInstant } from "@/lib/format";
import { type BadgeTone, StatusBadge } from "../status-badge";

export const TASK_LABELS: Record<PipelineRun["task"], string> = {
  ingest_meteo: "Ingesta meteorológica",
  ingest_elevation: "Lectura de cota DGA",
  compute_daily: "Cálculo Priestley-Taylor",
  sentinel_sync: "Búsqueda Sentinel-2",
};

const STATUS: Record<PipelineRun["status"], { tone: BadgeTone; label: string }> = {
  ok: { tone: "evaluado", label: "OK" },
  warning: { tone: "advertencia", label: "Con advertencias" },
  failed: { tone: "fallo", label: "Falló" },
  running: { tone: "fijo", label: "En curso" },
};

export function RunsList({ runs }: { runs: PipelineRun[] }) {
  const healthy = runs.length > 0 && runs.every((r) => r.status !== "failed");
  return (
    <section className="flex flex-col rounded-card border border-hairline bg-surface p-6">
      <h2 className="text-headline-md font-semibold">Últimas ejecuciones automáticas</h2>
      <p className="mt-1 text-body-sm text-ink-secondary">Bitácora de ingesta y cálculo</p>
      <ul className="mt-4 flex flex-1 flex-col gap-2">
        {runs.length === 0 ? (
          <li className="text-body-sm text-ink-secondary">Aún no hay ejecuciones registradas.</li>
        ) : (
          runs.map((run) => {
            const status = STATUS[run.status];
            return (
              <li
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded border border-hairline px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-mono text-body-sm">
                    <span className="text-ink-secondary">{formatInstant(run.startedAt)}</span> ·{" "}
                    {TASK_LABELS[run.task]}
                  </p>
                  {run.message ? (
                    <p className="truncate font-mono text-mono-table text-ink-secondary">{run.message}</p>
                  ) : null}
                </div>
                <StatusBadge tone={status.tone} label={status.label} />
              </li>
            );
          })
        )}
      </ul>
      <p className="mt-4 flex items-center gap-2 border-t border-hairline pt-3 font-mono text-mono-table text-ink-secondary">
        {healthy ? (
          <CircleCheck className="size-4 text-huasco" aria-hidden />
        ) : (
          <CircleAlert className="size-4 text-copper" aria-hidden />
        )}
        {healthy ? "Cadena de procesamiento operativa" : "Revisar la bitácora en Calidad de datos"}
      </p>
    </section>
  );
}
