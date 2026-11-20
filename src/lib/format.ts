// es-CL formatting shared by every page (RNF-09: units and decimals stated).

const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTHS_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

/** "2026-11-19" -> "19 nov 2026" */
export function formatDateShort(date: string): string {
  const { year, month, day } = parts(date);
  return `${String(day).padStart(2, "0")} ${MONTHS_SHORT[month - 1]} ${year}`;
}

/** "2026-11-19" -> "19 nov" */
export function formatDayMonth(date: string): string {
  const { month, day } = parts(date);
  return `${String(day).padStart(2, "0")} ${MONTHS_SHORT[month - 1]}`;
}

/** "2026-11-19" -> "19 de noviembre de 2026" */
export function formatDateLong(date: string): string {
  const { year, month, day } = parts(date);
  return `${day} de ${MONTHS_LONG[month - 1]} de ${year}`;
}

/** "2026-11-01" -> "noviembre" */
export function formatMonthName(date: string): string {
  return MONTHS_LONG[parts(date).month - 1];
}

/** ISO instant -> "20 nov 2026 · 06:31" in Santiago time. */
export function formatInstant(iso: string): string {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Santiago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${formatDateShort(`${values.year}-${values.month}-${values.day}`)} · ${values.hour}:${values.minute}`;
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}
