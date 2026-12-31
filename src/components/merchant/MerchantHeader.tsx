"use client";

import { Menu, ChevronRight, Bell, Store, ChevronDown } from "lucide-react";

export default function MerchantHeader({
  breadcrumbs,
  onToggleSidebar,
}: {
  breadcrumbs: { label: string; href?: string }[];
  onToggleSidebar: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-xl border-b border-divider">
      <div className="flex items-center justify-between h-14 px-4 sm:px-5">
        {/* Left: Hamburger + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onToggleSidebar}
            className="p-1.5 rounded-lg hover:bg-surface-hover transition-colors lg:hidden shrink-0"
            aria-label="Toggle sidebar"
          >
            <Menu className="w-4 h-4 text-text-secondary" />
          </button>

          <button
            onClick={onToggleSidebar}
            className="hidden lg:flex p-1.5 rounded-lg hover:bg-surface-hover transition-colors shrink-0"
            aria-label="Toggle sidebar"
          >
            <Menu className="w-4 h-4 text-text-secondary" />
          </button>

          <nav className="flex items-center gap-1 min-w-0 text-sm">
            {breadcrumbs.map((crumb, i) => (
              <div key={i} className="flex items-center gap-1 min-w-0">
                {i > 0 && (
                  <ChevronRight className="w-3 h-3 text-text-muted shrink-0" />
                )}
                {crumb.href ? (
                  <a
                    href={crumb.href}
                    className="text-text-muted hover:text-text-secondary transition-colors truncate"
                  >
                    {crumb.label}
                  </a>
                ) : (
                  <span className="text-text-primary font-medium truncate">
                    {crumb.label}
                  </span>
                )}
              </div>
            ))}
          </nav>
        </div>

        {/* Right: Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Pending Balance */}
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/60">
            <span className="text-[11px] font-medium text-amber-700">
              Pending: ₹12,450
            </span>
          </div>

          {/* Online Status */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-success-light border border-green-200/60">
            <div className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            <span className="text-[11px] font-medium text-success">Online</span>
          </div>

          {/* Outlet Selector */}
          <button className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border hover:bg-surface-hover transition-colors text-xs">
            <Store className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-text-secondary font-medium">Main Outlet</span>
            <ChevronDown className="w-3 h-3 text-text-muted" />
          </button>

          {/* Notification */}
          <button className="relative p-2 rounded-lg hover:bg-surface-hover transition-colors">
            <Bell className="w-4 h-4 text-text-secondary" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-danger rounded-full" />
          </button>

          {/* Profile */}
          <button className="flex items-center gap-2 p-1 pr-2.5 rounded-lg hover:bg-surface-hover transition-colors">
            <div className="w-7 h-7 rounded-lg bg-brand flex items-center justify-center text-white text-[10px] font-bold">
              AK
            </div>
          </button>
        </div>
      </div>
    </header>
  );
}
