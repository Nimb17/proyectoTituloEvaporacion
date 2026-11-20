import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { DailyPoint } from "@/lib/data/evaporation";
import { formatDateShort, formatNumber } from "@/lib/format";
import { StatusBadge } from "../status-badge";

export function DailyTable({
  rows,
  total,
  page,
  pageCount,
  pageHref,
}: {
  rows: DailyPoint[];
  total: number;
  page: number;
  pageCount: number;
  pageHref: (page: number) => string;
}) {
  const first = total === 0 ? 0 : (page - 1) * rows.length + 1;
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((p) => p >= 1 && p <= pageCount)
    .sort((a, b) => a - b);

  return (
    <section className="overflow-hidden rounded-card border border-hairline bg-surface">
      <div className="flex flex-wrap items-end justify-between gap-2 p-5">
        <div>
          <h2 className="text-headline-md font-semibold">Registros diarios de la serie</h2>
          <p className="mt-1 text-body-sm text-ink-secondary">
            Días civiles America/Santiago · formato numérico es-CL · más reciente primero
          </p>
        </div>
        <span className="font-mono text-mono-table text-ink-secondary">Total: {formatNumber(total)} filas</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left">
          <thead className="border-y border-hairline bg-mist">
            <tr>
              {["Fecha", "Evaporación", "Superficie", "Pérdida", "Cota", "Calidad", "Modelo", ""].map((h, i) => (
                <th
                  key={h || i}
                  className={`label-caps px-5 py-2.5 font-semibold ${i >= 1 && i <= 4 ? "text-right" : ""} ${
                    i === 5 ? "text-center" : ""
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const ok = d.status === "evaluated";
              return (
                <tr key={d.date} className={`border-b border-hairline last:border-0 ${ok ? "" : "bg-mist/60"}`}>
                  <td className={`px-5 py-3 text-body-sm ${ok ? "" : "text-ink-secondary"}`}>{formatDateShort(d.date)}</td>
                  <td className="px-5 py-3 text-right font-mono text-body-sm">
                    {ok ? `${formatNumber(d.evaporationMm, 1)} mm` : "—"}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-body-sm">
                    {d.areaM2 === null ? "—" : `${formatNumber(d.areaM2 / 1e6, 2)} km²`}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-body-sm">
                    {ok ? `${formatNumber(d.volumeM3)} m³` : "—"}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-body-sm text-ink-secondary">
                    {d.elevationM === null ? "—" : `${formatNumber(d.elevationM, 2)} m`}
                  </td>
                  <td className="px-5 py-3 text-center">
                    <span title={d.reason ?? undefined}>
                      <StatusBadge tone={ok ? "evaluado" : "no_evaluable"} />
                    </span>
                    {ok ? null : (
                      <p className="mt-1 font-mono text-[11px] text-ink-secondary">{d.reason}</p>
                    )}
                  </td>
                  <td className="px-5 py-3 font-mono text-mono-table text-ink-secondary">{d.modelVersion}</td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      href={`/?fecha=${d.date}`}
                      className="inline-flex items-center gap-1 text-body-sm font-medium text-huasco hover:text-huasco-deep"
                    >
                      Ver en panel <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <nav
        aria-label="Paginación"
        className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-5 py-3"
      >
        <span className="font-mono text-mono-table text-ink-secondary">
          Mostrando {formatNumber(first)}–{formatNumber(first + rows.length - 1)} de {formatNumber(total)}
        </span>
        <div className="flex items-center gap-1">
          <PageLink href={pageHref(page - 1)} disabled={page <= 1}>
            Anterior
          </PageLink>
          {pages.map((p, i) => (
            <span key={p} className="flex items-center gap-1">
              {i > 0 && p - pages[i - 1] > 1 ? <span className="px-1 text-ink-secondary">…</span> : null}
              <PageLink href={pageHref(p)} active={p === page}>
                {p}
              </PageLink>
            </span>
          ))}
          <PageLink href={pageHref(page + 1)} disabled={page >= pageCount}>
            Siguiente
          </PageLink>
        </div>
      </nav>
    </section>
  );
}

function PageLink({
  href,
  children,
  active = false,
  disabled = false,
}: {
  href: string;
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
}) {
  const base = "inline-flex h-8 min-w-8 items-center justify-center rounded border px-2.5 text-body-sm";
  if (disabled) return <span className={`${base} border-hairline text-ink-hatch`}>{children}</span>;
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={`${base} ${
        active ? "border-huasco-deep bg-huasco-deep font-semibold text-white" : "border-hairline hover:bg-mist"
      }`}
    >
      {children}
    </Link>
  );
}
