import { Info } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t border-hairline bg-mist">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 md:px-10">
        <p className="flex items-center gap-2 text-body-sm text-ink-secondary">
          <Info className="size-4 shrink-0 text-copper" aria-hidden />
          Estimaciones experimentales, no oficiales. No aptas por sí solas para la operación del
          embalse.
        </p>
        <span className="hidden shrink-0 font-mono text-xs text-ink-secondary sm:inline">
          JVRH · DGA RED R3
        </span>
      </div>
    </footer>
  );
}
