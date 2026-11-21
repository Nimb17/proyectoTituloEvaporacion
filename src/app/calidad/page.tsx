import { Activity, Ruler } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyCard } from "@/components/empty-card";
import { MetricTile } from "@/components/metric-tile";
import { PageHeader } from "@/components/page-header";
import { type MatrixCell, CoverageMatrix } from "@/components/quality/coverage-matrix";
import { StatusBadge } from "@/components/status-badge";
import { coverageState, MIN_COVERAGE } from "@/lib/aggregate";
import { type PipelineRun, getDailySeries, getSeriesBounds } from "@/lib/data/evaporation";
import { getGaps, getLatestRunByTask, getObservedDays, getRunsPage, getStationHealth } from "@/lib/data/quality";
import { formatDateShort, formatInstant, formatNumber } from "@/lib/format";
import { evaporationStep, MM_STEPS, RAMP, sourceOfReason } from "@/lib/quality-rules";
import { runStatusView, TASK_LABELS, TASK_PARAM, TASK_SHORT, TASKS, taskFromParam } from "@/lib/run-status";

export const metadata: Metadata = { title: "Calidad de datos" };

const RUNS_PAGE_SIZE = 8;
const JOB_IDS: Record<PipelineRun["task"], string> = {
  ingest_meteo: "ingest-dga · meteo",
  ingest_elevation: "ingest-dga · elevation",
  compute_daily: "compute-daily",
  sentinel_sync: "sentinel-sync",
};

type Search = Awaited<PageProps<"/calidad">["searchParams"]>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default function CalidadPage({ searchParams }: PageProps<"/calidad">) {
  return (
    <Suspense fallback={<QualitySkeleton />}>
      <QualityContent searchParams={searchParams} />
    </Suspense>
  );
}

