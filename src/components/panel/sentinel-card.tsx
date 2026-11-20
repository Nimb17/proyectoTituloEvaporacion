import { ArrowRight, Satellite } from "lucide-react";
import Link from "next/link";

/** Placeholder until scenes are loaded into sentinel_scenes (RF-11). */
export function SentinelCard() {
  return (
    <section className="flex flex-col rounded-card border border-hairline bg-surface p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-headline-md font-semibold">Última escena Sentinel-2</h2>
        <Satellite className="size-5 text-ink-secondary" aria-hidden />
      </div>
      <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-2 rounded border border-dashed border-hairline bg-hatch p-6 text-center">
        <p className="rounded bg-surface px-2 py-1 font-mono text-mono-table">Sin escenas registradas</p>
      </div>
      <p className="mt-3 text-body-sm text-ink-secondary">Referencia visual — no interviene en el cálculo</p>
      <Link
        href="/satelite"
        className="mt-3 inline-flex items-center gap-1 border-t border-hairline pt-3 text-body-sm font-medium text-huasco hover:text-huasco-deep"
      >
        Ver serie de imágenes <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
