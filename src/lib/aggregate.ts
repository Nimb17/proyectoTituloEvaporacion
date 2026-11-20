// Period aggregation of the daily series (RF-08). Pure and dependency-free so
// it runs under `node --test`.
//
// A period total is "published" only when at least 90 % of its days were
// evaluated; otherwise the sum of evaluated days is still known but flagged
// as partial and must not be presented as the period total.

export const MIN_COVERAGE = 0.9;

export type Scale = "day" | "week" | "month";

/** URL values of ?escala= for each scale. */
export const SCALE_PARAM: Record<Scale, string> = { day: "diario", week: "semanal", month: "mensual" };

export function scaleFromParam(value: string | undefined): Scale {
  const match = (Object.keys(SCALE_PARAM) as Scale[]).find((scale) => SCALE_PARAM[scale] === value);
  return match ?? "month";
}

export type SeriesDay = {
  date: string;
  status: "evaluated" | "not_evaluable";
  evaporationMm: number | null;
  volumeM3: number | null;
};

export type BucketState = "ok" | "partial" | "missing";

export type Bucket = {
  key: string;
  from: string;
  to: string;
  days: number;
  evaluatedDays: number;
  coverage: number;
  evaporationMm: number;
  volumeM3: number;
  state: BucketState;
};

export function coverageState(evaluatedDays: number, days: number): BucketState {
  if (evaluatedDays === 0) return "missing";
  return evaluatedDays >= MIN_COVERAGE * days ? "ok" : "partial";
}

/** Monday of the ISO week that contains the date. */
export function weekStart(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  const offset = (value.getUTCDay() + 6) % 7;
  value.setUTCDate(value.getUTCDate() - offset);
  return value.toISOString().slice(0, 10);
}

function bucketKey(date: string, scale: Scale): string {
  if (scale === "day") return date;
  if (scale === "week") return weekStart(date);
  return `${date.slice(0, 7)}-01`;
}

/**
 * Groups consecutive days. The denominator of each bucket is the number of
 * days of the series that fall in it, so a range that starts mid-month is
 * judged on the days it actually covers.
 */
export function aggregate(series: readonly SeriesDay[], scale: Scale): Bucket[] {
  const buckets = new Map<string, Bucket>();
  for (const day of series) {
    const key = bucketKey(day.date, scale);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        from: day.date,
        to: day.date,
        days: 0,
        evaluatedDays: 0,
        coverage: 0,
        evaporationMm: 0,
        volumeM3: 0,
        state: "missing",
      };
      buckets.set(key, bucket);
    }
    bucket.to = day.date;
    bucket.days += 1;
    if (day.status === "evaluated" && day.evaporationMm !== null && day.volumeM3 !== null) {
      bucket.evaluatedDays += 1;
      bucket.evaporationMm += day.evaporationMm;
      bucket.volumeM3 += day.volumeM3;
    }
  }
  return [...buckets.values()].map((bucket) => ({
    ...bucket,
    coverage: bucket.evaluatedDays / bucket.days,
    state: coverageState(bucket.evaluatedDays, bucket.days),
  }));
}

export type CumulativePoint = { date: string; cumulativeMm: number; evaluated: boolean };

/** Running sum of evaluated days; days without data add nothing (flat). */
export function cumulative(series: readonly SeriesDay[]): CumulativePoint[] {
  let total = 0;
  return series.map((day) => {
    const evaluated = day.status === "evaluated" && day.evaporationMm !== null;
    if (evaluated) total += day.evaporationMm!;
    return { date: day.date, cumulativeMm: total, evaluated };
  });
}
