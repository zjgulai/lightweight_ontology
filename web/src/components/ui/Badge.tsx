import type { ReactNode } from "react";

export type BadgeTone = "pass" | "warn" | "danger" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  pass: "bg-pass-bg border-pass-border text-pass-fg",
  warn: "bg-warn-bg border-warn-border text-warn-fg",
  danger: "bg-danger-bg border-danger-border text-danger-fg",
  neutral: "bg-neutral-bg border-neutral-border text-neutral-fg",
};

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = "neutral", children, className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2.5 py-1 text-xs font-medium leading-none ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
