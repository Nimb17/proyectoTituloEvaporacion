import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BarChart, type BarDatum } from "@/components/charts/bar-chart";
import { CumulativeChart } from "@/components/charts/cumulative-chart";
import { EmptyCard } from "@/components/empty-card";
import { DailyTable } from "@/components/history/daily-table";
import { HistoryFilters } from "@/components/history/history-filters";
import { PendingDim, TransitionScope } from "@/components/transition-scope";
import { PageHeader } from "@/components/page-header";
import { CoverageStrip } from "@/components/panel/coverage-strip";
import {
  aggregate,
  type Bucket,
  coverageState,
  cumulative,
  MIN_COVERAGE,
  type Scale,
  scaleFromParam,
} from "@/lib/aggregate";
import { getCurrentModel, getDailySeries, getSeriesBounds } from "@/lib/data/evaporation";
import { formatDateShort, formatDayMonth, formatNumber, isIsoDate } from "@/lib/format";

export const metadata: Metadata = { title: "Histórico" };

const PAGE_SIZE = 15;
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

type Search = Awaited<PageProps<"/historico">["searchParams"]>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default function HistoricoPage({ searchParams }: PageProps<"/historico">) {
  return (
    <Suspense fallback={<HistorySkeleton />}>
      <HistoryContent searchParams={searchParams} />
    </Suspense>
  );
}

function bucketLabels(bucket: Bucket, scale: Scale): { label: string; axis: string } {
  if (scale === "month") {
    const [year, month] = bucket.key.split("-").map(Number);
    return { label: `${MONTHS[month - 1]} ${year}`, axis: `${MONTHS[month - 1]} ${String(year).slice(2)}` };
  }
  if (scale === "week") {
    return {
      label: `Semana ${formatDateShort(bucket.from)} – ${formatDateShort(bucket.to)}`,
      axis: formatDayMonth(bucket.from),
    };
  }
  return { label: formatDateShort(bucket.key), axis: formatDayMonth(bucket.key) };
}

function bucketDetail(bucket: Bucket, scale: Scale): string {
  if (scale === "day") return bucket.state === "missing" ? "Sin datos suficientes" : `${formatNumber(bucket.volumeM3)} m³`;
  const coverage = `${bucket.evaluatedDays}/${bucket.days} días`;
  if (bucket.state === "ok") return `${formatNumber(bucket.volumeM3)} m³ · ${coverage}`;
  if (bucket.state === "partial") {
    return `suma parcial ${formatNumber(bucket.volumeM3)} m³ · ${coverage} (< 90 %, no publicado)`;
  }
  return `sin datos · ${coverage}`;
}

