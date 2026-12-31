"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  BarChart3,
  Package,
  UserCheck,
  Tag,
  BookOpen,
  Percent,
  Star,
  Shield,
  ChevronLeft,
  ChevronRight,
  X,
  Users,
  ClipboardList,
  HandCoins,
  Bike,
  Smartphone,
  Headset,
  UserRoundX,
  ScrollText,
  Wallet,
  Settings2,
  Trash2,
  ReceiptIndianRupee,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { canViewPage, pageForPath } from "@/lib/page-access";
import { usePagePermissions } from "@/components/PermissionsProvider";
import { BrandLogo, Tooltip } from "@/components/ui/Avatar";

/**
 * Lucide icons accept size/strokeWidth. The rail sets both explicitly so every
 * icon in the rail has identical visual weight (Super Admin's treatment),
 * instead of inheriting a wrapper's font-size.
 */
type NavIcon = React.ComponentType<{ size?: number | string; strokeWidth?: number; className?: string }>;

interface NavItem {
  label: string;
  icon: NavIcon;
  href: string;
}

interface NavGroup {
  label: string;
  children: NavItem[];
}

const navItems: NavItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  { label: "Reporting", icon: BarChart3, href: "/reporting" },
  { label: "Orders", icon: Package, href: "/orders" },
  { label: "Customers", icon: UserCheck, href: "/customers" },
  { label: "Items", icon: Tag, href: "/items" },
  { label: "Menu", icon: BookOpen, href: "/items/menu" },
  { label: "Offers & Discounts", icon: Percent, href: "/offers" },
  { label: "Ratings", icon: Star, href: "/reviews" },
  { label: "Expenses", icon: ReceiptIndianRupee, href: "/expenses" },
];

const navGroups: NavGroup[] = [
  {
    label: "Delivery",
    children: [
      { label: "Riders", icon: Users, href: "/delivery/riders" },
      { label: "Deliveries", icon: ClipboardList, href: "/delivery/deliveries" },
      { label: "Settlements", icon: HandCoins, href: "/delivery/settlements" },
    ],
  },
  {
    label: "Apps",
    children: [
      { label: "Rider App", icon: Bike, href: "/apps/old-app" },
      { label: "User App", icon: Smartphone, href: "/apps/user" },
    ],
  },
];

const navBottomItems: NavItem[] = [
  { label: "SMS Wallet", icon: Wallet, href: "/sms-wallet" },
  { label: "Help & Support", icon: Headset, href: "/support" },
  { label: "Delete Requests", icon: UserRoundX, href: "/delete-requests" },
  { label: "Role & Access", icon: Shield, href: "/role-access" },
  { label: "Audit Logs", icon: ScrollText, href: "/audit-logs" },
  { label: "Settings", icon: Settings2, href: "/settings" },
  { label: "Trash", icon: Trash2, href: "/trash" },
];

