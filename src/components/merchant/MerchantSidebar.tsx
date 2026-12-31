"use client";

import {
  LayoutDashboard,
  ShoppingCart,
  BarChart3,
  Package,
  Tag,
  BookOpen,
  Ticket,
  Wallet,
  Star,
  MapPin,
  Shield,
  ChevronLeft,
  Store,
} from "lucide-react";

interface NavItem {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
}

const navItems: NavItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  { label: "POS", icon: ShoppingCart, href: "/pos" },
  { label: "Reporting", icon: BarChart3, href: "/reporting" },
  { label: "Orders", icon: Package, href: "/orders" },
  { label: "Items", icon: Tag, href: "/items" },
  { label: "Menu", icon: BookOpen, href: "/menu" },
  { label: "Coupons", icon: Ticket, href: "/coupons" },
  { label: "Payout", icon: Wallet, href: "/payout" },
  { label: "Ratings", icon: Star, href: "/ratings" },
  { label: "Outlet Info", icon: MapPin, href: "/outlet" },
  { label: "Role & Access", icon: Shield, href: "/roles" },
];

export default function MerchantSidebar({
  activeRoute,
  isCollapsed,
  onToggle,
  isMobile = false,
}: {
  activeRoute: string;
  isCollapsed: boolean;
  onToggle: () => void;
  isMobile?: boolean;
}) {
  return (
    <aside
      className={`flex flex-col fixed left-0 top-0 z-40 h-screen bg-white border-r border-divider transition-all duration-300 ease-in-out ${
        isMobile
          ? "w-[260px]"
          : isCollapsed
            ? "lg:w-[68px]"
            : "lg:w-[220px]"
      } ${!isMobile ? "hidden lg:flex" : ""}`}
    >
      {/* Logo Area */}
      <div className="flex items-center gap-2.5 px-4 h-14 border-b border-divider shrink-0">
        <div className="w-8 h-8 rounded-lg bg-brand flex items-center justify-center shrink-0">
          <Store className="w-4 h-4 text-white" />
        </div>
        {(!isCollapsed || isMobile) && (
          <div className="overflow-hidden">
            <p className="text-sm font-semibold text-text-primary truncate">
              Brij Mithas
            </p>
            <p className="text-[10px] text-text-muted truncate">Merchant</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.href;

          return (
            <a
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg mb-0.5 transition-all duration-150 group ${
                isActive
                  ? "bg-[#f0fdfa] text-primary-dark"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  isActive ? "text-primary" : "text-text-muted group-hover:text-text-secondary"
                }`}
              />
              {(!isCollapsed || isMobile) && (
                <span
                  className={`text-[13px] font-medium truncate ${
                    isActive ? "text-primary-dark font-semibold" : ""
                  }`}
                >
                  {item.label}
                </span>
              )}
            </a>
          );
        })}
      </nav>

      {/* Collapse Toggle - desktop only */}
      {!isMobile && (
        <div className="border-t border-divider p-2 shrink-0">
          <button
            onClick={onToggle}
            className="flex items-center justify-center w-full py-2 rounded-lg hover:bg-surface-hover transition-colors text-text-muted hover:text-text-secondary"
          >
            <ChevronLeft
              className={`w-4 h-4 transition-transform duration-300 ${
                isCollapsed ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      )}
    </aside>
  );
}
