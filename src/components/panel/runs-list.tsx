import { CircleAlert, CircleCheck } from "lucide-react";
import Link from "next/link";
import type { PipelineRun } from "@/lib/data/evaporation";
import { formatInstant } from "@/lib/format";
import { needsAttention, type RunTask, runStatusView, TASK_LABELS, TASK_PARAM, TASKS } from "@/lib/run-status";
import { StatusBadge } from "../status-badge";

/** Latest run of every pipeline task: one row per task, in data-flow order. */
export function RunsList({ latest }: { latest: Partial<Record<RunTask, PipelineRun>> }) {
  const healthy = TASKS.every((task) => !needsAttention(latest[task]));
  return (
    <section className="flex flex-col rounded-card border border-hairline bg-surface p-6">
      <h2 className="text-headline-md font-semibold">Estado de la cadena automática</h2>
      <p className="mt-1 text-body-sm text-ink-secondary">Última ejecución de cada tarea programada</p>
      <ul className="mt-4 flex flex-1 flex-col gap-2">
        {TASKS.map((task) => {
          const run = latest[task];
          const status = run ? runStatusView(run) : null;
          return (
            <li key={task}>
              <Link
                href={`/calidad?tarea=${TASK_PARAM[task]}`}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded border border-hairline px-3 py-2 transition-colors hover:bg-mist"
              >
                <div className="min-w-0">
                  <p className="text-body-sm font-medium">{TASK_LABELS[task]}</p>
                  <p className="truncate font-mono text-mono-table text-ink-secondary">
                    {run ? `${formatInstant(run.startedAt)}${run.message ? ` · ${run.message}` : ""}` : "Sin ejecuciones"}
                  </p>
                </div>
                {status ? <StatusBadge tone={status.tone} label={status.label} /> : <StatusBadge tone="fallo" label="Sin datos" />}
              </Link>
            </li>
          );
        })}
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
