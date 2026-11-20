import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="flex flex-col justify-between gap-4 border-b border-hairline pb-4 md:flex-row md:items-end">
      <div>
        {eyebrow ? <p className="label-caps mb-1">{eyebrow}</p> : null}
        <h1 className="text-headline-lg font-semibold">{title}</h1>
        {subtitle ? <p className="mt-1 text-ink-secondary">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-3">{actions}</div> : null}
    </section>
  );
}
