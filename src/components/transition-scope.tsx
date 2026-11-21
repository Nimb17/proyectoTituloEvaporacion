"use client";

import { createContext, type ReactNode, type TransitionStartFunction, use, useTransition } from "react";

// A page-wide navigation transition. Filters start it; the data area below them
// reads it and keeps the previous render on screen, dimmed, until the new one
// arrives (no skeleton flash, no layout jump).

type Scope = readonly [pending: boolean, start: TransitionStartFunction];

const ScopeContext = createContext<Scope | null>(null);

export function TransitionScope({ children }: { children: ReactNode }) {
  const scope = useTransition();
  return <ScopeContext value={scope}>{children}</ScopeContext>;
}

/** The enclosing page transition, or a local one when used outside a scope. */
export function useScopedTransition(): Scope {
  const local = useTransition();
  return use(ScopeContext) ?? local;
}

/** Dims its children while the page transition is pending. The short delay avoids a flicker on fast loads. */
export function PendingDim({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [pending] = useScopedTransition();
  return (
    <div
      aria-busy={pending || undefined}
      className={`transition-opacity ${pending ? "opacity-50 delay-150 duration-300" : "opacity-100 duration-150"} ${className}`}
    >
      {children}
    </div>
  );
}
