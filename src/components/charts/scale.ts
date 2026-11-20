/** Round axis from 0: at most 5 intervals, steps of 1, 2 or 5 x 10^n. */
export function niceScale(value: number): { max: number; ticks: number[] } {
  const target = value > 0 ? value : 1;
  const magnitude = 10 ** Math.floor(Math.log10(target / 5));
  const step =
    [1, 2, 5, 10].map((m) => m * magnitude).find((s) => Math.ceil(target / s) <= 5) ?? 10 * magnitude;
  const max = Math.ceil(target / step) * step;
  const count = Math.round(max / step);
  // Round to avoid 0.30000000000000004-style ticks.
  const ticks = Array.from({ length: count + 1 }, (_, i) => Number((i * step).toPrecision(12)));
  return { max, ticks };
}
