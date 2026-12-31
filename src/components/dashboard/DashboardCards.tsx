"use client";

import type { ComponentType } from "react";
import {
  Wallet,
  TrendingUp,
  Clock,
  Banknote,
  CreditCard,
  ArrowUpRight,
  ShoppingCart,
  PackagePlus,
  BarChart3,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Card, StatCard, CardHeader } from "@/components/ui/Card";
import { Btn } from "@/components/ui/Btn";
import { STATUS_CONFIG, type OrderStatus } from "@/components/orders/types";
import { cn } from "@/lib/utils";
import { inr, timeAgo } from "@/lib/format";
import type { DashboardCardId } from "@/lib/dashboard-cards";
import type { DashboardOverview } from "./dashboard-types";

/**
 * The dashboard's card bodies, one per stable card id.
 *
 * Every number comes from the server-computed `DashboardOverview` (real
 * restaurant rows) — none of this is hardcoded. Each card links to the page
 * that owns its data, so a click always lands somewhere useful. During layout
 * editing the links are suppressed so a drag never turns into a navigation.
 */

export const CARD_GRID_SPAN: Record<DashboardCardId, string> = {
  total_balance: "col-span-1",
  total_income: "col-span-1",
  total_expenses: "col-span-1",
  savings: "col-span-1",
  balance_trend: "col-span-1 sm:col-span-2",
  income_vs_expenses: "col-span-1 sm:col-span-2",
  recent_transactions: "col-span-1 sm:col-span-2",
  quick_actions: "col-span-1 sm:col-span-2",
};

/** Card titles, used only for the drag handle's accessible name. */
export const CARD_TITLES: Record<DashboardCardId, string> = {
  total_balance: "Total Revenue",
  total_income: "Orders",
  total_expenses: "Pending Orders",
  savings: "Avg Order Value",
  balance_trend: "Revenue · Last 7 Days",
  income_vs_expenses: "Online vs In-store",
  recent_transactions: "Recent Transactions",
  quick_actions: "Quick Actions",
};

interface CardProps {
  data: DashboardOverview | null;
  editing: boolean;
}

const ORDER_HREF = "/orders";

