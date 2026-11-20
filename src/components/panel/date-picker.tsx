"use client";

import { CalendarDays } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Native date input that navigates to ?fecha=YYYY-MM-DD. */
export function DatePicker({ value, min, max }: { value: string; min: string; max: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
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
        className="bg-transparent outline-none"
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
