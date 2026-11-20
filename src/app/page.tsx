import { Download, TrendingUp } from "lucide-react";
import { Suspense } from "react";
import { EmptyCard } from "@/components/empty-card";
import { MetricTile } from "@/components/metric-tile";
import { PageHeader } from "@/components/page-header";
import { CoverageStrip } from "@/components/panel/coverage-strip";
import { BarChart } from "@/components/charts/bar-chart";
import { DatePicker } from "@/components/panel/date-picker";
import { RunsList } from "@/components/panel/runs-list";
import { SentinelCard } from "@/components/panel/sentinel-card";
import { VariablesTable } from "@/components/panel/variables-table";
import { StatusBadge } from "@/components/status-badge";
import {
  type DailyPoint,
  getCurrentModel,
  getDailySeries,
  getMonthCoverage,
  getRecentRuns,
  getSeriesBounds,
} from "@/lib/data/evaporation";
import { getScenes } from "@/lib/data/satellite";
import {
  addDays,
  formatDateLong,
  formatDateShort,
  formatDayMonth,
  formatMonthName,
  formatNumber,
  isIsoDate,
} from "@/lib/format";

const STRIP_DAYS = 90;
const CHART_DAYS = 30;

export default function PanelPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PanelContent searchParams={searchParams} />
    </Suspense>
  );
}

function dayDetail(day: DailyPoint): string {
  return day.status === "evaluated"
    ? `${formatNumber(day.evaporationMm, 2)} mm · ${formatNumber(day.volumeM3)} m³`
    : (day.reason ?? "Sin datos suficientes");
}