async function QualityContent({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const bounds = await getSeriesBounds();
  if (!bounds) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Calidad de datos" />
        <EmptyCard title="Sin datos">La calidad se evaluará cuando exista el primer cálculo diario.</EmptyCard>
      </div>
    );
  }

  const firstYear = Number(bounds.first.slice(0, 4));
  const lastYear = Number(bounds.last.slice(0, 4));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
  const requestedYear = Number(first(params.anio));
  const year = years.includes(requestedYear) ? requestedYear : lastYear;
  const from = [`${year}-01-01`, bounds.first].sort()[1];
  const to = [`${year}-12-31`, bounds.last].sort()[0];

  const requestedPage = Number(first(params.pagina));
  const task = taskFromParam(first(params.tarea));
  const [series, gaps, health, latestRuns] = await Promise.all([
    getDailySeries(from, to),
    getGaps(from, to),
    getStationHealth(bounds.last),
    getLatestRunByTask(),
  ]);
  const runsPageCount = Math.max(1, Math.ceil((await getRunsPage(1, 1, task)).total / RUNS_PAGE_SIZE));
  const runsPage = Number.isInteger(requestedPage) && requestedPage >= 1 ? Math.min(requestedPage, runsPageCount) : 1;
  const runs = await getRunsPage(runsPage, RUNS_PAGE_SIZE, task);
  const runsHref = (page: number, t = task) =>
    `/calidad?anio=${year}${t ? `&tarea=${TASK_PARAM[t]}` : ""}${page > 1 ? `&pagina=${page}` : ""}#bitacora`;

  // Diagnose each gap: did the station publish nothing at all, or only part of it?
  const diagnosed = await Promise.all(
    gaps.map(async (gap) => {
      const sources = [...new Map(gap.reasons.map((r) => [sourceOfReason(r).variable, sourceOfReason(r)])).values()];
      const codes = [...new Set(sources.map((s) => s.stationCode).filter((c): c is string => c !== null))];
      const observed = await Promise.all(codes.map((c) => getObservedDays(c, gap.startDate, gap.endDate)));
      const nothingPublished = codes.length > 0 && observed.every((days) => days.length === 0);
      const diagnosis = codes.length === 0
        ? "El cálculo no produjo un valor válido"
        : nothingPublished
          ? "DGASAT no publicó valores válidos (vacío o centinela -99/-100)"
          : "DGASAT publicó variables incompletas";
      return { ...gap, sources, diagnosis };
    }),
  );

  const evaluated = series.filter((d) => d.status === "evaluated").length;
  const notEvaluable = series.length - evaluated;
  const state = coverageState(evaluated, series.length);
  const longestGap = gaps.reduce((max, g) => Math.max(max, g.days), 0);
  const byDate = new Map(series.map((d) => [d.date, d]));

  const matrix: MatrixCell[][] = Array.from({ length: 12 }, (_, m) =>
    Array.from({ length: 31 }, (_, d) => {
      const date = `${year}-${String(m + 1).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`;
      const valid = new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
      if (!valid) return { kind: "none" };
      const day = byDate.get(date);
      if (!day) return { kind: "outside" };
      return day.status === "evaluated" && day.evaporationMm !== null
        ? {
            kind: "evaluated",
            step: evaporationStep(day.evaporationMm),
            label: formatDateShort(date),
            detail: `${formatNumber(day.evaporationMm, 2)} mm · ${formatNumber(day.volumeM3)} m³`,
          }
        : { kind: "missing", label: formatDateShort(date), detail: day.reason ?? "Sin datos suficientes" };
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Calidad de datos"
        subtitle={`Cobertura, brechas y salud de las fuentes · ${formatDateShort(from)} – ${formatDateShort(to)}`}
        actions={
          years.length > 1 ? (
            <div className="inline-flex h-9 rounded border border-hairline bg-surface p-0.5" aria-label="Año">
              {years.map((y) => (
                <Link
                  key={y}
                  href={`/calidad?anio=${y}`}
                  scroll={false}
                  aria-current={y === year ? "page" : undefined}
                  className={`flex items-center rounded-[3px] px-3 font-mono text-body-sm ${
                    y === year ? "bg-huasco-deep font-semibold text-white" : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  {y}
                </Link>
              ))}
            </div>
          ) : null
        }
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricTile
          label="Cobertura del período"
          value={formatNumber((100 * evaluated) / series.length, 1)}
          unit="%"
          corner={
            <StatusBadge
              tone={state === "ok" ? "evaluado" : "advertencia"}
              label={state === "ok" ? `≥ ${MIN_COVERAGE * 100} %` : `< ${MIN_COVERAGE * 100} %`}
            />
          }
          footer={`${evaluated} de ${series.length} días evaluados · criterio: todos los insumos PT y cota válidos`}
        />
        <MetricTile
          label="Días sin datos suficientes"
          value={formatNumber(notEvaluable)}
          unit="días"
          corner={<StatusBadge tone="no_evaluable" label="Sin datos" />}
          footer={`${formatNumber((100 * notEvaluable) / series.length, 1)} % del período, excluidos del cálculo (nunca se cuentan como cero)`}
        />
        <MetricTile
          label="Brechas detectadas"
          value={formatNumber(gaps.length)}
          unit={gaps.length === 1 ? "brecha" : "brechas"}
          corner={<span className="font-mono text-xs text-ink-secondary">Sin imputación</span>}
          footer={gaps.length ? `La más larga: ${longestGap} días consecutivos` : "No hay días consecutivos sin datos"}
        />
      </section>

      <section className="rounded-card border border-hairline bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-headline-md font-semibold">Matriz diaria de cobertura {year}</h2>
            <p className="mt-1 text-body-sm text-ink-secondary">
              Un cuadro por día civil (America/Santiago). El tono indica la evaporación estimada.
            </p>
          </div>
          <span className="rounded bg-mist px-2 py-1 font-mono text-mono-table text-ink-secondary">
            1 celda = 1 día (00:00–23:59 CLT)
          </span>
        </div>
        <div className="mt-4">
          <CoverageMatrix rows={matrix} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-hairline pt-3 font-mono text-mono-table text-ink-secondary">
          <span className="flex items-center gap-2">
            <span className="label-caps">Evaluado</span>
            {RAMP.map((color) => (
              <span key={color} className="inline-block size-3 rounded-[2px]" style={{ background: color }} />
            ))}
            &lt; {MM_STEPS[0]} → ≥ {MM_STEPS[2]} mm/día
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-[2px] border border-ink-hatch bg-hatch" /> Sin datos suficientes (
            {notEvaluable} d)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-[2px] border border-hairline bg-mist" /> Fuera de la serie / no
            transcurrido
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <section className="rounded-card border border-hairline bg-surface p-6 xl:col-span-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-headline-md font-semibold">Brechas detectadas en la serie</h2>
              <p className="mt-1 text-body-sm text-ink-secondary">Días consecutivos no evaluables y su causa en la fuente</p>
            </div>
            <span className="rounded bg-mist px-2 py-1 font-mono text-mono-table text-ink-secondary">
              {gaps.length} {gaps.length === 1 ? "brecha" : "brechas"}
            </span>
          </div>
          {diagnosed.length === 0 ? (
            <p className="mt-6 text-body-sm text-ink-secondary">No hay brechas en el período.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[620px] text-left">
                <thead className="border-b border-hairline">
                  <tr>
                    {["Período", "Días", "Variable faltante", "Fuente", "Diagnóstico"].map((h, i) => (
                      <th key={h} className={`label-caps py-2 pr-3 font-semibold ${i === 1 ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {diagnosed.map((gap) => (
                    <tr key={gap.startDate} className="border-b border-hairline align-top last:border-0">
                      <td className="py-3 pr-3 font-mono text-body-sm whitespace-nowrap">
                        {gap.startDate === gap.endDate
                          ? formatDateShort(gap.startDate)
                          : `${formatDateShort(gap.startDate)} – ${formatDateShort(gap.endDate)}`}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-body-sm">{gap.days}</td>
                      <td className="py-3 pr-3 text-body-sm">{gap.sources.map((s) => s.variable).join(", ")}</td>
                      <td className="py-3 pr-3 text-body-sm text-ink-secondary">
                        {[...new Set(gap.sources.map((s) => s.source))].join(", ")}
                      </td>
                      <td className="py-3 text-body-sm">
                        {gap.diagnosis}
                        <p className="font-mono text-[11px] text-copper">Día no evaluable · sin imputación</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-4 border-t border-hairline pt-3 text-body-sm text-ink-secondary">
            Total: {notEvaluable} días sin datos suficientes en {gaps.length}{" "}
            {gaps.length === 1 ? "brecha" : "brechas"}.
          </p>
        </section>

        <section className="rounded-card border border-hairline bg-surface p-6 xl:col-span-2">
          <h2 className="text-headline-md font-semibold">Estado y salud de las fuentes</h2>
          <p className="mt-1 text-body-sm text-ink-secondary">Completitud diaria e ingesta de cada estación DGA</p>
          <div className="mt-4 flex flex-col gap-3">
            {health.map((station) => {
              const run = latestRuns[station.kind === "meteo" ? "ingest_meteo" : "ingest_elevation"];
              const pct = (100 * station.completeDays) / station.windowDays;
              const Icon = station.kind === "meteo" ? Activity : Ruler;
              return (
                <div key={station.dgaCode} className="rounded border border-hairline p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        <Icon className="size-4 text-ink-secondary" aria-hidden /> {station.name}
                      </p>
                      <p className="font-mono text-mono-table text-ink-secondary">
                        DGA {station.dgaCode} · {station.expectedVariables}{" "}
                        {station.expectedVariables === 1 ? "variable diaria" : "variables diarias"}
                      </p>
                    </div>
                    <StatusBadge
                      tone={pct >= MIN_COVERAGE * 100 ? "evaluado" : "advertencia"}
                      label={`${formatNumber(pct, 1)} %`}
                    />
                  </div>
                  <div className="mt-3 flex justify-between font-mono text-mono-table text-ink-secondary">
                    <span>Días completos, últimos {station.windowDays}</span>
                    <span>
                      {station.completeDays}/{station.windowDays}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
                    <div
                      className={`h-full rounded-full ${pct >= MIN_COVERAGE * 100 ? "bg-huasco" : "bg-copper"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-y-1 font-mono text-mono-table">
                    <dt className="text-ink-secondary">Último dato</dt>
                    <dd className="text-right">
                      {station.lastObservationDate ? formatDateShort(station.lastObservationDate) : "—"}
                    </dd>
                    <dt className="text-ink-secondary">Última ingesta</dt>
                    <dd className="text-right">
                      {run ? `${formatInstant(run.startedAt)} · ${runStatusView(run).label}` : "—"}
                    </dd>
                  </dl>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section id="bitacora" className="scroll-mt-6 overflow-hidden rounded-card border border-hairline bg-surface">
        <div className="flex flex-wrap items-end justify-between gap-3 p-5">
          <div>
            <h2 className="text-headline-md font-semibold">Historial de ejecuciones programadas</h2>
            <p className="mt-1 text-body-sm text-ink-secondary">
              Bitácora de la ingesta DGASAT, del cálculo Priestley-Taylor y de la búsqueda Sentinel-2 (pg_cron → Edge
              Functions)
            </p>
          </div>
          <nav aria-label="Filtrar por tarea" className="flex flex-wrap rounded border border-hairline p-0.5">
            {[null, ...TASKS].map((t) => {
              const selected = t === task;
              return (
                <Link
                  key={t ?? "all"}
                  href={runsHref(1, t)}
                  scroll={false}
                  aria-current={selected ? "page" : undefined}
                  className={`rounded-[3px] px-3 py-1 text-body-sm transition-colors ${
                    selected ? "bg-huasco-deep font-semibold text-white" : "text-ink-secondary hover:bg-mist hover:text-ink"
                  }`}
                >
                  {t ? TASK_SHORT[t] : "Todas"}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead className="border-y border-hairline bg-mist">
              <tr>
                {["Fecha y hora", "Tarea", "Duración", "Registros", "Detalle", "Resultado"].map((h, i) => (
                  <th
                    key={h}
                    className={`label-caps px-5 py-2.5 font-semibold ${i === 2 || i === 3 ? "text-right" : ""} ${
                      i === 5 ? "text-right" : ""
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {runs.runs.map((run) => {
                const status = runStatusView(run);
                return (
                  <tr key={run.id} className="border-b border-hairline last:border-0">
                    <td className="px-5 py-3 font-mono text-body-sm whitespace-nowrap">{formatInstant(run.startedAt)}</td>
                    <td className="px-5 py-3">
                      <p className="text-body-sm">{TASK_LABELS[run.task]}</p>
                      <p className="font-mono text-[11px] text-ink-secondary">
                        {JOB_IDS[run.task]} · #{run.id}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-body-sm">
                      {run.durationS === null ? "—" : `${formatNumber(run.durationS, 1)} s`}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-body-sm">{formatNumber(run.records)}</td>
                    <td className="px-5 py-3 font-mono text-mono-table text-ink-secondary">{run.message ?? "—"}</td>
                    <td className="px-5 py-3 text-right">
                      <StatusBadge tone={status.tone} label={status.label} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <nav
          aria-label="Paginación de la bitácora"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-5 py-3"
        >
          <span className="font-mono text-mono-table text-ink-secondary">
            {formatNumber(runs.total)} {runs.total === 1 ? "ejecución" : "ejecuciones"}
            {task ? ` de ${TASK_SHORT[task].toLowerCase()}` : runs.total === 1 ? " registrada" : " registradas"} · página{" "}
            {runsPage} de {runsPageCount}
          </span>
          <div className="flex gap-1">
            {[
              { label: "Anterior", page: runsPage - 1, disabled: runsPage <= 1 },
              { label: "Siguiente", page: runsPage + 1, disabled: runsPage >= runsPageCount },
            ].map((b) =>
              b.disabled ? (
                <span key={b.label} className="inline-flex h-8 items-center rounded border border-hairline px-3 text-body-sm text-ink-hatch">
                  {b.label}
                </span>
              ) : (
                <Link
                  key={b.label}
                  href={runsHref(b.page)}
                  scroll={false}
                  className="inline-flex h-8 items-center rounded border border-hairline px-3 text-body-sm hover:bg-mist"
                >
                  {b.label}
                </Link>
              ),
            )}
          </div>
        </nav>
      </section>
    </div>
  );
}

function QualitySkeleton() {
  const block = "animate-pulse rounded-card border border-hairline bg-surface";
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando calidad de datos">
      <div className="h-20 border-b border-hairline" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`${block} h-40`} />
        ))}
      </div>
      <div className={`${block} h-96`} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className={`${block} h-80 xl:col-span-3`} />
        <div className={`${block} h-80 xl:col-span-2`} />
      </div>
    </div>
  );
}
