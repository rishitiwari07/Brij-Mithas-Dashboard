"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Route → browser-tab title mapping (page name ONLY, no brand suffix).
 * Centralised so client-side navigation, refresh and direct access all settle
 * on the current page's real name.
 */
const TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/reporting": "Reporting",
  "/orders": "Orders",
  "/items": "Items",
  "/items/menu": "Menu",
  "/reviews": "Ratings",
  "/delivery/riders": "Riders",
  "/delivery/deliveries": "Deliveries",
  "/delivery/settlements": "Settlements",
  "/sms-wallet": "SMS Wallet",
  "/support": "Help & Support",
  "/delete-requests": "Delete Requests",
  "/role-access": "Role & Access",
  "/audit-logs": "Audit Logs",
  "/settings": "Settings",
  "/trash": "Trash",
  "/profile": "Restaurant Profile",
  "/todos": "Todos",
  "/apps/user": "User App",
  "/apps/old-app": "Rider App",
  // User App module pages
  "/apps/user/home-banners": "Hero Section",
  "/apps/user/promotional-banners": "Section 3",
  "/apps/user/section-1": "Section 1",
  "/apps/user/section-2": "Section 2",
  "/apps/user/section-4": "Section 4",
  "/apps/user/section-5": "Section 5",
  "/apps/user/section-6": "Section 6",
  "/apps/user/section-7": "Section 7",
  "/apps/user/delivery-charges": "Delivery Charges",
  "/apps/user/taxes": "Taxes",
  "/apps/user/limits": "Limits",
  "/apps/user/cities": "Cities",
  "/apps/user/headings": "Headings",
  "/apps/user/tabs": "Tabs",
  "/apps/user/offer-cards": "Offer Cards",
  "/apps/user/product-cards-1": "Product Cards 1",
  "/apps/user/product-cards-2": "Product Cards 2",
  "/apps/user/product-cards-3": "Product Cards 3",
  "/apps/user/product-cards-4": "Product Cards 4",
  // Legacy rider-app module pages
  "/apps/old-app/banners": "Banners",
  "/apps/old-app/home-banners": "Home Banners",
  "/apps/old-app/rider-payment": "Rider Payment",
  "/apps/old-app/delivery-charges": "Delivery Charges",
  "/apps/old-app/settings": "Rider Settings",
  "/login": "Login",
};

function titleForPath(pathname: string): string {
  const exact = TITLES[pathname];
  if (exact) return exact;
  if (pathname.startsWith("/delete-requests/")) return "Delete Request";
  if (pathname.startsWith("/support/")) return "Support Ticket";
  const last = pathname.split("/").filter(Boolean).pop();
  if (last) return last.charAt(0).toUpperCase() + last.slice(1);
  return "Dashboard";
}

export default function RouterTitle() {
  const pathname = usePathname();
  useEffect(() => {
    document.title = titleForPath(pathname ?? "");
  }, [pathname]);
  return null;
}
