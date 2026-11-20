// How a not-evaluable reason maps to the variable and source behind it.
// Pure and dependency-free (tested with node:test).

export type ReasonSource = { variable: string; source: string; stationCode: string | null };

const METEO = "03820004-6";
const LEVEL = "03820005-4";

export function sourceOfReason(reason: string): ReasonSource {
  const r = reason.toLowerCase();
  // Quality-control reasons name a variable too, so they are checked first.
  if (r.includes("rango físico") || r.includes("mayor que la máxima")) {
    return { variable: "Control de calidad", source: "Validación de rangos", stationCode: null };
  }
  if (r.includes("radiación")) return { variable: "Radiación solar", source: `DGA ${METEO}`, stationCode: METEO };
  if (r.includes("temperatura")) return { variable: "Temperatura del aire", source: `DGA ${METEO}`, stationCode: METEO };
  if (r.includes("humedad")) return { variable: "Humedad relativa", source: `DGA ${METEO}`, stationCode: METEO };
  if (r.includes("presión")) return { variable: "Presión atmosférica", source: `DGA ${METEO}`, stationCode: METEO };
  if (r.includes("fuera de la curva")) return { variable: "Cota fuera de A(H)", source: "Curva JVRH", stationCode: LEVEL };
  if (r.includes("cota")) return { variable: "Cota del embalse", source: `DGA ${LEVEL}`, stationCode: LEVEL };
  return { variable: "Cálculo diario", source: "Cadena de procesamiento", stationCode: null };
}

/**
 * Sequential teal ramp of the coverage matrix, light -> dark. Validated with the
 * dataviz ordinal checks (monotone lightness, visible step gaps, light end >= 2:1
 * on white). Lives here, not in the client component, so server code can read it.
 */
export const RAMP = ["#72bdc8", "#3f9ba6", "#16737e", "#00454d"] as const;

/** Sequential step (0-3) of the coverage matrix for an evaluated day, by mm/day. */
export const MM_STEPS = [2, 4, 6] as const;

export function evaporationStep(mm: number): 0 | 1 | 2 | 3 {
  if (mm < MM_STEPS[0]) return 0;
  if (mm < MM_STEPS[1]) return 1;
  if (mm < MM_STEPS[2]) return 2;
  return 3;
}
