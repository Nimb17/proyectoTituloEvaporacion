import assert from "node:assert/strict";
import { test } from "node:test";
import { changeOver, vsTrailingMean } from "./trends.ts";

type Row = { date: string; mm: number | null; level: number | null };

function series(values: (number | null)[], levels?: (number | null)[]): Row[] {
  return values.map((mm, i) => {
    const d = new Date("2026-10-01T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + i);
    return { date: d.toISOString().slice(0, 10), mm, level: levels?.[i] ?? null };
  });
}

test("compares the last day with the mean of the previous seven", () => {
  const t = vsTrailingMean(series([9, 6, 6, 6, 6, 6, 6, 6, 3]), "mm");
  assert.ok(t);
  assert.equal(t.mean, 6); // the 9 is eight days back, outside the window
  assert.equal(t.delta, -3);
  assert.equal(t.direction, "down");
});

test("skips missing days and refuses a thin window", () => {
  const sparse = series([5, null, null, null, null, 5, 5, 5, 6]);
  assert.equal(vsTrailingMean(sparse, "mm"), null); // only 3 evaluated days in the window
  const ok = series([5, null, 5, null, 5, 5, 5, 5, 6]);
  assert.equal(vsTrailingMean(ok, "mm")?.mean, 5);
});

test("no trend when the selected day has no value", () => {
  assert.equal(vsTrailingMean(series([5, 5, 5, 5, 5, 5, 5, 5, null]), "mm"), null);
});

test("level change over 30 days falls back to the closest earlier reading", () => {
  const levels: (number | null)[] = Array.from({ length: 32 }, (_, i) => 640 + i * 0.1);
  levels[1] = null; // exact start day (31 - 30) missing
  const t = changeOver(series(levels.map(() => 1), levels), "level", 30);
  assert.ok(t);
  assert.equal(t.fromDate, "2026-10-01");
  assert.ok(Math.abs(t.delta - 3.1) < 1e-9);
  assert.equal(t.direction, "up");
});

test("flat threshold", () => {
  const t = changeOver(series([1, 1], [640, 640.001]), "level", 1, 0.005);
  assert.equal(t?.direction, "flat");
});