function SidebarContent({
  pathname,
  collapsed,
  showLabels,
  onToggle,
  onClose,
}: {
  pathname: string;
  collapsed: boolean;
  showLabels: boolean;
  onToggle: () => void;
  onClose?: () => void;
}) {
  // The database owns the levels; this only stops showing what the `(app)`
  // layout would refuse to open anyway. While they are still unknown, nothing
  // is listed — an entry must never flash before it is hidden again.
  const permissions = usePagePermissions();
  const mayOpen = (href: string) => {
    const page = pageForPath(href);
    return page !== undefined && canViewPage(permissions, page.name);
  };

  const visibleItems = navItems.filter((item) => mayOpen(item.href));
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      children: group.children.filter((child) => mayOpen(child.href)),
    }))
    .filter((group) => group.children.length > 0);
  const visibleBottomItems = navBottomItems.filter((item) => mayOpen(item.href));

  const linkClass = (active: boolean) =>
    cn(
      "group flex items-center rounded-full font-medium transition-all duration-150",
      showLabels ? "w-full gap-3 px-3 py-2.5 text-[13.5px]" : "h-10 w-10 shrink-0 justify-center p-0",
      active
        ? "bg-brand font-semibold text-white shadow-[0_6px_16px_-8px_rgba(109,40,217,0.8)]"
        : "text-ink2 hover:bg-[#f5f0ff] hover:text-ink"
    );

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = pathname === item.href;
    const link = (
      <Link
        key={item.href}
        href={item.href}
        prefetch={false}
        onClick={() => onClose?.()}
        aria-current={active ? "page" : undefined}
        className={linkClass(active)}
      >
        <Icon size={18} strokeWidth={active ? 2.3 : 1.9} className="shrink-0" />
        {showLabels && <span className="truncate">{item.label}</span>}
      </Link>
    );
    return (
      <li key={item.href} className={cn(!showLabels && "flex justify-center")}>
        {showLabels ? link : <Tooltip label={item.label}>{link}</Tooltip>}
      </li>
    );
  };

  return (
    <>
      {/* Brand — WebWrite Services lockup, identical to Super Admin (owner
          instruction). The lockup truncates safely so a long name cannot
          push the collapse control out of the rail. */}
      <div className={cn("flex items-center px-4 pt-5 pb-4", showLabels ? "gap-2.5" : "justify-center px-2")}>
        {showLabels ? (
          <>
            <BrandLogo size={30} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] leading-tight font-bold text-ink" title="WebWrite Services">
                WebWrite Services
              </div>
              <div className="mt-0.5 truncate text-[9px] font-medium tracking-[0.08em] text-muted/80 uppercase">
                SaaS Control Panel
              </div>
            </div>
          </>
        ) : (
          <BrandLogo size={34} />
        )}
        {onClose && (
          <button
            onClick={onClose}
            className="ml-auto rounded-full p-1.5 text-muted hover:bg-surface3 hover:text-ink lg:hidden"
            aria-label="Close menu"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Flat navigation — no cards around items; only the ACTIVE item gets a
          purple pill. Collapsed entries are fixed 40x40 tiles so every icon is
          centred identically and nothing is clipped. */}
      <nav className={cn("no-scrollbar min-h-0 flex-1 overflow-y-auto pb-2", showLabels ? "px-3" : "px-2")}>
        <div className="mb-1">
          {showLabels ? (
            <div className="px-3 pt-1 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Overview
            </div>
          ) : (
            <div className="mx-2 my-2 h-px bg-line" />
          )}
          <ul className="space-y-0.5">{visibleItems.map((item) => renderItem(item))}</ul>
        </div>

        {/* Delivery / Apps — static sections like Overview: no toggle, the
            children always show, rendered as normal modules. */}
        {visibleGroups.map((group) => (
          <div key={group.label} className="mb-1">
            {showLabels ? (
              <div className="px-3 pt-1 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                {group.label}
              </div>
            ) : (
              <div className="mx-2 my-2 h-px bg-line" />
            )}
            <ul className="space-y-0.5">{group.children.map((child) => renderItem(child))}</ul>
          </div>
        ))}

        {visibleBottomItems.length > 0 && (
          <div className="mb-1">
            {showLabels ? (
              <div className="px-3 pt-4 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Settings
              </div>
            ) : (
              <div className="mx-2 my-2 h-px bg-line" />
            )}
            <ul className="space-y-0.5">{visibleBottomItems.map((item) => renderItem(item))}</ul>
          </div>
        )}
      </nav>

      {/* Single sidebar toggle — right-aligned when expanded, centred when
          collapsed. The nav above scrolls; this footer never moves. */}
      <footer
        className={cn("flex shrink-0 items-center px-2 pt-1 pb-3", showLabels ? "justify-end pr-3" : "justify-center")}
      >
        <button
          onClick={onToggle}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-brand/25 bg-brand/10 text-brand transition hover:bg-brand/20 focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:outline-none"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </footer>
    </>
  );
}

export default function Sidebar({
  collapsed,
  onToggle,
  mobile = false,
  onClose,
}: {
  collapsed: boolean;
  onToggle: () => void;
  mobile?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const showLabels = mobile || !collapsed;

  // In-flow rail (not `fixed`): the shell's flex row owns the layout, so the
  // content column is never painted underneath the sidebar. Width is the only
  // animated property.
  return (
    <aside
      className={cn(
        "relative flex shrink-0 flex-col rounded-3xl border border-line bg-surface shadow-card transition-[width] duration-300 ease-out",
        mobile ? "h-full w-[264px]" : "h-auto max-h-full",
        !mobile && (collapsed ? "w-[72px]" : "w-[212px]")
      )}
    >
      <SidebarContent
        pathname={pathname}
        collapsed={collapsed}
        showLabels={showLabels}
        onToggle={onToggle}
        onClose={onClose}
      />
    </aside>
  );
}
