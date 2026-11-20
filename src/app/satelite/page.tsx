import type { Metadata } from "next";
import { EmptyCard } from "@/components/empty-card";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Satélite" };

export default function SatelitePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Contexto geoespacial · Serie multitemporal Sentinel-2 MSI"
        title="Imágenes Sentinel-2"
        subtitle="Referencia visual semanal. No interviene en el cálculo de evaporación."
      />
      <EmptyCard title="Comparación multitemporal">
        Las escenas se leerán desde Supabase Storage.
      </EmptyCard>
    </div>
  );
}
