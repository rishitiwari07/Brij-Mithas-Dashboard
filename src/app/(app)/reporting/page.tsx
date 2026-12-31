"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { Download, TrendingUp, TrendingDown, DollarSign, Users, Wallet, BarChart3, ShoppingCart, Package, ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { PageHeader } from "@/components/ui/PageHeader";
import RefreshButton from "@/components/ui/RefreshButton";
import { EmptyState } from "@/components/ui/States";
import { getDailyReports, getTopItems, type DailyReport, type TopItem } from "./actions";

function calculateTotals(data: DailyReport[]) {
  return data.reduce(
    (acc, row) => ({
      online_sale: acc.online_sale + row.online_sale,
      offline_sale: acc.offline_sale + row.offline_sale,
      expense: acc.expense + row.expense,
      employee_cost: acc.employee_cost + row.employee_cost,
      advance_taken: acc.advance_taken + row.advance_taken,
      net: acc.net + row.net,
    }),
    { online_sale: 0, offline_sale: 0, expense: 0, employee_cost: 0, advance_taken: 0, net: 0 }
  );
}

function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatMonthDisplay(value: string): string {
  const [year, month] = value.split("-");
  const monthIndex = parseInt(month, 10) - 1;
  return `${MONTHS_SHORT[monthIndex]} ${year}`;
}

export default function ReportingPage() {
  return (
    <DashboardLayout fullWidth>
      <ReportingContent />
    </DashboardLayout>
  );
}

