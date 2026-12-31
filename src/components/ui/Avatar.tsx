"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// Layout effects run before paint on the client but are no-ops on the server
// (avoids the SSR useLayoutEffect warning) — used to clamp tooltip position.
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Hover/focus tooltip portaled onto <body> — the collapsed sidebar's nav is a
 * scroll container, so an absolutely-positioned tooltip inside it would be
 * clipped on the left edge. Renders directly below the anchor and clamps its
 * horizontal position to the browser viewport (layout effect, pre-paint).
 *
 * Same component as Super Admin's rail, so a collapsed RD rail behaves
 * identically (centred icons, never-clipped labels).
 */
export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);

  const show = () => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (r) setAt({ top: r.bottom + 8, left: r.left + r.width / 2 });
  };
  const hide = () => setAt(null);

  useIsoLayoutEffect(() => {
    if (!at || !tipRef.current) return;
    const w = tipRef.current.offsetWidth;
    const x = Math.min(Math.max(at.left, 8 + w / 2), window.innerWidth - w / 2 - 8);
    tipRef.current.style.left = `${x}px`;
  }, [at]);

  return (
    <span
      ref={anchorRef}
      className="relative inline-flex"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {at !== null &&
        createPortal(
          <span
            ref={tipRef}
            style={{ top: at.top, left: at.left }}
            className="pointer-events-none fixed z-[90] -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-[11.5px] font-semibold whitespace-nowrap text-white shadow-lg anim-fade"
          >
            {label}
          </span>,
          document.body,
        )}
    </span>
  );
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

interface AvatarProps {
  src?: string;
  alt?: string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZES: Record<AvatarSize, string> = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-[11px]",
  md: "h-10 w-10 text-[13px]",
  lg: "h-12 w-12 text-[15px]",
  xl: "h-16 w-16 text-[18px]",
};

export function Avatar({ src, alt, name, size = "md", className }: AvatarProps) {
  const initials = name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const seed = name
    ? [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
    : 0;
  const hue = seed % 360;
  // Light, premium identity tint: a soft pastel wash with a deeper same-hue
  // initial — no loud saturated circles.
  const bgColor = `hsl(${hue}, 72%, 95%)`;
  const fgColor = `hsl(${hue}, 55%, 32%)`;

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden font-semibold select-none",
        SIZES[size],
        className
      )}
      style={src ? undefined : { backgroundColor: bgColor, color: fgColor }}
    >
      {src ? (
        <Image
          src={src}
          alt={alt || name || "Avatar"}
          fill
          className="object-cover"
          sizes={SIZES[size].replace("h-", "").replace("w-", "") + "px"}
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
}

/**
 * Official WebWrite Services logo mark (same asset and treatment as Super
 * Admin). Rendered from the renamed asset at its natural aspect ratio (never
 * stretched or cropped) and inverted on the dark theme so it stays legible.
 */
export function BrandLogo({
  size = 34,
  className,
  chip = false,
}: {
  size?: number;
  className?: string;
  chip?: boolean;
}) {
  const img = (
    <Image
      src="/_Group/webwrite-logo.png"
      alt="WebWrite Services"
      width={515}
      height={544}
      draggable={false}
      className={cn("brand-logo-img w-auto max-w-full shrink-0 object-contain select-none", className)}
      style={{ height: size }}
    />
  );
  if (!chip) return img;
  return <span className={cn("brand-logo-chip", className)}>{img}</span>;
}