// Priestley-Taylor (1972) open-water evaporation with FAO-56 net radiation.
// Pure and deterministic: the same inputs and parameters give the same result
// (RNF-08). Missing or impossible inputs make the day not evaluable with a
// reason; nothing is interpolated or replaced by zero (RF-04).

export type ModelParameters = {
  alpha: number;
  waterAlbedo: number;
  soilHeatFluxMj: number;
  latentHeatMjKg: number;
  latitudeDeg: number;
  siteAltitudeM: number;
  cloudinessFloor: boolean;
};

/** Daily inputs as stored in observations (source units). */
export type DayInputs = {
  date: string;
  solarRadiationWm2: number | null;
  airTempMin: number | null;
  airTempMax: number | null;
  airTempMean: number | null;
  relativeHumidityMin: number | null;
  relativeHumidityMax: number | null;
  airPressureMb: number | null;
};

export type NetRadiation = {
  raMj: number;
  rsoMj: number;
  rsMj: number;
  rnsMj: number;
  rnlMj: number;
  rnMj: number;
  eaKpa: number;
};

export type EvaporationResult =
  | { ok: true; evaporationMm: number; netRadiation: NetRadiation }
  | { ok: false; reason: string };

const SIGMA = 4.903e-9; // MJ K^-4 m^-2 day^-1
const KELVIN = 273.16;
const W_M2_TO_MJ_M2_DAY = 0.0864;
const MB_TO_KPA = 0.1;

const RANGES: [keyof DayInputs, string, number, number][] = [
  ["solarRadiationWm2", "radiación solar", 0, 1500],
  ["airTempMin", "temperatura mínima", -60, 60],
  ["airTempMax", "temperatura máxima", -60, 60],
  ["airTempMean", "temperatura media", -60, 60],
  ["relativeHumidityMin", "humedad mínima", 0, 100],
  ["relativeHumidityMax", "humedad máxima", 0, 100],
  ["airPressureMb", "presión", 500, 1100],
];

/** FAO-56 eq. 11 */
export function saturationVapourPressure(tC: number): number {
  return 0.6108 * Math.exp((17.27 * tC) / (tC + 237.3));
}

/** FAO-56 eq. 13 */
export function slopeVapourPressure(tC: number): number {
  return (4098 * saturationVapourPressure(tC)) / (tC + 237.3) ** 2;
}

/** FAO-56 eq. 8 */
export function psychrometricConstant(pressureKpa: number): number {
  return 0.000665 * pressureKpa;
}

export function dayOfYear(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86_400_000);
}

/** FAO-56 eq. 21-25: extraterrestrial radiation, MJ/m2/day. */
export function extraterrestrialRadiation(latitudeDeg: number, date: string): number {
  const j = dayOfYear(date);
  const dr = 1 + 0.033 * Math.cos((2 * Math.PI * j) / 365);
  const declination = 0.409 * Math.sin((2 * Math.PI * j) / 365 - 1.39);
  const phi = (latitudeDeg * Math.PI) / 180;
  const ws = Math.acos(Math.min(1, Math.max(-1, -Math.tan(phi) * Math.tan(declination))));
  return ((24 * 60) / Math.PI) * 0.082 * dr *
    (ws * Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.sin(ws));
}

function missingReason(day: DayInputs): string | null {
  if (day.solarRadiationWm2 === null) return "Falta radiación solar";
  if (day.airTempMin === null || day.airTempMax === null || day.airTempMean === null) {
    return "Falta temperatura del aire";
  }
  if (day.relativeHumidityMin === null || day.relativeHumidityMax === null) return "Falta humedad relativa";
  if (day.airPressureMb === null) return "Falta presión atmosférica";
  return null;
}

function rangeReason(day: DayInputs): string | null {
  for (const [key, label, min, max] of RANGES) {
    const value = day[key] as number;
    if (!Number.isFinite(value) || value < min || value > max) {
      return `Valor fuera de rango físico: ${label} = ${value}`;
    }
  }
  if ((day.airTempMin as number) > (day.airTempMax as number)) return "Temperatura mínima mayor que la máxima";
  if ((day.relativeHumidityMin as number) > (day.relativeHumidityMax as number)) {
    return "Humedad mínima mayor que la máxima";
  }
  return null;
}

/** FAO-56 net radiation over water (eq. 17, 37, 38, 39). Inputs must be complete. */
export function netRadiation(day: DayInputs, p: ModelParameters): NetRadiation {
  const tMin = day.airTempMin as number;
  const tMax = day.airTempMax as number;
  const rsMj = (day.solarRadiationWm2 as number) * W_M2_TO_MJ_M2_DAY;
  const raMj = extraterrestrialRadiation(p.latitudeDeg, day.date);
  const rsoMj = (0.75 + 2e-5 * p.siteAltitudeM) * raMj;
  const rnsMj = (1 - p.waterAlbedo) * rsMj;
  const eaKpa = (saturationVapourPressure(tMin) * ((day.relativeHumidityMax as number) / 100) +
    saturationVapourPressure(tMax) * ((day.relativeHumidityMin as number) / 100)) / 2;
  const ratio = rsoMj > 0 ? Math.min(1, rsMj / rsoMj) : 0;
  const cloudiness = 1.35 * ratio - 0.35;
  const factor = p.cloudinessFloor && cloudiness < 0 ? 0 : cloudiness;
  const rnlMj = SIGMA * (((tMax + KELVIN) ** 4 + (tMin + KELVIN) ** 4) / 2) *
    (0.34 - 0.14 * Math.sqrt(Math.max(eaKpa, 0))) * factor;
  return { raMj, rsoMj, rsMj, rnsMj, rnlMj, rnMj: rnsMj - rnlMj, eaKpa };
}

/** E = alpha * Δ/(Δ+γ) * (Rn - G) / λ, in mm/day. */
export function priestleyTaylor(day: DayInputs, p: ModelParameters): EvaporationResult {
  const reason = missingReason(day) ?? rangeReason(day);
  if (reason) return { ok: false, reason };
  const rn = netRadiation(day, p);
  const delta = slopeVapourPressure(day.airTempMean as number);
  const gamma = psychrometricConstant((day.airPressureMb as number) * MB_TO_KPA);
  const evaporationMm = (p.alpha * (delta / (delta + gamma)) * (rn.rnMj - p.soilHeatFluxMj)) / p.latentHeatMjKg;
  if (!Number.isFinite(evaporationMm)) return { ok: false, reason: "Resultado no numérico" };
  return { ok: true, evaporationMm, netRadiation: rn };
}
