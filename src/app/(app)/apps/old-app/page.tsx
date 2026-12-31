"use client";

import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Wallet, ChevronRight } from "lucide-react";

const CONFIG_CARDS = [
  {
    title: "Rider Payment",
    description:
      "Configure how much a rider earns per delivery — fixed amount, percentage of order, or salary.",
    href: "/apps/old-app/rider-payment",
    icon: Wallet,
  },
];

export default function OldAppPage() {
  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
            Rider App
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Configure settings for the Rider App.
          </p>
        </div>
      </div>

      <div className="max-w-[1260px]">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CONFIG_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group block h-full bg-white rounded-2xl border border-line p-5 hover:shadow-md hover:border-primary/30 transition-all duration-200"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="p-2 bg-primary/5 rounded-lg group-hover:bg-primary/10 transition-colors">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <ChevronRight className="w-5 h-5 text-text-secondary group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </div>
                <h3 className="text-[15px] font-semibold text-text-primary mb-1.5">
                  {card.title}
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">{card.description}</p>
              </Link>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
