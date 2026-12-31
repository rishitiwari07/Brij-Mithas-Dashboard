"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import HomeTabsManager from "@/components/apps/HomeTabsManager";

export default function HomeTabsPage() {
  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <Link
              href="/apps/user"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to User App
            </Link>
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
              Home Screen Tabs
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Manage tabs displayed on the customer home screen.
            </p>
          </div>
        </div>
        <HomeTabsManager />
      </div>
    </DashboardLayout>
  );
}
