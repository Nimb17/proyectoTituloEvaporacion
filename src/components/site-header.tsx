import { Suspense } from "react";
import { getRecentRuns } from "@/lib/data/evaporation";
import { formatInstant } from "@/lib/format";
import { NavTabs } from "./nav-tabs";

async function LastUpdate() {
  const [last] = await getRecentRuns(1);
  const instant = last?.finishedAt ?? last?.startedAt;
  const failed = last?.status === "failed";
  return (
    <>
      <span className={`inline-block size-2 rounded-full ${!last ? "bg-ink-hatch" : failed ? "bg-copper" : "bg-huasco"}`} />
      <span>{instant ? `Actualizado ${formatInstant(instant)}` : "Sin ejecuciones registradas"}</span>
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-hairline bg-surface">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 px-4 md:h-16 md:flex-nowrap md:px-10">
        <div className="flex shrink-0 flex-col justify-center py-2 md:py-0">
          <span className="text-base leading-tight font-semibold tracking-tight">
            Santa Juana · Evaporación
          </span>
          <span className="font-mono text-xs leading-tight text-ink-secondary">
            Embalse R3-07 · Cuenca del río Huasco
          </span>
        </div>
        <NavTabs />
        <div className="hidden shrink-0 items-center gap-2 font-mono text-xs text-ink-secondary lg:flex">
          <Suspense fallback={<span>…</span>}>
            <LastUpdate />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
