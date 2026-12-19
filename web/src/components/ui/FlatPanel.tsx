import type { ReactNode } from "react";

interface FlatPanelProps {
  children: ReactNode;
  className?: string;
}

export function FlatPanel({ children, className = "" }: FlatPanelProps) {
  return (
    <section className={`rounded-lg border border-outline bg-container ${className}`}>
      {children}
    </section>
  );
}