function ReportingContent() {
  const [periodType, setPeriodType] = useState<"current" | "last" | "choose">("current");
  const [viewType, setViewType] = useState<"daily" | "monthly">("daily");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>("2026-09");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(2026);
  const [yearView, setYearView] = useState(false);
  const [pickerRef, setPickerRef] = useState<HTMLDivElement | null>(null);
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [topItems, setTopItems] = useState<TopItem[]>([]);

  const activeMonth = useMemo(() => {
    if (periodType === "last") {
      const now = new Date();
      const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    }
    return selectedMonth;
  }, [periodType, selectedMonth]);

  const loadData = useCallback(async () => {
    const [dr, ti] = await Promise.all([getDailyReports(activeMonth), getTopItems(activeMonth)]);
    setDailyReports(dr);
    setTopItems(ti);
  }, [activeMonth]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDailyReports(activeMonth), getTopItems(activeMonth)]).then(([dr, ti]) => {
      if (!cancelled) {
        setDailyReports(dr);
        setTopItems(ti);
      }
    });
    return () => { cancelled = true; };
  }, [activeMonth]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (pickerRef && !pickerRef.contains(e.target as Node)) {
        setPickerOpen(false);
        setYearView(false);
      }
    }
    if (pickerOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [pickerOpen, pickerRef]);

  const monthName = useMemo(() => {
    const [y, m] = activeMonth.split("-");
    return `${MONTHS_SHORT[parseInt(m, 10) - 1]} ${y}`;
  }, [activeMonth]);

  const totals = useMemo(() => calculateTotals(dailyReports), [dailyReports]);

  const combinedEarning = totals.online_sale + totals.offline_sale;
  const expenseCost = totals.expense;
  const employeeSalaryCost = totals.employee_cost;
  const salaryAdvanceTaken = totals.advance_taken;
  const finalProfitLoss = combinedEarning - expenseCost - employeeSalaryCost - salaryAdvanceTaken;

  const todayData = dailyReports[dailyReports.length - 1];
  const todayEarning = todayData ? todayData.online_sale + todayData.offline_sale : 0;
  const todayExpense = todayData?.expense || 0;
  const todayEmployee = todayData?.employee_cost || 0;
  const todayAdvance = todayData?.advance_taken || 0;
  const todayPL = todayEarning - todayExpense - todayEmployee - todayAdvance;

  const monthlyData = useMemo(() => {
    if (viewType !== "monthly") return null;
    const grouped: Record<string, DailyReport[]> = {};
    dailyReports.forEach((row) => {
      const monthKey = row.month_key;
      if (!grouped[monthKey]) grouped[monthKey] = [];
      grouped[monthKey].push(row);
    });
    return Object.entries(grouped).map(([key, rows]) => {
      const t = calculateTotals(rows);
      return { month: formatMonthDisplay(key), ...t };
    });
  }, [dailyReports, viewType]);

  const downloadPDF = useCallback(() => {
    import("jspdf").then(({ default: jsPDF }) => {
      import("jspdf-autotable").then(() => {
        const doc = new jsPDF();
        doc.setFontSize(18);
        doc.setFont("helvetica", "bold");
        doc.text("OFFLINE + ONLINE P&L", 14, 22);
        doc.setFontSize(11);
        doc.setFont("helvetica", "normal");
        doc.text(`Report Period: ${monthName}`, 14, 30);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Summary", 14, 44);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(`Combined Earning: ${formatCurrency(combinedEarning)}`, 14, 52);
        doc.text(`Expense Cost: ${formatCurrency(expenseCost)}`, 14, 58);
        doc.text(`Employee Salary Cost: ${formatCurrency(employeeSalaryCost)}`, 14, 64);
        doc.text(`Salary Advance Taken: ${formatCurrency(salaryAdvanceTaken)}`, 14, 70);
        doc.setFont("helvetica", "bold");
        doc.text(`Final Profit/Loss: ${formatCurrency(finalProfitLoss)}`, 14, 78);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Today Snapshot", 14, 92);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(`Earning: ${formatCurrency(todayEarning)} | Expense: ${formatCurrency(todayExpense)} | Employee: ${formatCurrency(todayEmployee)} | Advance: ${formatCurrency(todayAdvance)} | P&L: ${formatCurrency(todayPL)}`, 14, 100);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Daily Breakdown", 14, 114);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (doc as any).autoTable({
          startY: 118,
          head: [["Date", "Online Sale", "Offline Sale", "Expense", "Employee Cost", "Advance Taken", "Net"]],
          body: dailyReports.map((row) => [
            row.report_date,
            formatCurrency(row.online_sale),
            formatCurrency(row.offline_sale),
            formatCurrency(row.expense),
            formatCurrency(row.employee_cost),
            formatCurrency(row.advance_taken),
            formatCurrency(row.net),
          ]),
          foot: [["Total", formatCurrency(totals.online_sale), formatCurrency(totals.offline_sale), formatCurrency(totals.expense), formatCurrency(totals.employee_cost), formatCurrency(totals.advance_taken), formatCurrency(totals.net)]],
          theme: "grid",
          headStyles: { fillColor: [241, 45, 53] },
          footStyles: { fillColor: [245, 245, 245], textColor: [0, 0, 0], fontStyle: "bold" },
        });
        const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY || 200;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Top Items", 14, finalY + 14);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        topItems.forEach((item, index) => {
          doc.text(`${index + 1}. ${item.name} - ${item.sold} sold - ${formatCurrency(item.revenue)}`, 14, finalY + 22 + index * 6);
        });
        doc.save(`report-${activeMonth.replace("-", "-")}.pdf`);
      });
    });
  }, [dailyReports, topItems, combinedEarning, expenseCost, employeeSalaryCost, salaryAdvanceTaken, finalProfitLoss, todayEarning, todayExpense, todayEmployee, todayAdvance, todayPL, totals, monthName, activeMonth]);

  function selectMonth(monthIndex: number) {
    const mm = String(monthIndex + 1).padStart(2, "0");
    setSelectedMonth(`${pickerYear}-${mm}`);
    setPeriodType("choose");
    setPickerOpen(false);
    setYearView(false);
  }

  return (
    <>
      <PageHeader
        title="REPORT & P&L"
        description="Combined earning, expense, employee salary cost, and final profit/loss."
        actions={
          <>
            <RefreshButton onClick={handleRefresh} refreshing={refreshing} />
            <button onClick={downloadPDF} className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold border border-line bg-surface text-ink hover:bg-surface3 rounded-full transition-colors">
              <Download className="w-4 h-4" />
              Download PDF
            </button>
          </>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <div className="inline-flex rounded-full border border-line bg-surface p-1">
          <button onClick={() => setPeriodType("current")} className={`rounded-full px-4 py-2 text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${periodType === "current" ? "bg-primary text-white shadow-sm" : "text-text-secondary hover:text-text-primary hover:bg-surface3"}`}>CURRENT MONTH</button>
          <button onClick={() => setPeriodType("last")} className={`rounded-full px-4 py-2 text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${periodType === "last" ? "bg-primary text-white shadow-sm" : "text-text-secondary hover:text-text-primary hover:bg-surface3"}`}>LAST MONTH</button>
          <button onClick={() => { setPeriodType("choose"); setPickerOpen(true); }} className={`rounded-full px-4 py-2 text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${periodType === "choose" ? "bg-primary text-white shadow-sm" : "text-text-secondary hover:text-text-primary hover:bg-surface3"}`}>CHOOSE MONTH</button>

          {periodType === "choose" && (
            <div className="relative" ref={setPickerRef}>
              <button onClick={() => setPickerOpen(!pickerOpen)} className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-text-primary bg-white border border-line rounded-lg hover:border-primary/40 transition-colors">
                {formatMonthDisplay(selectedMonth)}
                <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
              </button>
              {pickerOpen && (
                <div className="absolute top-full left-0 mt-1 w-[280px] bg-white border border-line rounded-xl shadow-pop z-50 animate-in p-4">
                  {!yearView ? (
                    <>
                      <div className="flex items-center justify-between mb-4">
                        <button onClick={() => setPickerYear(pickerYear - 1)} className="p-1.5 rounded-lg hover:bg-surface-hover transition-colors"><ChevronLeft className="w-4 h-4 text-text-secondary" /></button>
                        <button onClick={() => setYearView(true)} className="text-[14px] font-bold text-text-primary hover:text-primary transition-colors px-2 py-1 rounded-lg hover:bg-surface-hover">{pickerYear}</button>
                        <button onClick={() => setPickerYear(pickerYear + 1)} className="p-1.5 rounded-lg hover:bg-surface-hover transition-colors"><ChevronRight className="w-4 h-4 text-text-secondary" /></button>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 mb-4">
                        {MONTHS_SHORT.map((m, idx) => {
                          const mm = String(idx + 1).padStart(2, "0");
                          const isSelected = selectedMonth === `${pickerYear}-${mm}`;
                          return (
                            <button key={m} onClick={() => selectMonth(idx)} className={`px-2 py-2 text-[12px] font-medium rounded-lg transition-all duration-150 ${isSelected ? "bg-primary text-white shadow-sm" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"}`}>{m}</button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between mb-4">
                        <button onClick={() => setPickerYear(pickerYear - 12)} className="p-1.5 rounded-lg hover:bg-surface-hover transition-colors"><ChevronLeft className="w-4 h-4 text-text-secondary" /></button>
                        <span className="text-[13px] font-semibold text-text-muted">{pickerYear - 11} — {pickerYear}</span>
                        <button onClick={() => setPickerYear(pickerYear + 12)} className="p-1.5 rounded-lg hover:bg-surface-hover transition-colors"><ChevronRight className="w-4 h-4 text-text-secondary" /></button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 mb-4">
                        {Array.from({ length: 12 }, (_, i) => pickerYear - 11 + i).map((year) => (
                          <button key={year} onClick={() => { setPickerYear(year); setYearView(false); }} className={`px-2 py-2 text-[12px] font-medium rounded-lg transition-all duration-150 ${year === pickerYear ? "bg-primary text-white shadow-sm" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"}`}>{year}</button>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between pt-3 border-t border-divider">
                    <button onClick={() => { setSelectedMonth("2026-09"); setPickerOpen(false); setYearView(false); }} className="text-[12px] font-medium text-text-muted hover:text-text-primary transition-colors">Clear</button>
                    <button onClick={() => { setSelectedMonth("2026-09"); setPickerYear(2026); setPickerOpen(false); setYearView(false); }} className="text-[12px] font-medium text-primary hover:text-primary-dark transition-colors">This month</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="inline-flex rounded-full border border-line bg-surface p-1">
          <button onClick={() => setViewType("daily")} className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition-all duration-150 ${viewType === "daily" ? "bg-brand text-white shadow-[0_4px_12px_-6px_rgba(109,40,217,0.7)]" : "text-muted hover:text-ink"}`}>DAILY</button>
          <button onClick={() => setViewType("monthly")} className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition-all duration-150 ${viewType === "monthly" ? "bg-brand text-white shadow-[0_4px_12px_-6px_rgba(109,40,217,0.7)]" : "text-muted hover:text-ink"}`}>MONTHLY</button>
        </div>
      </div>

      {dailyReports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-line">
          <EmptyState variant="large" icon={Package} title="No data found for this month" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
            {[
              { label: "COMBINED EARNING", value: formatCurrency(combinedEarning), icon: TrendingUp, color: "text-success", bg: "bg-success-light" },
              { label: "EXPENSE COST", value: formatCurrency(expenseCost), icon: TrendingDown, color: "text-danger", bg: "bg-danger-light" },
              { label: "EMPLOYEE SALARY COST", value: formatCurrency(employeeSalaryCost), icon: Users, color: "text-info", bg: "bg-info-light" },
              { label: "SALARY ADVANCE TAKEN", value: formatCurrency(salaryAdvanceTaken), icon: Wallet, color: "text-brand", bg: "bg-brandsoft" },
              { label: "FINAL PROFIT / LOSS", value: formatCurrency(finalProfitLoss), icon: DollarSign, color: finalProfitLoss >= 0 ? "text-success" : "text-danger", bg: finalProfitLoss >= 0 ? "bg-success-light" : "bg-danger-light" },
            ].map((card) => (
              <div key={card.label} className="bg-white rounded-2xl border border-line p-4 shadow-sm">
                <div className={`w-9 h-9 rounded-xl ${card.bg} flex items-center justify-center mb-3`}><card.icon className={`w-4 h-4 ${card.color}`} /></div>
                <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">{card.label}</p>
                <p className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-line p-5 shadow-sm mb-6">
            <h2 className="text-[13px] font-bold text-text-muted uppercase tracking-wider mb-4">TODAY SNAPSHOT</h2>
            <div className="flex flex-wrap items-center gap-4 text-[13px]">
              <span className="text-text-secondary">Earning: <span className="font-semibold text-text-primary">{formatCurrency(todayEarning)}</span></span>
              <span className="text-text-muted">|</span>
              <span className="text-text-secondary">Expense: <span className="font-semibold text-text-primary">{formatCurrency(todayExpense)}</span></span>
              <span className="text-text-muted">|</span>
              <span className="text-text-secondary">Employee: <span className="font-semibold text-text-primary">{formatCurrency(todayEmployee)}</span></span>
              <span className="text-text-muted">|</span>
              <span className="text-text-secondary">Advance: <span className="font-semibold text-text-primary">{formatCurrency(todayAdvance)}</span></span>
              <span className="text-text-muted">|</span>
              <span className="text-text-secondary">P&L: <span className="font-semibold text-text-primary">{formatCurrency(todayPL)}</span></span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-line shadow-sm mb-6 overflow-hidden">
            <div className="px-5 py-4 border-b border-divider">
              <h2 className="text-[13px] font-bold text-text-muted uppercase tracking-wider">{viewType === "daily" ? "DAILY BREAKDOWN" : "MONTHLY BREAKDOWN"}</h2>
            </div>
            <div className="overflow-x-auto">
              {viewType === "daily" ? (
                <table className="w-full min-w-[700px]">
                  <thead>
                    <tr className="border-b border-divider">
                      {["Date", "Online sale", "Offline sale", "Expense", "Employee cost", "Advance taken", "Net"].map((h) => (
                        <th key={h} className={`px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider ${h === "Date" ? "text-left" : "text-right"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dailyReports.map((row, index) => (
                      <tr key={index} className="border-b border-divider last:border-0 hover:bg-surface3 transition-colors">
                        <td className="px-5 py-3 text-[13px] text-text-primary">{row.report_date}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.online_sale)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.offline_sale)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.expense)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.employee_cost)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.advance_taken)}</td>
                        <td className="px-5 py-3 text-[13px] font-semibold text-text-primary text-right">{formatCurrency(row.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-surface3 border-t border-divider">
                      <td className="px-5 py-3 text-[13px] font-bold text-text-primary">Total</td>
                      {[totals.online_sale, totals.offline_sale, totals.expense, totals.employee_cost, totals.advance_taken, totals.net].map((v, i) => (
                        <td key={i} className="px-5 py-3 text-[13px] font-bold text-text-primary text-right">{formatCurrency(v)}</td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              ) : monthlyData && (
                <table className="w-full min-w-[600px]">
                  <thead>
                    <tr className="border-b border-divider">
                      {["Month", "Online sale", "Offline sale", "Expense", "Employee cost", "Advance taken", "Net"].map((h) => (
                        <th key={h} className={`px-5 py-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider ${h === "Month" ? "text-left" : "text-right"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyData.map((row, index) => (
                      <tr key={index} className="border-b border-divider last:border-0 hover:bg-surface3 transition-colors">
                        <td className="px-5 py-3 text-[13px] text-text-primary">{row.month}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.online_sale)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.offline_sale)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.expense)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.employee_cost)}</td>
                        <td className="px-5 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(row.advance_taken)}</td>
                        <td className="px-5 py-3 text-[13px] font-semibold text-text-primary text-right">{formatCurrency(row.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-line p-5 shadow-sm">
              <h2 className="text-[13px] font-bold text-text-muted uppercase tracking-wider mb-5">SUMMARY</h2>
              <div className="grid grid-cols-3 gap-4">
                <div className="text-center p-4 bg-surface-hover rounded-xl">
                  <ShoppingCart className="w-5 h-5 text-primary mx-auto mb-2" />
                  <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">Total sales</p>
                  <p className="text-lg font-bold text-text-primary">{formatCurrency(combinedEarning)}</p>
                </div>
                <div className="text-center p-4 bg-surface-hover rounded-xl">
                  <Package className="w-5 h-5 text-info mx-auto mb-2" />
                  <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">Online orders</p>
                  <p className="text-lg font-bold text-text-primary">{topItems.reduce((sum, item) => sum + item.sold, 0)}</p>
                </div>
                <div className="text-center p-4 bg-surface-hover rounded-xl">
                  <BarChart3 className="w-5 h-5 text-success mx-auto mb-2" />
                  <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">Offline orders</p>
                  <p className="text-lg font-bold text-text-primary">0</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-line p-5 shadow-sm">
              <h2 className="text-[13px] font-bold text-text-muted uppercase tracking-wider mb-5">TOP ITEMS</h2>
              <div className="space-y-3">
                {topItems.map((item) => (
                  <div key={item.rank_number} className="flex items-center gap-3 p-3 bg-surface-hover rounded-xl">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <span className="text-[12px] font-bold text-primary">#{item.rank_number}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-text-primary truncate">{item.name}</p>
                      <p className="text-[11px] text-text-muted">{item.sold} sold</p>
                    </div>
                    <span className="text-[13px] font-semibold text-text-primary shrink-0">{formatCurrency(item.revenue)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
