import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-cta text-cta-fg border border-cta hover:bg-ink-secondary",
  secondary: "bg-container text-ink-primary border border-outline-strong hover:bg-container-low",
  ghost: "bg-transparent text-ink-secondary border border-transparent hover:bg-container-low hover:text-ink-primary",
};

interface SolidButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

export function SolidButton({
  variant = "secondary",
  disabled = false,
  className = "",
  type = "button",
  children,
  ...rest
}: SolidButtonProps) {
  const styleCls = disabled
    ? "bg-disabled-bg text-disabled-fg border border-outline cursor-not-allowed"
    : VARIANT_CLASSES[variant];
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-sm font-medium transition-colors ${styleCls} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