/** While editing, block card taps so a drag can't navigate by accident. */
function stopWhileEditing(editing: boolean) {
  return (e: React.MouseEvent) => {
    if (editing) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
}

function TotalBalanceCard({ data, editing }: CardProps) {
  const t = data?.totals;
  return (
    <a href={ORDER_HREF} onClick={stopWhileEditing(editing)} className="block h-full cursor-pointer">
      <StatCard
        title="Total Revenue"
        value={t ? inr(t.revenue) : "—"}
        icon={Wallet}
        tone="brand"
        delta={t?.monthDelta ?? undefined}
        deltaLabel="vs last month"
        className="h-full"
      />
    </a>
  );
}

function TotalIncomeCard({ data, editing }: CardProps) {
  const t = data?.totals;
  return (
    <a href={ORDER_HREF} onClick={stopWhileEditing(editing)} className="block h-full cursor-pointer">
      <StatCard
        title="Orders"
        value={t ? String(t.orders) : "—"}
        icon={TrendingUp}
        tone="green"
        delta={t?.ordersMonthDelta ?? undefined}
        deltaLabel="vs last month"
        className="h-full"
      />
    </a>
  );
}

function TotalExpensesCard({ data, editing }: CardProps) {
  const t = data?.totals;
  return (
    <a href={ORDER_HREF} onClick={stopWhileEditing(editing)} className="block h-full cursor-pointer">
      <StatCard
        title="Pending Orders"
        value={t ? String(t.pending) : "—"}
        icon={Clock}
        tone="orange"
        className="h-full"
      />
    </a>
  );
}

function SavingsCard({ data, editing }: CardProps) {
  const t = data?.totals;
  return (
    <a href={ORDER_HREF} onClick={stopWhileEditing(editing)} className="block h-full cursor-pointer">
      <StatCard
        title="Avg Order Value"
        value={t ? inr(t.avgOrderValue) : "—"}
        icon={Banknote}
        tone="blue"
        delta={t?.avgMonthDelta ?? undefined}
        deltaLabel="vs last month"
        className="h-full"
      />
    </a>
  );
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function BalanceTrendCard({ data }: CardProps) {
  const series = data?.trend ?? Array(7).fill(0);
  const max = Math.max(...series, 1);
  const today = new Date().getDay();
  const labels = Array.from({ length: 7 }, (_, i) => DAY_LABELS[(today - 6 + i + 7) % 7]);

  return (
    <Card className="p-5">
      <CardHeader title="Revenue · Last 7 Days" icon={CreditCard} iconTone="brand" />
      <div className="px-5 pb-5 pt-2 h-72">
        <div className="h-full flex items-end justify-center gap-2">
          {series.map((v, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1.5">
              <div
                className={cn("w-full rounded-t bg-brand/10", v === max && v > 0 && "bg-brand")}
                style={{ height: `${(v / max) * 100}%` }}
              />
              <span className="text-[11px] text-muted">{labels[i]}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function IncomeVsExpensesCard({ data }: CardProps) {
  const weeks = data?.weeklySource ?? Array(4).fill({ online: 0, inStore: 0 });
  const max = Math.max(...weeks.map((w) => Math.max(w.online, w.inStore)), 1);
  const labels = ["W1", "W2", "W3", "W4"].slice(4 - weeks.length);

  return (
    <Card className="p-5">
      <CardHeader title="Online vs In-store" icon={ArrowUpRight} iconTone="green" />
      <div className="px-5 pb-5 pt-2 h-72">
        <div className="h-full flex items-end justify-center gap-2">
          {weeks.map((w, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1.5">
              <div className="flex flex-col-reverse items-center gap-1.5 h-full">
                <div
                  className="w-[14px] rounded-t bg-green-500 transition-all duration-300"
                  style={{ height: `${(w.online / max) * 100}%` }}
                />
                <div
                  className="w-[14px] rounded-t bg-blue-500 transition-all duration-300"
                  style={{ height: `${(w.inStore / max) * 100}%` }}
                />
              </div>
              <span className="text-[11px] text-muted">{labels[i]}</span>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-center gap-4 mt-4">
          <span className="flex items-center gap-1.5 text-[12px] text-muted">
            <span className="w-3 h-3 rounded bg-green-500" />
            Online
          </span>
          <span className="flex items-center gap-1.5 text-[12px] text-muted">
            <span className="w-3 h-3 rounded bg-blue-500" />
            In-store
          </span>
        </div>
      </div>
    </Card>
  );
}

function txTone(status: OrderStatus): string {
  if (status === "delivered") return "bg-green-100 text-green-700";
  if (status === "cancelled" || status === "rejected") return "bg-red-100 text-red-700";
  return "bg-orange-100 text-orange-700";
}

function RecentTransactionsCard({ data, editing }: CardProps) {
  const router = useRouter();
  const txs = data?.transactions ?? [];

  return (
    <Card className="p-5">
      <CardHeader
        title="Recent Transactions"
        icon={CreditCard}
        iconTone="blue"
        right={
          <Btn
            variant="ghost"
            size="sm"
            onClick={() => router.push(ORDER_HREF)}
          >
            View All
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Btn>
        }
      />
      <div className="px-5 pb-5 pt-2 space-y-3">
        {txs.length === 0 ? (
          <p className="text-center text-[12.5px] text-muted py-8">
            No orders yet — new orders will appear here.
          </p>
        ) : (
          txs.map((tx) => (
            <a
              key={tx.id}
              href={ORDER_HREF}
              onClick={stopWhileEditing(editing)}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface3 hover:bg-surface2 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                    txTone(tx.status)
                  )}
                >
                  <CreditCard size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink truncate">Order {tx.orderCode}</p>
                  <p className="text-[11px] text-muted truncate">
                    {tx.customerName || "Walk-in"} · {timeAgo(tx.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={cn(
                    "text-[11px] font-semibold px-2.5 py-0.5 rounded-full",
                    STATUS_CONFIG[tx.status]?.bg ?? "bg-surface3",
                    STATUS_CONFIG[tx.status]?.text ?? "text-muted"
                  )}
                >
                  {STATUS_CONFIG[tx.status]?.label ?? tx.status.toUpperCase()}
                </span>
                <span className="text-[14px] font-bold text-ink shrink-0">{inr(tx.amount)}</span>
              </div>
            </a>
          ))
        )}
      </div>
    </Card>
  );
}

function QuickActionsCard() {
  const actions = [
    { label: "Manage Orders", icon: ShoppingCart, tone: "brand", href: "/orders" },
    { label: "Add Item", icon: PackagePlus, tone: "green", href: "/items" },
    { label: "Reports", icon: BarChart3, tone: "blue", href: "/reporting" },
  ];

  return (
    <Card className="p-5">
      <CardHeader title="Quick Actions" icon={CreditCard} iconTone="purple" />
      <div className="px-5 pb-5 pt-2 grid grid-cols-2 gap-3">
        {actions.map((action, i) => (
          <a
            key={i}
            href={action.href}
            className={cn(
              "group flex flex-col items-center gap-2 p-4 rounded-2xl border border-line bg-surface hover:border-brandline hover:bg-brandsoft transition-all duration-150"
            )}
          >
            <div
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 group-hover:scale-105",
                action.tone === "brand" && "bg-brand/10 text-brand",
                action.tone === "green" && "bg-green-100 text-green-700",
                action.tone === "orange" && "bg-orange-100 text-orange-700",
                action.tone === "blue" && "bg-blue-100 text-blue-700",
                action.tone === "purple" && "bg-purple-100 text-purple-700"
              )}
            >
              <action.icon size={20} />
            </div>
            <span className="text-[12px] font-medium text-ink2 group-hover:text-ink transition-colors text-center">
              {action.label}
            </span>
          </a>
        ))}
      </div>
    </Card>
  );
}

export const DASHBOARD_CARD_VIEWS: Record<DashboardCardId, ComponentType<CardProps>> = {
  total_balance: TotalBalanceCard,
  total_income: TotalIncomeCard,
  total_expenses: TotalExpensesCard,
  savings: SavingsCard,
  balance_trend: BalanceTrendCard,
  income_vs_expenses: IncomeVsExpensesCard,
  recent_transactions: RecentTransactionsCard,
  quick_actions: QuickActionsCard,
};
