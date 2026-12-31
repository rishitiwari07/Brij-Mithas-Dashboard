"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Sidebar from "@/components/layout/Sidebar";
import TopHeader from "@/components/layout/TopHeader";
import { BrandLogo } from "@/components/ui/Avatar";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [inited, setInited] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  // Initialize collapsed state from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("rd:sidebar");
    if (saved) {
      setCollapsed(saved === "collapsed");
    }
    setInited(true);
  }, []);

  // Persist sidebar state
  useEffect(() => {
    if (inited) {
      localStorage.setItem("rd:sidebar", collapsed ? "collapsed" : "expanded");
    }
  }, [collapsed, inited]);

  // Reset scroll on route change
  useIsoLayoutEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const toggle = () => {
    setCollapsed((c) => !c);
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-page">
      {/* Desktop: the sidebar floats inside the page — 12px top/bottom/left
          inset, 12px gap to the content column (padding-right). */}
      <div className="hidden h-full shrink-0 p-3 lg:block">
        <Sidebar collapsed={collapsed} onToggle={toggle} />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div
            className="anim-fade absolute inset-0 bg-ink/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="anim-fade absolute top-3 bottom-3 left-3">
            <Sidebar collapsed={false} onToggle={() => {}} mobile onClose={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Floating header — same 12px inset as the floating sidebar. */}
        <div className="px-3 pt-3">
          <TopHeader onOpenMenu={() => setMobileOpen(true)} />
        </div>
        {/* Content area */}
        <main ref={mainRef} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div className="mx-auto w-full max-w-[1560px] p-4 sm:p-5 lg:p-6 lg:px-7">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export function Splash() {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-page">
      <div className="anim-pulse">
        <BrandLogo size={40} chip />
      </div>
      <div className="text-center">
        <div className="text-[10px] font-bold tracking-[0.2em] text-brand">
          SAAS CONTROL PANEL
        </div>
      </div>
      <div className="h-1 w-36 overflow-hidden rounded-full bg-line">
        <div className="anim-pulse h-full w-1/2 rounded-full bg-brand" />
      </div>
    </div>
  );
}