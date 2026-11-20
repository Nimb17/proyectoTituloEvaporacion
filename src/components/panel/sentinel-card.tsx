import { ArrowRight, Satellite } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Scene } from "@/lib/data/satellite";
import { formatDateShort, formatNumber } from "@/lib/format";

/** Latest usable Sentinel-2 scene (RF-11). Visual reference only. */
export function SentinelCard({ scene }: { scene: Scene | null }) {
  return (
    <section className="flex flex-col rounded-card border border-hairline bg-surface p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-headline-md font-semibold">Última escena Sentinel-2</h2>
        <Satellite className="size-5 text-ink-secondary" aria-hidden />
      </div>
      {scene?.imageUrl ? (
        <>
          <div className="relative mt-4 aspect-[1240/600] overflow-hidden rounded border border-hairline bg-mist">
            <Image
              src={scene.imageUrl}
              alt={`Embalse Santa Juana, Sentinel-2 del ${formatDateShort(scene.acquiredOn)}`}
              fill
              sizes="(max-width: 1024px) 100vw, 440px"
              className="object-cover"
            />
            <span className="absolute top-2 right-2 rounded bg-surface/95 px-1.5 py-0.5 font-mono text-[11px]">
              10 m/px · B04-B03-B02
            </span>
          </div>
          <div className="mt-3 flex justify-between font-mono text-mono-table">
            <span>{formatDateShort(scene.acquiredOn)}</span>
            <span className="text-ink-secondary">Nubosidad: {formatNumber(scene.cloudPct, 1)} %</span>
          </div>
        </>
      ) : (
        <div className="mt-4 flex flex-1 items-center justify-center rounded border border-dashed border-hairline bg-hatch p-6">
          <p className="rounded bg-surface px-2 py-1 font-mono text-mono-table">Sin escenas registradas</p>
        </div>
      )}
      <p className="mt-2 flex-1 text-body-sm text-ink-secondary">Referencia visual — no interviene en el cálculo</p>
      <Link
        href="/satelite"
        className="mt-3 inline-flex items-center gap-1 border-t border-hairline pt-3 text-body-sm font-medium text-huasco hover:text-huasco-deep"
      >
        Ver serie de imágenes <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
