import { Braces, Info, SplitSquareHorizontal } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyCard } from "@/components/empty-card";
import { PageHeader } from "@/components/page-header";
import { SplitViewer } from "@/components/satellite/split-viewer";
import { type DailyPoint, getDailySeries } from "@/lib/data/evaporation";
import { getScenes, isoWeek, type Scene } from "@/lib/data/satellite";
import { addDays, formatDateShort, formatNumber, isIsoDate } from "@/lib/format";

export const metadata: Metadata = { title: "Satélite" };

type Search = Awaited<PageProps<"/satelite">["searchParams"]>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default function SatelitePage({ searchParams }: PageProps<"/satelite">) {
  return (
    <Suspense fallback={<SatelliteSkeleton />}>
      <SatelliteContent searchParams={searchParams} />
    </Suspense>
  );
}

const SATELLITE_NAME: Record<string, string> = { S2A: "Sentinel-2A", S2B: "Sentinel-2B", S2C: "Sentinel-2C" };

/** Usable scene closest to the target date. */
function closest(scenes: Scene[], target: string): Scene {
  const t = Date.parse(target);
  return scenes.reduce((best, s) =>
    Math.abs(Date.parse(s.acquiredOn) - t) < Math.abs(Date.parse(best.acquiredOn) - t) ? s : best,
  );
}

