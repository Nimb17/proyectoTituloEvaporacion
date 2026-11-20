// A(H) by linear interpolation between area_curve nodes, mirroring the SQL
// function public.area_at(). Null outside the curve: never extrapolated (RF-06).

export type CurveNode = { elevationM: number; areaM2: number };

export function areaAt(nodes: readonly CurveNode[], elevationM: number): number | null {
  if (nodes.length === 0 || !Number.isFinite(elevationM)) return null;
  if (elevationM < nodes[0].elevationM || elevationM > nodes[nodes.length - 1].elevationM) return null;
  let lo = 0;
  let hi = nodes.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (nodes[mid].elevationM <= elevationM) lo = mid;
    else hi = mid;
  }
  const a = nodes[lo];
  const b = nodes[hi];
  if (elevationM === a.elevationM || b.elevationM === a.elevationM) return a.areaM2;
  if (elevationM === b.elevationM) return b.areaM2;
  return a.areaM2 + ((b.areaM2 - a.areaM2) * (elevationM - a.elevationM)) / (b.elevationM - a.elevationM);
}
