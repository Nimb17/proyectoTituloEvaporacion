import { getScenes } from "@/lib/data/satellite";

// Metadata of every stored Sentinel-2 scene, as JSON (RF-11 traceability).
export async function GET() {
  const scenes = await getScenes();
  return Response.json(
    {
      description:
        "Escenas Sentinel-2 L2A semanales del Embalse Santa Juana. Referencia visual: no intervienen en el cálculo de evaporación.",
      source: "Copernicus Sentinel-2 L2A vía Microsoft Planetary Computer",
      attribution: "Contiene datos modificados de Copernicus Sentinel (2025–2026)",
      cloud_rule: "Nubosidad sobre el contorno del embalse (SCL 3, 8, 9, 10) <= 20 % y cobertura del embalse >= 90 %",
      scenes,
    },
    {
      headers: {
        "Content-Disposition": 'attachment; filename="escenas-sentinel2-santa-juana.json"',
        "Cache-Control": "no-store",
      },
    },
  );
}
