// What each station contributes and how DGASAT statistics map to observations.

export type Statistic = "min" | "max" | "mean";
export type VariableOutput = { statistic: Statistic; variable: string; unit: string };
export type ParameterSpec = {
  id: number;
  /** Unit as DGASAT labels it; checked before ingesting (RF-03). */
  sourceUnit: string;
  outputs: VariableOutput[];
};
export type StationSpec = {
  key: "meteo" | "elevation";
  dgaCode: string;
  task: "ingest_meteo" | "ingest_elevation";
  parameters: ParameterSpec[];
};

export const STATIONS: Record<StationSpec["key"], StationSpec> = {
  meteo: {
    key: "meteo",
    dgaCode: "03820004-6",
    task: "ingest_meteo",
    parameters: [
      {
        id: 5, // Temp.del Aire
        sourceUnit: "ºC",
        outputs: [
          { statistic: "min", variable: "air_temp_min", unit: "°C" },
          { statistic: "max", variable: "air_temp_max", unit: "°C" },
          { statistic: "mean", variable: "air_temp_mean", unit: "°C" },
        ],
      },
      {
        id: 7, // Humedad
        sourceUnit: "%",
        outputs: [
          { statistic: "min", variable: "relative_humidity_min", unit: "%" },
          { statistic: "max", variable: "relative_humidity_max", unit: "%" },
        ],
      },
      {
        id: 9, // Rad.Solar
        sourceUnit: "Watt/m2",
        outputs: [{ statistic: "mean", variable: "solar_radiation", unit: "W/m2" }],
      },
      {
        id: 67, // Presión Atmosférica
        sourceUnit: "mb",
        outputs: [{ statistic: "mean", variable: "air_pressure", unit: "mb" }],
      },
    ],
  },
  elevation: {
    key: "elevation",
    dgaCode: "03820005-4",
    task: "ingest_elevation",
    parameters: [
      {
        id: 29, // Nivel de Lago
        sourceUnit: "m",
        outputs: [{ statistic: "mean", variable: "reservoir_elevation", unit: "m" }],
      },
    ],
  },
};
