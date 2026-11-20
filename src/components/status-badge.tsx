export type BadgeTone = "evaluado" | "no_evaluable" | "medido" | "calculado" | "fijo" | "advertencia" | "fallo";

const STYLES: Record<BadgeTone, { label: string; className: string }> = {
  evaluado: { label: "Evaluado", className: "border-huasco/30 bg-huasco-tint text-huasco-deep" },
  medido: { label: "Medido", className: "border-huasco/30 bg-huasco-tint text-huasco-deep" },
  calculado: { label: "Calculado", className: "border-huasco/30 bg-surface text-huasco-deep" },
  fijo: { label: "Fijo", className: "border-hairline bg-surface text-ink-secondary" },
  no_evaluable: { label: "Sin datos suficientes", className: "border-hairline bg-hatch text-ink" },
  advertencia: { label: "Con advertencias", className: "border-copper/40 bg-copper-tint text-copper" },
  fallo: { label: "Falló", className: "border-danger/40 bg-danger-tint text-danger" },
};

export function StatusBadge({ tone, label }: { tone: BadgeTone; label?: string }) {
  const style = STYLES[tone];
  return (
    <span
      className={`inline-flex h-[22px] shrink-0 items-center rounded-full border px-2 font-mono text-label-sm font-medium whitespace-nowrap ${style.className}`}
    >
      {label ?? style.label}
    </span>
  );
}