async function SatelliteContent({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const scenes = await getScenes();
  const usable = scenes.filter((s) => s.usable && s.imageUrl);
  if (usable.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Imágenes Sentinel-2" />
        <EmptyCard title="Sin escenas">Las escenas aparecerán cuando se ejecute la búsqueda semanal.</EmptyCard>
      </div>
    );
  }

  const byDate = (date: string | undefined) =>
    isIsoDate(date) ? usable.find((s) => s.acquiredOn === date) : undefined;
  const sceneB = byDate(first(params.b)) ?? usable.at(-1)!;
  const sceneA =
    byDate(first(params.a)) ??
    closest(
      usable.filter((s) => s.acquiredOn !== sceneB.acquiredOn),
      addDays(sceneB.acquiredOn, -365),
    ) ??
    usable[0];

  const series = await getDailySeries(scenes[0].acquiredOn, scenes.at(-1)!.acquiredOn);
  const day = new Map<string, DailyPoint>(series.map((d) => [d.date, d]));
  const dayA = day.get(sceneA.acquiredOn);
  const dayB = day.get(sceneB.acquiredOn);
  const deltaArea = dayA?.areaM2 != null && dayB?.areaM2 != null ? dayB.areaM2 - dayA.areaM2 : null;
  const deltaElevation =
    dayA?.elevationM != null && dayB?.elevationM != null ? dayB.elevationM - dayA.elevationM : null;

  const href = (a: string, b: string) => `/satelite?a=${a}&b=${b}`;
  const orbit = sceneB.relativeOrbit ? `R${String(sceneB.relativeOrbit).padStart(3, "0")}` : "—";
  const usableCount = usable.length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Contexto geoespacial · Serie multitemporal Sentinel-2 MSI"
        title="Imágenes Sentinel-2"
        subtitle={`${scenes.length} semanas revisadas desde ${formatDateShort(scenes[0].acquiredOn)} · ${usableCount} con escena apta`}
        actions={
          <>
            <span className="inline-flex h-9 items-center gap-2 rounded border border-hairline bg-surface px-3 font-mono text-mono-table">
              <span className="inline-block size-2 rounded-full bg-huasco" />
              Órbita {orbit} · Tesela {sceneB.mgrsTile ?? "—"} · MSI L2A
            </span>
            <a
              href="/api/escenas"
              className="inline-flex h-9 items-center gap-2 rounded border border-hairline bg-surface px-3 text-body-sm font-semibold hover:bg-mist"
            >
              <Braces className="size-4 text-ink-secondary" aria-hidden />
              Metadatos JSON
            </a>
          </>
        }
      />

      <section className="flex gap-3 rounded-card border border-hairline bg-surface p-4">
        <Info className="mt-0.5 size-5 shrink-0 text-huasco" aria-hidden />
        <div>
          <p className="text-body-md">
            Referencia visual semanal. Se usa la escena más despejada de cada semana. No interviene en el cálculo de
            evaporación.
          </p>
          <p className="mt-1 text-body-sm text-ink-secondary">
            Las imágenes permiten revisar de forma cualitativa el contorno del espejo de agua frente a la cota registrada
            por la DGA. La superficie A(H) siempre se obtiene de la cota y la curva de la Junta, nunca de la imagen.
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-card border border-hairline bg-surface">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
          <h2 className="flex items-center gap-2 text-headline-sm font-semibold">
            <SplitSquareHorizontal className="size-5 text-huasco" aria-hidden /> Comparación multitemporal
          </h2>
          <span className="font-mono text-mono-table text-ink-secondary">
            Color verdadero B04-B03-B02 · 10 m · UTM 19S · arrastra el divisor
          </span>
        </div>
        <SplitViewer
          left={sceneA.imageUrl!}
          right={sceneB.imageUrl!}
          leftLabel={formatDateShort(sceneA.acquiredOn)}
          rightLabel={formatDateShort(sceneB.acquiredOn)}
        />
        <div className="grid grid-cols-1 border-t border-hairline md:grid-cols-[1fr_auto_1fr]">
          <SceneFacts tag="Escena A" scene={sceneA} day={dayA} />
          <div className="flex flex-col items-center justify-center gap-1 border-y border-hairline bg-mist px-6 py-4 text-center md:border-x md:border-y-0">
            <span className="label-caps">Variación neta</span>
            <span className="font-mono text-body-md font-medium">
              {deltaArea === null
                ? "—"
                : `${deltaArea >= 0 ? "+" : "−"}${formatNumber(Math.abs(deltaArea) / 1e6, 2)} km²`}
            </span>
            <span className="font-mono text-mono-table text-ink-secondary">
              {deltaArea === null || !dayA?.areaM2
                ? ""
                : `(${deltaArea >= 0 ? "+" : "−"}${formatNumber((100 * Math.abs(deltaArea)) / dayA.areaM2, 1)} %) · `}
              cota{" "}
              {deltaElevation === null
                ? "—"
                : `${deltaElevation >= 0 ? "+" : "−"}${formatNumber(Math.abs(deltaElevation), 2)} m`}
            </span>
          </div>
          <SceneFacts tag="Escena B" scene={sceneB} day={dayB} />
        </div>
      </section>

      <section className="rounded-card border border-hairline bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-headline-md font-semibold">Historial de adquisiciones semanales</h2>
            <p className="mt-1 text-body-sm text-ink-secondary">
              Pasadas de Sentinel-2A/2B/2C sobre el embalse (revisita nominal de 5 días). Clic en una escena para
              mostrarla en B; “Usar en A” la lleva a la izquierda.
            </p>
          </div>
          <div className="flex gap-4 font-mono text-mono-table text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] bg-huasco" /> Apta ({usableCount})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] border border-ink-hatch bg-hatch" /> Sin escena apta (
              {scenes.length - usableCount})
            </span>
          </div>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {[...scenes].reverse().map((scene) => {
            const isA = scene.acquiredOn === sceneA.acquiredOn;
            const isB = scene.acquiredOn === sceneB.acquiredOn;
            const level = day.get(scene.acquiredOn)?.elevationM ?? null;
            const border = isB ? "border-huasco-deep ring-1 ring-huasco-deep" : isA ? "border-copper ring-1 ring-copper" : "border-hairline";
            const body = (
              <>
                <div className="flex items-baseline justify-between font-mono text-mono-table">
                  <span className="font-medium">
                    Sem {isoWeek(scene.weekStart)} · {addDays(scene.weekStart, 3).slice(2, 4)}
                  </span>
                  <span className="text-ink-secondary">{formatDateShort(scene.acquiredOn).slice(0, 6)}</span>
                </div>
                <div className="relative mt-2 aspect-[1240/600] overflow-hidden rounded-[3px] bg-mist">
                  {scene.imageUrl ? (
                    <Image src={scene.imageUrl} alt={`Escena ${formatDateShort(scene.acquiredOn)}`} fill sizes="220px" className="object-cover" />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center border border-dashed border-ink-hatch bg-hatch text-center">
                      <span className="rounded bg-surface px-1.5 font-mono text-[11px]">Sin escena apta</span>
                    </div>
                  )}
                </div>
                <div className="mt-2 flex justify-between font-mono text-[11px] text-ink-secondary">
                  <span>Nub. {formatNumber(scene.cloudPct, scene.cloudPct !== null && scene.cloudPct < 10 ? 1 : 0)} %</span>
                  <span>{level === null ? "—" : `${formatNumber(level, 2)} m`}</span>
                </div>
              </>
            );
            return (
              <li key={scene.acquiredOn} className={`relative rounded border p-2 ${border}`}>
                {isA || isB ? (
                  <span
                    className={`absolute -top-2 right-2 rounded px-1.5 font-mono text-[10px] font-semibold text-white ${
                      isB ? "bg-huasco-deep" : "bg-copper"
                    }`}
                  >
                    VISOR {isB ? "B" : "A"}
                  </span>
                ) : null}
                {scene.imageUrl ? (
                  <Link href={href(sceneA.acquiredOn, scene.acquiredOn)} scroll={false} className="block">
                    {body}
                  </Link>
                ) : (
                  <div title={scene.reason ?? undefined}>{body}</div>
                )}
                {scene.imageUrl && !isA ? (
                  <Link
                    href={href(scene.acquiredOn, isB ? sceneA.acquiredOn : sceneB.acquiredOn)}
                    scroll={false}
                    className="mt-1 block text-center text-[11px] font-medium text-copper hover:underline"
                  >
                    Usar en A
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-6 rounded-card border border-hairline bg-surface p-6 md:grid-cols-2">
        <div>
          <h2 className="label-caps">Parámetros técnicos de captura</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-body-sm">
            <dt className="text-ink-secondary">Proveedor</dt>
            <dd>Microsoft Planetary Computer (STAC + Data API)</dd>
            <dt className="text-ink-secondary">Producto</dt>
            <dd>Sentinel-2 MSI Nivel-2A (reflectancia de superficie)</dd>
            <dt className="text-ink-secondary">Tesela MGRS</dt>
            <dd className="font-mono">{sceneB.mgrsTile ?? "—"} · órbita relativa {orbit}</dd>
            <dt className="text-ink-secondary">Recuadro</dt>
            <dd className="font-mono">-70,655 / -28,705 — -70,545 / -28,658</dd>
            <dt className="text-ink-secondary">Imagen</dt>
            <dd className="font-mono">1240 × 600 px · UTM 19S (EPSG:32719) · WebP</dd>
            <dt className="text-ink-secondary">Criterio apta</dt>
            <dd>Nubosidad sobre el embalse ≤ 20 % (SCL 3, 8, 9, 10) y ≥ 90 % del embalse cubierto</dd>
          </dl>
        </div>
        <div>
          <h2 className="label-caps">Aviso metodológico</h2>
          <p className="mt-3 text-body-sm">
            La superficie informada en cada escena proviene de la curva cota–área de la batimetría de la Junta aplicada a
            la cota DGA del día, no de una segmentación de la imagen. La nubosidad se mide sobre el contorno del embalse,
            no sobre toda la tesela.
          </p>
          <p className="mt-2 text-body-sm text-ink-secondary">
            Las imágenes se publican solo para validación visual y registro documental del embalse.
          </p>
          <p className="mt-4 flex flex-wrap justify-between gap-2 border-t border-hairline pt-3 font-mono text-[11px] text-ink-secondary">
            <span>Contiene datos modificados de Copernicus Sentinel (2025–2026)</span>
            <span>Contorno del embalse © OpenStreetMap</span>
          </p>
        </div>
      </section>
    </div>
  );
}

function SceneFacts({ tag, scene, day }: { tag: string; scene: Scene; day: DailyPoint | undefined }) {
  return (
    <div className="p-5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="label-caps">
          {tag} · {formatDateShort(scene.acquiredOn)}
        </span>
        <span className="font-mono text-mono-table text-ink-secondary">MSI {SATELLITE_NAME[scene.satellite] ?? scene.satellite}</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        <Fact label="Nubosidad sobre el embalse" value={formatNumber(scene.cloudPct, 1)} unit="%" />
        <Fact label="Cota del día (DGA)" value={formatNumber(day?.elevationM, 2)} unit="m s.n.m." />
        <Fact
          label="Superficie A(H)"
          value={formatNumber(day?.areaM2 == null ? null : day.areaM2 / 1e6, 2)}
          unit="km²"
        />
        <Fact label="Ángulo cenital solar" value={formatNumber(scene.sunZenithDeg, 1)} unit="°" />
      </dl>
    </div>
  );
}

function Fact({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <dt className="text-body-sm text-ink-secondary">{label}</dt>
      <dd className="font-mono text-body-lg font-medium">
        {value} <span className="text-body-sm font-normal text-ink-secondary">{unit}</span>
      </dd>
    </div>
  );
}

function SatelliteSkeleton() {
  const block = "animate-pulse rounded-card border border-hairline bg-surface";
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando imágenes">
      <div className="h-20 border-b border-hairline" />
      <div className={`${block} h-20`} />
      <div className={`${block} aspect-[1240/760]`} />
      <div className={`${block} h-96`} />
    </div>
  );
}
