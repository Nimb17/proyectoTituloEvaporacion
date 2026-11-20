export function EmptyCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-hairline bg-surface p-6">
      <h2 className="text-headline-md font-semibold">{title}</h2>
      <p className="mt-1 text-body-sm text-ink-secondary">{children}</p>
      <div className="mt-6 h-24 rounded-card border border-dashed border-hairline bg-hatch" />
    </section>
  );
}