async function HistoryContent({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const bounds = await getSeriesBounds();
  if (!bounds) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Histórico de evaporación" />
        <EmptyCard title="Sin datos">La serie aparecerá cuando se ejecute el primer cálculo diario.</EmptyCard>
      </div>
    );
  }

  const clamp = (value: string | undefined, fallback: string) =>
    isIsoDate(value) && value >= bounds.first && value <= bounds.last ? value : fallback;
  let from = clamp(first(params.desde), bounds.first);
  let to = clamp(first(params.hasta), bounds.last);
  if (from > to) [from, to] = [to, from];
  const scale = scaleFromParam(first(params.escala));
  const showMissing = first(params.sin_datos) !== "ocultar";

  const [series, model] = await Promise.all([getDailySeries(from, to), getCurrentModel()]);
  const evaluatedDays = series.filter((d) => d.status === "evaluated").length;
  const rangeState = coverageState(evaluatedDays, series.length);
  const totalVolume = series.reduce((sum, d) => sum + (d.status === "evaluated" ? d.volumeM3 ?? 0 : 0), 0);
  const totalMm = series.reduce((sum, d) => sum + (d.status === "evaluated" ? d.evaporationMm ?? 0 : 0), 0);

  const buckets = aggregate(series, scale);
  const bars: BarDatum[] = buckets.map((b) => {
    const { label, axis } = bucketLabels(b, scale);
    return {
      key: b.key,
      label,
      axisLabel: axis,
      value: b.state === "missing" ? null : b.volumeM3,
      state: b.state,
      detail: bucketDetail(b, scale),
    };
  });

  const tableRows = [...series].reverse().filter((d) => showMissing || d.status === "evaluated");
  const pageCount = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE));
  const requested = Number(first(params.pagina));
  const page = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, pageCount) : 1;
  const pageRows = tableRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const query = (changes: Record<string, string>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      const v = first(value);
      if (v !== undefined) next.set(key, v);
    }
    for (const [key, value] of Object.entries(changes)) next.set(key, value);
    return `/historico?${next.toString()}`;
  };

  const scaleTitle = { day: "diaria", week: "semanal", month: "mensual" }[scale];

  return (
    <TransitionScope>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Embalse Santa Juana · Serie histórica"
          title="Histórico de evaporación"
          subtitle={`Serie diaria desde ${formatDateShort(bounds.first)} · Priestley-Taylor α = ${formatNumber(model.alpha, 2)} (${model.id})`}
          actions={
            <a
              href={`/api/exportar?desde=${from}&hasta=${to}`}
              className="inline-flex h-9 items-center gap-2 rounded border border-hairline bg-surface px-3 text-body-sm font-semibold transition-colors hover:bg-mist"
            >
              <Download className="size-4 text-ink-secondary" aria-hidden />
              Exportar CSV
            </a>
          }
        />

        <HistoryFilters
          from={from}
          to={to}
          min={bounds.first}
          max={bounds.last}
          scale={scale}
          showMissing={showMissing}
        />

        <PendingDim className="flex flex-col gap-6">

          <section className="rounded-card border border-hairline bg-surface p-4 md:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="label-caps">
                Cobertura de la serie · {formatDateShort(from)} – {formatDateShort(to)}
              </span>
              <span className="font-mono text-mono-table">
                {evaluatedDays} de {series.length} días evaluados · {series.length - evaluatedDays} sin datos suficientes (
                {formatNumber((100 * evaluatedDays) / series.length, 1)} %)
              </span>
            </div>
            <CoverageStrip
              days={series.map((d) => ({
                date: d.date,
                label: formatDateShort(d.date),
                evaluated: d.status === "evaluated",
                detail:
                  d.status === "evaluated"
                    ? `${formatNumber(d.evaporationMm, 2)} mm · ${formatNumber(d.volumeM3)} m³`
                    : (d.reason ?? "Sin datos suficientes"),
              }))}
            />
            <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-mono-table text-ink-secondary">
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-[2px] bg-huasco" /> Evaluado ({evaluatedDays} d)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-[2px] border border-ink-hatch bg-hatch" /> Sin datos
                suficientes ({series.length - evaluatedDays} d)
              </span>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <section className="flex flex-col rounded-card border border-hairline bg-surface p-6">
              <p className="label-caps">Pérdida volumétrica</p>
              <h2 className="mt-1 text-headline-md font-semibold">Volumen evaporado, escala {scaleTitle} (m³)</h2>
              <p className="mt-1 text-body-sm text-ink-secondary">
                Suma de V = E/1000 × A(H) de los días evaluados. Un período con menos de 90 % de días evaluados se
                muestra como suma parcial y no se publica como total.
              </p>
              <div className="mt-4 flex-1">
                <BarChart ariaLabel={`Volumen evaporado por período (${scaleTitle})`} unit="m³" decimals={0} data={bars} />
              </div>
              <div className="mt-2 flex flex-wrap gap-4 font-mono text-mono-table text-ink-secondary">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-3 rounded-[2px] bg-huasco" /> Cobertura ≥ 90 %
                </span>
                {scale !== "day" ? (
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block size-3 rounded-[2px] border border-dashed border-copper bg-hatch" /> Suma
                    parcial (*), cobertura &lt; 90 %
                  </span>
                ) : null}
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-3 rounded-[2px] bg-hatch" /> Sin datos
                </span>
              </div>
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-hairline pt-3">
                <span className="text-body-sm text-ink-secondary">Volumen total del período:</span>
                {rangeState === "ok" ? (
                  <span className="font-mono text-headline-lg font-medium">
                    {formatNumber(totalVolume)} <span className="text-body-lg text-ink-secondary">m³</span>
                  </span>
                ) : (
                  <span className="font-mono text-body-sm text-copper">
                    cobertura insuficiente ({formatNumber((100 * evaluatedDays) / series.length, 1)} % &lt;{" "}
                    {MIN_COVERAGE * 100} %)
                  </span>
                )}
              </div>
            </section>

            <section className="flex flex-col rounded-card border border-hairline bg-surface p-6">
              <p className="label-caps">Curva acumulada</p>
              <h2 className="mt-1 text-headline-md font-semibold">Evaporación acumulada del período (mm)</h2>
              <p className="mt-1 text-body-sm text-ink-secondary">
                Solo suman los días evaluados. Los tramos sin datos se dibujan planos y punteados.
              </p>
              <div className="mt-4 flex-1">
                <CumulativeChart
                  unit="mm"
                  data={cumulative(series).map((p) => ({
                    date: p.date,
                    label: formatDateShort(p.date),
                    axisLabel: formatDayMonth(p.date),
                    value: p.cumulativeMm,
                    evaluated: p.evaluated,
                  }))}
                />
              </div>
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-hairline pt-3 text-body-sm">
                <span className="text-ink-secondary">
                  Acumulado de {evaluatedDays} días evaluados:{" "}
                  <span className="font-mono font-medium text-ink">{formatNumber(totalMm, 1)} mm</span>
                </span>
                <span className="font-mono text-mono-table text-ink-secondary">
                  Comparación de temporadas: requiere ≥ 2 temporadas de datos
                </span>
              </div>
            </section>
          </div>

          <DailyTable
            rows={pageRows}
            total={tableRows.length}
            page={page}
            pageCount={pageCount}
            pageHref={(p) => query({ pagina: String(p) })}
          />
        </PendingDim>
      </div>
    </TransitionScope>
  );
}

function HistorySkeleton() {
  const block = "animate-pulse rounded-card border border-hairline bg-surface";
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando histórico">
      <div className="h-20 border-b border-hairline" />
      <div className={`${block} h-14`} />
      <div className={`${block} h-28`} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className={`${block} h-96`} />
        <div className={`${block} h-96`} />
      </div>
      <div className={`${block} h-96`} />
    </div>
  );
}
