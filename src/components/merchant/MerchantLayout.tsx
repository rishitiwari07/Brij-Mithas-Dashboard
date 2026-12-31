"use client";

import { useState } from "react";
import MerchantSidebar from "./MerchantSidebar";
import MerchantHeader from "./MerchantHeader";

export default function MerchantLayout({
  children,
  activeRoute,
  breadcrumbs,
}: {
  children: React.ReactNode;
  activeRoute: string;
  breadcrumbs: { label: string; href?: string }[];
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-page-bg">
      {/* Desktop Sidebar */}
      <MerchantSidebar
        activeRoute={activeRoute}
        isCollapsed={collapsed}
        onToggle={() => setCollapsed((p) => !p)}
      />

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <MerchantSidebar
            activeRoute={activeRoute}
            isCollapsed={false}
            onToggle={() => setMobileOpen(false)}
            isMobile
          />
        </div>
      )}

      {/* Main Content */}
      <div
        className={`min-h-screen flex flex-col transition-all duration-300 ease-in-out ${
          collapsed ? "lg:ml-[68px]" : "lg:ml-[220px]"
        }`}
      >
        <MerchantHeader
          breadcrumbs={breadcrumbs}
          onToggleSidebar={() => setMobileOpen((p) => !p)}
        />

        <main className="flex-1 p-4 sm:p-5 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
