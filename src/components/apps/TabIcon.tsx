"use client";

import { createElement } from "react";
import * as LucideIcons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { LayoutGrid } from "lucide-react";
import {
  sanitizeSvgText,
  svgToDataUrl,
  lucideNameFromUrl,
} from "@/lib/tab-icon";

/**
 * Renders one tab icon from whatever the dashboard's `home_tabs.emoji` column
 * holds: an SVG data URL, a raw `<svg>` string, a Lucide icon URL/name, an
 * image URL, a plain emoji, or nothing (fallback). A value is never rendered
 * as raw text — a `data:image/svg+xml;base64,…` string must not leak into a
 * label, chip or checkbox.
 */
function kebabToPascal(name: string): string {
  return name
    .split(/[-_]/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
}

function resolveLucide(name: string): LucideIcon | null {
  const ns = LucideIcons as unknown as Record<string, unknown>;
  const direct = ns[name];
  if (direct && (typeof direct === "function" || typeof direct === "object")) {
    return direct as LucideIcon;
  }
  const pascal = kebabToPascal(name);
  const byPascal = ns[pascal];
  if (byPascal && (typeof byPascal === "function" || typeof byPascal === "object")) {
    return byPascal as LucideIcon;
  }
  const lower = name.toLowerCase();
  for (const key of Object.keys(ns)) {
    if (key.toLowerCase() === lower) {
      const v = ns[key];
      if (v && (typeof v === "function" || typeof v === "object")) {
        return v as LucideIcon;
      }
    }
  }
  return null;
}

function FallbackIcon({ className = "w-5 h-5" }: { className?: string }) {
  return createElement(resolveLucide("UtensilsCrossed") ?? LayoutGrid, {
    className,
  });
}

function SafeSvgImg({
  svg,
  className = "w-5 h-5",
}: {
  svg: string;
  className?: string;
}) {
  const safe = sanitizeSvgText(svg);
  if (!safe.ok) return <FallbackIcon className={className} />;
  return (
    <img
      src={svgToDataUrl(safe.value)}
      alt=""
      className={className}
      draggable={false}
    />
  );
}

function decodeSvgDataUrlValue(value: string): string | null {
  try {
    const prefixB = "data:image/svg+xml;base64,";
    if (value.startsWith(prefixB)) {
      const bin = atob(value.slice(prefixB.length).replace(/\s+/g, ""));
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder("utf-8").decode(bytes);
    }
    const match = value.match(/^data:image\/svg\+xml(?:;[^,]*)?,(.*)$/i);
    if (match) return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return null;
}

export function TabIcon({
  value,
  className = "w-5 h-5",
}: {
  value: string;
  className?: string;
}) {
  if (!value) return <FallbackIcon className={className} />;

  if (value.startsWith("data:image/svg+xml")) {
    const svg = decodeSvgDataUrlValue(value);
    if (svg) return <SafeSvgImg svg={svg} className={className} />;
    return <FallbackIcon className={className} />;
  }

  if (/^(?:<\?xml\b[^>]*\?>\s*)?<svg[\s>]/i.test(value)) {
    return <SafeSvgImg svg={value} className={className} />;
  }

  if (/^https?:\/\//i.test(value)) {
    const lucideName = lucideNameFromUrl(value);
    if (lucideName) {
      const Icon = resolveLucide(lucideName) ?? resolveLucide(kebabToPascal(lucideName));
      if (Icon) return createElement(Icon, { className });
    }
    return (
      <img
        src={value}
        alt=""
        className={className}
        draggable={false}
        referrerPolicy="no-referrer"
      />
    );
  }

  const asLucide = resolveLucide(value);
  if (asLucide && /^[A-Z]/.test(value)) {
    return createElement(asLucide, { className });
  }

  if (value.startsWith("icon:")) {
    return <FallbackIcon className={className} />;
  }

  if (/^\s*fi[\s-]/i.test(value) || value.includes("fi-")) {
    return <FallbackIcon className={className} />;
  }

  if (value.length <= 4 && !/[<>]/.test(value)) {
    return <span className="leading-none">{value}</span>;
  }

  return <FallbackIcon className={className} />;
}
