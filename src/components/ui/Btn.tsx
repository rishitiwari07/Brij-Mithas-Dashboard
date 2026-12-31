"use client";

import type { LucideIcon } from "lucide-react";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "soft" | "ghost" | "outline" | "danger" | "success";

/* Every button is a FULL PILL (9999px) — the reference's control language. */
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(109,40,217,0.7)] hover:bg-branddark hover:shadow-[0_8px_20px_-8px_rgba(109,40,217,0.75)]",
  soft: "bg-surface3 text-ink2 hover:bg-line/60 hover:text-ink",
  ghost: "text-ink2 hover:bg-surface3 hover:text-ink",
  outline: "border border-line bg-glass text-ink hover:border-line2 hover:bg-surface3",
  danger: "bg-danger text-white hover:brightness-95",
  success: "bg-success text-white hover:brightness-95",
};

export interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: LucideIcon;
  loading?: boolean;
}

export function Btn({
  variant = "primary",
  size = "md",
  icon: Icon,
  loading,
  className,
  children,
  disabled,
  ...rest
}: BtnProps) {
  return (
    <button
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold transition-all duration-150 outline-none focus-visible:ring-4 focus-visible:ring-coral/25 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        size === "sm" ? "h-8 px-3.5 text-[13px]" : "h-10 px-4 text-sm",
        VARIANTS[variant],
        className
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? (
        <span aria-hidden="true" className="block h-3.5 w-14 rounded-full skeleton sk-shimmer" />
      ) : (
        Icon && <Icon size={size === "sm" ? 14 : 16} />
      )}
      {children}
    </button>
  );
}

export function IconBtn({
  icon: Icon,
  label,
  className,
  active,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; active?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      className={cn(
        "neo-control relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-glass text-ink2 transition-all duration-150 hover:border-line2 hover:bg-surface3 hover:text-ink focus-visible:ring-4 focus-visible:ring-coral/25 outline-none",
        active && "border-brandline bg-brandsoft text-brand",
        className
      )}
      {...rest}
    >
      <Icon size={18} />
    </button>
  );
}