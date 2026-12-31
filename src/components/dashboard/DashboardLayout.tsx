"use client";

import type { ReactNode } from "react";

/**
 * Module content wrapper.
 *
 * Every module screen lives inside `app/(app)/layout.tsx`, which already mounts
 * the single shared `AppShell` (sidebar + header + the standard content
 * container). This component used to mount a second, older sidebar/header pair
 * of its own, which meant every module painted two shells on top of each other.
 *
 * It is now a pure pass-through: the shell chrome, max-width and page padding
 * all come from `AppShell`, exactly like the Super Admin modules, so no module
 * introduces its own width or padding rhythm.
 *
 * `fullWidth` is retained because the module pages pass it; the shared
 * container already spans the full content column, so the prop is intentionally
 * a no-op (prop-shape compatibility, not a behavioural flag).
 */
export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
  fullWidth?: boolean;
}) {
  return <>{children}</>;
}
