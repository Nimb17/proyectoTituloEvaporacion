// Civil-day helpers for America/Santiago. Dates are "YYYY-MM-DD" strings.

const TIME_ZONE = "America/Santiago";
/** DGASAT publishes a day's synoptic values shortly after midnight. */
const PUBLICATION_MARGIN_HOURS = 2;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function santiagoDate(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function daysBetweenInclusive(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
}

export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Last civil day that is complete at the source (the current day never is). */
export function lastClosedDay(now: Date): string {
  const shifted = new Date(now.getTime() - PUBLICATION_MARGIN_HOURS * 3_600_000);
  return addDays(santiagoDate(shifted), -1);
}
