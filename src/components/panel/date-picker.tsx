"use client";

import { CalendarDays } from "lucide-react";
import { useRouter } from "next/navigation";
import { useScopedTransition } from "../transition-scope";

/** Native date input that navigates to ?fecha=YYYY-MM-DD. */
export function DatePicker({ value, min, max }: { value: string; min: string; max: string }) {
  const router = useRouter();
  const [pending, startTransition] = useScopedTransition();
  return (
    <label
      className={`inline-flex h-9 items-center gap-2 rounded border border-hairline bg-surface px-3 font-mono text-body-sm transition-colors hover:bg-mist ${
        pending ? "opacity-60" : ""
      }`}
    >
      <CalendarDays className="size-4 text-ink-secondary" aria-hidden />
      <span className="sr-only">Fecha de la estimación</span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        // One calendar icon: ours. The native indicator is hidden and the picker opens on click.
        className="cursor-pointer bg-transparent outline-none [&::-webkit-calendar-picker-indicator]:hidden"
        onClick={(event) => {
          try {
            event.currentTarget.showPicker();
          } catch {
            // showPicker is unavailable or blocked (e.g. cross-origin frame): typing still works.
          }
        }}
        onChange={(event) => {
          const next = event.target.value;
          if (next && next >= min && next <= max) {
            startTransition(() => router.push(`/?fecha=${next}`, { scroll: false }));
          }
        }}
      />
    </label>
  );
}