async function PanelContent({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { fecha } = await searchParams;
  const bounds = await getSeriesBounds();
  if (!bounds) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Embalse Santa Juana" subtitle="Aún no hay estimaciones registradas" />
        <EmptyCard title="Sin datos">La serie aparecerá cuando se ejecute el primer cálculo diario.</EmptyCard>
      </div>
    );
  }

  const selected =
    isIsoDate(fecha) && fecha >= bounds.first && fecha <= bounds.last ? fecha : bounds.last;
  const stripFrom = [addDays(selected, -(STRIP_DAYS - 1)), bounds.first].sort().at(-1)!;
  const [series, model, runs, month, scenes] = await Promise.all([
    getDailySeries(stripFrom, selected),
    getCurrentModel(),
    getRecentRuns(4),
    getMonthCoverage(`${selected.slice(0, 8)}01`),
    getScenes(),
  ]);
  const latestScene = scenes.filter((s) => s.usable && s.acquiredOn <= selected).at(-1) ?? null;

  const day = series.at(-1)!;
  const evaluated = day.status === "evaluated";
  const chartDays = series.slice(-CHART_DAYS);
  const chartEvaluated = chartDays.filter((d) => d.evaporationMm !== null);
  const periodMean = chartEvaluated.length
    ? chartEvaluated.reduce((sum, d) => sum + d.evaporationMm!, 0) / chartEvaluated.length
    : null;
  const stripEvaluated = series.filter((d) => d.status === "evaluated").length;
  const chartFrom = chartDays[0].date;
  const notEvaluableBadge = <StatusBadge tone="no_evaluable" label="No evaluable" />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Embalse Santa Juana"
        subtitle={`Estimación del ${formatDateLong(selected)}`}
        actions={
          <>
            <DatePicker value={selected} min={bounds.first} max={bounds.last} />
            <a
              href={`/api/exportar?desde=${chartFrom}&hasta=${selected}`}
              className="inline-flex h-9 items-center gap-2 rounded border border-hairline bg-surface px-3 text-body-sm font-semibold transition-colors hover:bg-mist"
            >
              <Download className="size-4 text-ink-secondary" aria-hidden />
              Exportar CSV
            </a>
          </>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Evaporación"
          value={formatNumber(day.evaporationMm, 1)}
          unit="mm/día"
          corner={evaluated ? <StatusBadge tone="evaluado" /> : notEvaluableBadge}
          footer={evaluated ? `Fuente: DGA · Modelo ${day.modelVersion}` : day.reason}
        />
        <MetricTile
          label="Pérdida volumétrica"
          value={formatNumber(day.volumeM3)}
          unit="m³/día"
          corner={evaluated ? <StatusBadge tone="evaluado" /> : notEvaluableBadge}
          footer={
            evaluated
              ? `A(H) = ${formatNumber(day.areaM2! / 1e6, 2)} km² · V = E × A(H)`
              : "No se publica volumen sin evaporación válida"
          }
        />
        <MetricTile
          label="Cota del embalse"
          value={formatNumber(day.elevationM, 2)}
          unit="m s.n.m."
          corner={<span className="font-mono text-xs text-ink-secondary">Fuente: DGA</span>}
          footer="Estación DGA 03820005-4 · media diaria"
        />
        <MetricTile
          label="Superficie del espejo"
          value={formatNumber(day.areaM2 === null ? null : day.areaM2 / 1e6, 2)}
          unit="km²"
          corner={<span className="font-mono text-xs text-ink-secondary">Curva A(H)</span>}
          footer={`Batimetría JVRH · válida ${formatNumber(model.minElevationM, 1)}–${formatNumber(model.maxElevationM, 1)} m`}
        />
      </section>

      <section className="rounded-card border border-hairline bg-surface p-4 md:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="label-caps flex items-center gap-2">
            <TrendingUp className="size-4" aria-hidden /> Últimos {series.length} días
          </span>
          <span className="font-mono text-mono-table">
            {stripEvaluated} de {series.length} días evaluados ·{" "}
            {formatNumber((100 * stripEvaluated) / series.length, 1)} %
          </span>
        </div>
        <CoverageStrip
          days={series.map((d) => ({
            date: d.date,
            label: formatDateShort(d.date),
            evaluated: d.status === "evaluated",
            detail: dayDetail(d),
          }))}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-mono-table text-ink-secondary">
          <span>{formatDateShort(series[0].date)}</span>
          <span className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] bg-huasco" /> Evaluado
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] border border-ink-hatch bg-hatch" /> Sin datos
              suficientes
            </span>
          </span>
          <span>{formatDateShort(selected)}</span>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="flex flex-col rounded-card border border-hairline bg-surface p-6 lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-headline-md font-semibold">Evaporación diaria — últimos {chartDays.length} días</h2>
            <span className="font-mono text-mono-table text-ink-secondary">mm/día · achurado = sin datos</span>
          </div>
          <div className="mt-4 flex-1">
            <BarChart
              ariaLabel="Evaporación diaria en mm por día"
              unit="mm"
              data={chartDays.map((d) => ({
                key: d.date,
                label: formatDateShort(d.date),
                axisLabel: formatDayMonth(d.date),
                value: d.evaporationMm,
                state: d.status === "evaluated" ? "ok" : "missing",
                detail: dayDetail(d),
              }))}
            />
          </div>
          <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-hairline pt-3 font-mono text-body-sm text-ink-secondary">
            <span>
              Acumulado {formatMonthName(selected)}:{" "}
              {month?.coverageOk ? (
                <span className="font-medium text-ink">{formatNumber(month.volumePublishedM3)} m³</span>
              ) : (
                <span className="text-copper">cobertura insuficiente ({formatNumber(month?.coveragePct, 1)} %)</span>
              )}
            </span>
            <span>
              Promedio del período: <span className="font-medium text-ink">{formatNumber(periodMean, 1)} mm/día</span>
            </span>
          </div>
        </section>
        <SentinelCard scene={latestScene} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <VariablesTable day={day} model={model} />
        <RunsList runs={runs} />
      </div>
    </div>
  );
}

function PanelSkeleton() {
  const block = "animate-pulse rounded-card border border-hairline bg-surface";
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando panel">
      <div className="h-16 border-b border-hairline" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${block} h-40`} />
        ))}
      </div>
      <div className={`${block} h-28`} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={`${block} h-80 lg:col-span-2`} />
        <div className={`${block} h-80`} />
      </div>
    </div>
  );
}
