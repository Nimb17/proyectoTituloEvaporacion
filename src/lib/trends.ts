// Context figures for the Panel tiles: how today compares with the recent past.
// Pure functions over a contiguous, ascending daily series (one row per civil day).

type Day = { date: string } & Record<string, unknown>;
type NumericKey<T> = { [K in keyof T]: T[K] extends number | null ? K : never }[keyof T];

export type Trend = { delta: number; direction: "up" | "down" | "flat" };

/** Minimum evaluated days in the comparison window; fewer and the mean says too little. */
export const MIN_WINDOW_DAYS = 4;

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function direction(delta: number, flatBelow: number): Trend["direction"] {
  return Math.abs(delta) < flatBelow ? "flat" : delta > 0 ? "up" : "down";
}

/**
 * Last day's value against the mean of the `window` calendar days before it.
 * Days without a value are skipped, never read as zero.
 */
export function vsTrailingMean<T extends Day>(
  series: T[],
  key: NumericKey<T>,
  window = 7,
  flatBelow = 0,
): (Trend & { mean: number }) | null {
  const last = series.at(-1);
  const current = last?.[key] as number | null | undefined;
  if (!last || current === null || current === undefined) return null;
  const from = shiftDate(last.date, -window);
  const values = series
    .filter((d) => d.date >= from && d.date < last.date)
    .map((d) => d[key] as number | null)
    .filter((v): v is number => v !== null);
  if (values.length < MIN_WINDOW_DAYS) return null;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const delta = current - mean;
  return { delta, mean, direction: direction(delta, flatBelow) };
}

/**
 * Change of the last value over `days` calendar days. When the exact start day has
 * no value, the closest earlier day within `tolerance` days is used instead.
 */
export function changeOver<T extends Day>(
  series: T[],
  key: NumericKey<T>,
  days = 30,
  flatBelow = 0,
  tolerance = 3,
): (Trend & { fromDate: string }) | null {
  const last = series.at(-1);
  const current = last?.[key] as number | null | undefined;
  if (!last || current === null || current === undefined) return null;
  const target = shiftDate(last.date, -days);
  const earliest = shiftDate(target, -tolerance);
  const start = series
    .filter((d) => d.date <= target && d.date >= earliest && d[key] !== null)
    .at(-1);
  if (!start) return null;
  const delta = current - (start[key] as number);
  return { delta, fromDate: start.date, direction: direction(delta, flatBelow) };
}
