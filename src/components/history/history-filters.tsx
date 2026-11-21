"use client";

import { CalendarDays } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useScopedTransition } from "../transition-scope";
import { type Scale, SCALE_PARAM } from "@/lib/aggregate";

const SCALES: { value: Scale; label: string }[] = [
  { value: "day", label: "Diario" },
  { value: "week", label: "Semanal" },
  { value: "month", label: "Mensual" },
];

export function HistoryFilters({
  from,
  to,
  min,
  max,
  scale,
  showMissing,
}: {
  from: string;
  to: string;
  min: string;
  max: string;
  scale: Scale;
  showMissing: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useScopedTransition();

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    next.delete("pagina");
    startTransition(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  const dateInput = (value: string, onChange: (v: string) => void, label: string, lo: string, hi: string) => (
    <input
      type="date"
      aria-label={label}
      value={value}
      min={lo}
      max={hi}
      // One calendar icon for the range: the native indicators are hidden, the picker opens on click.
      className="cursor-pointer bg-transparent outline-none [&::-webkit-calendar-picker-indicator]:hidden"
      onClick={(event) => {
        try {
          event.currentTarget.showPicker();
        } catch {
          // showPicker unavailable or blocked: typing still works.
        }
      }}
      onChange={(event) => {
        const v = event.target.value;
        if (v && v >= lo && v <= hi) onChange(v);
      }}
    />
  );

  return (
    <section
      className="flex flex-wrap items-center gap-3 rounded-card border border-hairline bg-surface p-3"
    >
      <div className="inline-flex h-9 flex-wrap items-center gap-2 rounded border border-hairline px-3 font-mono text-body-sm">
        <CalendarDays className="size-4 text-ink-secondary" aria-hidden />
        {dateInput(from, (v) => update({ desde: v }), "Desde", min, to)}
        <span className="text-ink-secondary">–</span>
        {dateInput(to, (v) => update({ hasta: v }), "Hasta", from, max)}
      </div>

      <div role="radiogroup" aria-label="Escala del gráfico de volumen" className="inline-flex h-9 rounded border border-hairline p-0.5">
        {SCALES.map((option) => {
          const checked = option.value === scale;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => update({ escala: SCALE_PARAM[option.value] })}
              className={`rounded-[3px] px-3 text-body-sm transition-colors ${
                checked ? "bg-huasco-deep font-semibold text-white" : "text-ink-secondary hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <label className="inline-flex items-center gap-2 text-body-sm">
        <input
          type="checkbox"
          checked={showMissing}
          onChange={(event) => update({ sin_datos: event.target.checked ? null : "ocultar" })}
          className="size-4 accent-huasco-deep"
        />
        Mostrar días sin datos en la tabla
      </label>

      <button
        type="button"
        onClick={() => update({ desde: null, hasta: null })}
        className="ml-auto text-body-sm font-medium text-huasco hover:text-huasco-deep"
      >
        Toda la serie
      </button>
    </section>
  );
}
