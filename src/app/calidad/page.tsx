import type { Metadata } from "next";
import { EmptyCard } from "@/components/empty-card";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Calidad de datos" };

export default function CalidadPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Calidad de datos"
        subtitle="Cobertura diaria, brechas detectadas y salud de las fuentes"
      />
      <EmptyCard title="Matriz diaria de cobertura">
        La matriz aparecerá cuando existan días evaluados.
      </EmptyCard>
    </div>
  );
}
