"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  ChevronDown,
  LogOut,
  User,
  LayoutDashboard,
  BarChart3,
  Package,
  Tag,
  BookOpen,
  Star,
  Shield,
  Truck,
  Users,
  ClipboardList,
  HandCoins,
  Bike,
  Smartphone,
  Headset,
  UserRoundX,
  ScrollText,
  Settings2,
  Trash2,
} from "lucide-react";
import { useSupabase } from "@/app/providers";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/utils";
import { getHeaderIdentity } from "@/app/(app)/profile/actions";
import { roleLabel } from "@/app/(app)/profile/shared";

const routeLabels: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/reporting": "Reporting",
  "/orders": "Orders",
  "/items": "Items",
  "/items/menu": "Menu",
  "/reviews": "Ratings",
  "/support": "Help & Support",
  "/delete-requests": "Delete Requests",
  "/role-access": "Role & Access",
  "/audit-logs": "Audit Logs",
  "/settings": "Settings",
  "/trash": "Trash",
  "/profile": "Restaurant Profile",
  "/delivery/riders": "Riders",
  "/delivery/deliveries": "Deliveries",
  "/delivery/settlements": "Settlements",
  "/apps/old-app": "Rider App",
  "/apps/user": "User App",
};

/** One icon per route — the header's circular page chip (Super Admin's treatment). */
const routeIcons: Record<string, React.ComponentType<{ size?: number | string }>> = {
  "/dashboard": LayoutDashboard,
  "/reporting": BarChart3,
  "/orders": Package,
  "/items": Tag,
  "/items/menu": BookOpen,
  "/reviews": Star,
  "/support": Headset,
  "/delete-requests": UserRoundX,
  "/role-access": Shield,
  "/audit-logs": ScrollText,
  "/settings": Settings2,
  "/trash": Trash2,
  "/profile": User,
  "/delivery/riders": Users,
  "/delivery/deliveries": ClipboardList,
  "/delivery/settlements": HandCoins,
  "/apps/old-app": Bike,
  "/apps/user": Smartphone,
};

function matchRoute(pathname: string, map: Record<string, unknown>) {
  if (map[pathname] !== undefined) return pathname;
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  return keys.find((k) => pathname.startsWith(k + "/")) ?? "/dashboard";
}

export default function TopHeader({ onOpenMenu }: { onOpenMenu: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { supabase } = useSupabase();
  const routeKey = matchRoute(pathname, routeLabels);
  const label = routeLabels[routeKey] ?? "Dashboard";
  const PageIcon = routeIcons[routeKey] ?? Truck;

  const [menuOpen, setMenuOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Who is signed in, read once from the caller's own records. Filled in after
  // mount — the pill keeps its role label until then, never a placeholder name.
  const [identity, setIdentity] = useState<{
    fullName: string;
    email: string;
    role: string;
    restaurantName: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = await getHeaderIdentity().catch(() => null);
      if (!cancelled) setIdentity(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [menuOpen]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const displayName = identity?.fullName || "Restaurant Admin";
  const roleText = roleLabel(identity?.role) ?? "Restaurant Admin";

  return (
    <header className="flex h-[62px] shrink-0 items-center gap-3 rounded-3xl border border-line bg-surface px-4 shadow-card sm:px-5 lg:px-7">
      <button
        onClick={onOpenMenu}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink2 transition hover:border-line2 hover:bg-surface3 lg:hidden"
        aria-label="Open menu"
      >
        <Menu size={18} />
      </button>

      {/* Left: circular page chip + restaurant context. */}
      <div className="hidden min-w-0 shrink-0 items-center gap-3 sm:flex">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brandsoft text-brand">
          <PageIcon size={17} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[11px] font-medium text-muted">
            <span className="truncate max-w-[180px]">{identity?.restaurantName || "Restaurant"}</span>
            <span>/</span>
            <span>Restaurant</span>
          </div>
          <div className="truncate text-[15.5px] leading-tight font-bold text-ink">{label}</div>
        </div>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {/* Account pill + profile dropdown. */}
        <div className="relative" ref={wrapperRef}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className={cn(
              "flex h-10 items-center gap-2.5 rounded-2xl border border-line bg-surface py-0 pr-3 pl-1.5 shadow-sm transition-all duration-150 hover:border-brandline hover:shadow-md",
              menuOpen && "border-brandline bg-brandsoft/40"
            )}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Avatar
              name={displayName}
              size="sm"
              src="/chef-mascot.webp"
              alt={displayName}
            />
            <span className="hidden text-left sm:block">
              <span className="block max-w-[150px] truncate text-[13px] leading-tight font-bold text-ink">
                {displayName}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] leading-tight text-muted">
                <span className="h-1 w-1 rounded-full bg-brand" />
                {roleText}
              </span>
            </span>
            <ChevronDown
              size={15}
              className={cn(
                "hidden text-muted transition-transform duration-150 sm:block",
                menuOpen && "rotate-180"
              )}
            />
          </button>

          {menuOpen && (
            <div className="anim-pop absolute top-full right-0 z-[1000] mt-2 w-72 max-w-[calc(100vw-24px)] rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
              <div className="flex items-center gap-3 rounded-xl px-3 py-3">
                <Avatar
                  name={displayName}
                  size="md"
                  src="/chef-mascot.webp"
                  alt={displayName}
                />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-bold text-ink">{displayName}</div>
                  {identity?.email && (
                    <div className="truncate text-[11.5px] text-muted">{identity.email}</div>
                  )}
                  <div className="mt-1 inline-flex items-center rounded-full bg-brandsoft px-2 py-0.5 text-[10.5px] font-semibold text-brand">
                    {roleText}
                  </div>
                </div>
              </div>
              <div className="my-1 h-px bg-line" />
              <button
                onClick={() => {
                  setMenuOpen(false);
                  router.push("/profile");
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium text-ink2 transition-colors hover:bg-surface3 hover:text-ink"
              >
                <User className="h-4 w-4 text-muted" />
                My Profile
              </button>
              <div className="my-1 h-px bg-line" />
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium text-danger transition-colors hover:bg-danger-light"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
