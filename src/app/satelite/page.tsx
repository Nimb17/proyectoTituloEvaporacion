import { Braces, ChevronDown, Info } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyCard } from "@/components/empty-card";
import { PageHeader } from "@/components/page-header";
import { SceneExplorer } from "@/components/satellite/scene-explorer";
import type { SceneLite } from "@/components/satellite/scene-types";
import { type DailyPoint, getDailySeries } from "@/lib/data/evaporation";
import { getScenes, isoWeek, type Scene } from "@/lib/data/satellite";
import { addDays, formatDateShort, isIsoDate } from "@/lib/format";

export const metadata: Metadata = { title: "Satélite" };

type Search = Awaited<PageProps<"/satelite">["searchParams"]>;
const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export default function SatelitePage({ searchParams }: PageProps<"/satelite">) {
  return (
    <Suspense fallback={<SatelliteSkeleton />}>
      <SatelliteContent searchParams={searchParams} />
    </Suspense>
  );
}

/** Usable scene closest to the target date. */
function closest(scenes: Scene[], target: string): Scene {
  const t = Date.parse(target);
  return scenes.reduce((best, s) =>
    Math.abs(Date.parse(s.acquiredOn) - t) <
    Math.abs(Date.parse(best.acquiredOn) - t)
      ? s
      : best,
  );
}

async function SatelliteContent({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;
  const scenes = await getScenes();
  const usable = scenes.filter((s) => s.usable && s.imageUrl);
  if (usable.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Imágenes Sentinel-2" />
        <EmptyCard title="Sin escenas">
          Las escenas aparecerán cuando se ejecute la búsqueda semanal.
        </EmptyCard>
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

  const series = await getDailySeries(
    scenes[0].acquiredOn,
    scenes.at(-1)!.acquiredOn,
  );
  const day = new Map<string, DailyPoint>(series.map((d) => [d.date, d]));
  const lite: SceneLite[] = scenes.map((scene) => {
    const d = day.get(scene.acquiredOn);
    return {
      date: scene.acquiredOn,
      weekLabel: `Sem ${isoWeek(scene.weekStart)} · ${addDays(scene.weekStart, 3).slice(2, 4)}`,
      satellite: scene.satellite,
      cloudPct: scene.cloudPct,
      usable: scene.usable && scene.imageUrl !== null,
      imageUrl: scene.imageUrl,
      reason: scene.reason,
      sunZenithDeg: scene.sunZenithDeg,
      elevationM: d?.elevationM ?? null,
      areaM2: d?.areaM2 ?? null,
    };
  });

  const orbit = sceneB.relativeOrbit
    ? `R${String(sceneB.relativeOrbit).padStart(3, "0")}`
    : "—";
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

      <section className="flex gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
        <Info className="mt-0.5 size-5 shrink-0 text-huasco" aria-hidden />
        <p className="text-body-sm">
          <span className="text-body-md">
            Referencia visual semanal (escena más despejada de cada semana). No
            interviene en el cálculo de evaporación.
          </span>{" "}
          <span className="text-ink-secondary">
            Las imágenes permiten revisar de forma cualitativa el contorno del
            espejo de agua frente a la cota registrada por la DGA. La superficie
            A(H) siempre se obtiene de la cota y la curva de la Junta, nunca de
            la imagen.
          </span>
        </p>
      </section>

      <SceneExplorer
        key={`${sceneA.acquiredOn}|${sceneB.acquiredOn}`}
        scenes={lite}
        initialA={sceneA.acquiredOn}
        initialB={sceneB.acquiredOn}
      />

      <details className="group rounded-card border border-hairline bg-surface">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-huasco-deep [&::-webkit-details-marker]:hidden">
          <span className="label-caps">
            Parámetros técnicos de captura y aviso metodológico
          </span>
          <ChevronDown
            className="size-4 text-ink-secondary transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden
          />
        </summary>
        <div className="grid grid-cols-1 gap-6 border-t border-hairline p-6 md:grid-cols-2">
          <div>
            <h2 className="label-caps">Parámetros técnicos de captura</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-body-sm">
              <dt className="text-ink-secondary">Proveedor</dt>
              <dd>Microsoft Planetary Computer (STAC + Data API)</dd>
              <dt className="text-ink-secondary">Producto</dt>
              <dd>Sentinel-2 MSI Nivel-2A (reflectancia de superficie)</dd>
              <dt className="text-ink-secondary">Tesela MGRS</dt>
              <dd className="font-mono">
                {sceneB.mgrsTile ?? "—"} · órbita relativa {orbit}
              </dd>
              <dt className="text-ink-secondary">Recuadro</dt>
              <dd className="font-mono">
                -70,655 / -28,705 — -70,545 / -28,658
              </dd>
              <dt className="text-ink-secondary">Imagen</dt>
              <dd className="font-mono">
                1240 × 600 px · UTM 19S (EPSG:32719) · WebP
              </dd>
              <dt className="text-ink-secondary">Criterio apta</dt>
              <dd>
                Nubosidad sobre el embalse ≤ 20 % (SCL 3, 8, 9, 10) y ≥ 90 % del
                embalse cubierto
              </dd>
            </dl>
          </div>
          <div>
            <h2 className="label-caps">Aviso metodológico</h2>
            <p className="mt-3 text-body-sm">
              La superficie informada en cada escena proviene de la curva
              cota–área de la batimetría de la Junta aplicada a la cota DGA del
              día, no de una segmentación de la imagen. La nubosidad se mide
              sobre el contorno del embalse, no sobre toda la tesela.
            </p>
            <p className="mt-2 text-body-sm text-ink-secondary">
              Las imágenes se publican solo para validación visual y registro
              documental del embalse.
            </p>
            <p className="mt-4 flex flex-wrap justify-between gap-2 border-t border-hairline pt-3 font-mono text-[11px] text-ink-secondary">
              <span>
                Contiene datos modificados de Copernicus Sentinel (2025–2026)
              </span>
              <span>Contorno del embalse © OpenStreetMap</span>
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}

function SatelliteSkeleton() {
  const block = "animate-pulse rounded-card border border-hairline bg-surface";
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Cargando imágenes"
    >
      <div className="h-20 border-b border-hairline" />
      <div className={`${block} h-14`} />
      <div className={`${block} h-28`} />
      <div className={`${block} aspect-[1240/760]`} />
      <div className={`${block} h-72`} />
      <div className={`${block} h-14`} />
    </div>
  );
}
