"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Panel" },
  { href: "/historico", label: "Histórico" },
  { href: "/calidad", label: "Calidad de datos" },
  { href: "/satelite", label: "Satélite" },
] as const;

export function NavTabs() {
  const pathname = usePathname();
  return (
    <nav className="order-last -mx-3 flex h-11 w-[calc(100%+1.5rem)] items-center overflow-x-auto border-t border-hairline md:order-none md:mx-0 md:h-full md:w-auto md:border-0">
      {TABS.map((tab) => {
        const active = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-full shrink-0 items-center border-b-2 px-3 text-sm font-medium transition-colors md:px-4 ${
              active
                ? "border-huasco text-huasco"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
