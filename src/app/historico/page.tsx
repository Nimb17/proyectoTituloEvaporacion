import type { Metadata } from "next";
import { EmptyCard } from "@/components/empty-card";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Histórico" };

export default function HistoricoPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Embalse Santa Juana · Serie histórica reconstruida"
        title="Histórico de evaporación y balance hídrico"
        subtitle="Comparación de temporadas y serie multianual integrada · Cuenca del río Huasco"
      />
      <EmptyCard title="Registros diarios de la serie">
        La tabla y los gráficos mensuales aparecerán cuando se cargue la serie.
      </EmptyCard>
    </div>
  );
}
