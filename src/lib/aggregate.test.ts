import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregate, coverageState, cumulative, type SeriesDay, weekStart } from "./aggregate.ts";

const day = (date: string, mm: number | null): SeriesDay => ({
  date,
  status: mm === null ? "not_evaluable" : "evaluated",
  evaporationMm: mm,
  volumeM3: mm === null ? null : mm * 1000,
});

function range(from: string, days: number, missing: Set<number> = new Set()): SeriesDay[] {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return day(d.toISOString().slice(0, 10), missing.has(i) ? null : 5);
  });
}

test("coverageState applies the 90 % rule", () => {
  assert.equal(coverageState(27, 30), "ok");
  assert.equal(coverageState(26, 30), "partial");
  assert.equal(coverageState(0, 30), "missing");
});

test("weekStart returns the Monday of the ISO week", () => {
  assert.equal(weekStart("2026-11-19"), "2026-11-16"); // Thursday
  assert.equal(weekStart("2026-11-16"), "2026-11-16"); // Monday
  assert.equal(weekStart("2026-11-22"), "2026-11-16"); // Sunday
});

test("monthly buckets sum only evaluated days and flag partial months", () => {
  const series = [...range("2026-03-01", 31, new Set([17, 18, 19, 20])), ...range("2026-04-01", 30)];
  const [march, april] = aggregate(series, "month");
  assert.deepEqual([march.key, march.days, march.evaluatedDays, march.state], ["2026-03-01", 31, 27, "partial"]);
  assert.equal(march.volumeM3, 27 * 5000);
  assert.deepEqual([april.days, april.evaluatedDays, april.state], [30, 30, "ok"]);
});

test("a missing day is never counted as zero evaporation", () => {
  const [bucket] = aggregate([day("2026-10-01", null), day("2026-10-02", null)], "month");
  assert.equal(bucket.state, "missing");
  assert.equal(bucket.evaluatedDays, 0);
});

test("cumulative stays flat across gaps", () => {
  const points = cumulative([day("2026-01-01", 2), day("2026-01-02", null), day("2026-01-03", 3)]);
  assert.deepEqual(points.map((p) => p.cumulativeMm), [2, 2, 5]);
  assert.deepEqual(points.map((p) => p.evaluated), [true, false, true]);
});

test("scaleFromParam maps URL values and defaults to month", async () => {
  const { scaleFromParam } = await import("./aggregate.ts");
  assert.equal(scaleFromParam("semanal"), "week");
  assert.equal(scaleFromParam("diario"), "day");
  assert.equal(scaleFromParam("mensual"), "month");
  assert.equal(scaleFromParam("x"), "month");
  assert.equal(scaleFromParam(undefined), "month");
});
