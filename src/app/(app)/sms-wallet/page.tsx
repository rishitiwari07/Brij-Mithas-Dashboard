"use client";

import {
  AlertTriangle,
  CreditCard,
  IndianRupee,
  MessageSquare,
  Receipt,
  RefreshCcw,
  Send,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Btn, IconBtn } from "@/components/ui/Btn";
import { Card, StatCard } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState, ErrorState, SkeletonPage } from "@/components/ui/States";
import { creditsForPaise, paiseToRupeeLabel, rupeesInputToPaise } from "@infra/otp/smsWallet";
import { cn } from "@/lib/utils";
import {
  createRechargeOrderAction,
  loadSmsWalletAction,
  type SmsWalletView,
} from "./actions";

const fmt = (d: string) =>
  new Date(d).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function SmsWalletPage() {
  const [view, setView] = useState<SmsWalletView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad" | "info"; text: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [recharging, setRecharging] = useState(false);

  const load = useCallback(async () => {
    const res = await loadSmsWalletAction();
    if (res.view) {
      setView(res.view);
      setError(null);
      setAmount((prev) => prev || String(res.view!.settings.minRechargePaise / 100));
    } else {
      setError(res.error ?? "Failed to load your SMS wallet.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSmsWalletAction()
      .then((res) => {
        if (cancelled) return;
        if (res.view) {
          setView(res.view);
          setError(null);
          setAmount((prev) => prev || String(res.view!.settings.minRechargePaise / 100));
          // Surface the PhonePe return state once, then clean the URL.
          const params = new URLSearchParams(window.location.search);
          if (params.get("order")) {
            setNotice({
              tone: "info",
              text: "Your payment is being verified. Credits appear here as soon as the payment is confirmed.",
            });
            window.history.replaceState({}, "", window.location.pathname);
          }
        } else {
          setError(res.error ?? "Failed to load your SMS wallet.");
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Failed to load your SMS wallet.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const paise = useMemo(() => rupeesInputToPaise(amount), [amount]);
  const preview = view && paise ? creditsForPaise(paise, view.settings.smsPerRupee) : 0;

  const submit = async () => {
    if (!view || !paise) return;
    setRecharging(true);
    setNotice(null);
    const res = await createRechargeOrderAction({
      amountRupees: paise / 100,
      idempotencyKey: crypto.randomUUID(),
    });
    if (res.error || !res.redirectUrl) {
      setRecharging(false);
      setNotice({ tone: "bad", text: res.error ?? "Could not start the recharge." });
      return;
    }
    window.location.href = res.redirectUrl;
  };

  if (loading && !view) return <SkeletonPage />;
  if (error && !view) {
    return (
      <ErrorState
        title="Could not load SMS wallet"
        description={error}
        action={<Btn icon={RefreshCcw} onClick={() => void load()}>Retry</Btn>}
      />
    );
  }
  if (!view) return null;

  const totalCredits = view.lifetimeAllocated + view.lifetimePurchased;
  const zero = view.balance <= 0;
  const low = !zero && view.lowBalance;
  const bannerTone = zero ? "bad" : low ? "warn" : "ok";

  return (
    <div>
      <PageHeader
        title="SMS Wallet"
        description="Your restaurant's SMS credits. One OTP SMS delivered costs one credit."
        actions={<IconBtn label="Refresh" icon={RefreshCcw} onClick={() => void load()} />}
      />

      {notice && (
        <div
          className={cn(
            "notice mb-5 rounded-2xl border px-4 py-3 text-[13px] font-semibold",
            notice.tone === "ok" && "border-success/40 bg-success/10 text-success",
            notice.tone === "bad" && "border-danger/40 bg-danger/10 text-danger",
            notice.tone === "info" && "border-brandline bg-brandsoft text-brand",
          )}
        >
          {notice.text}
        </div>
      )}

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Available SMS" value={String(view.balance)} icon={Wallet} tone="green" />
        <StatCard title="SMS used" value={String(view.lifetimeUsed)} icon={Send} tone="orange" />
        <StatCard title="Total credits" value={String(totalCredits)} icon={Receipt} tone="purple" />
        <StatCard title="Purchased" value={String(view.lifetimePurchased)} icon={IndianRupee} tone="blue" />
      </div>

      {/* Balance state */}
      <div
        className={cn(
          "notice mt-4 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-[13px] font-semibold",
          bannerTone === "ok" && "border-success/30 bg-success/5 text-success",
          bannerTone === "warn" && "border-orange/40 bg-orange/10 text-orange",
          bannerTone === "bad" && "border-danger/40 bg-danger/10 text-danger",
        )}
      >
        {bannerTone === "ok" ? (
          <span>Balance healthy — OTP login SMS will be delivered.</span>
        ) : bannerTone === "warn" ? (
          <span className="flex items-center gap-2">
            <AlertTriangle size={15} /> Low balance — recharge soon to keep OTP login working.
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <AlertTriangle size={15} /> Wallet empty — OTP login SMS cannot be sent until you recharge.
          </span>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Recharge */}
        <Card className="p-5 lg:col-span-1">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brandsoft text-brand">
              <CreditCard size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-ink">Recharge</h3>
          </div>

          <Field
            label="Amount (₹)"
            description={`Rate: ₹1 = ${view.settings.smsPerRupee} SMS`}
            type="number"
            min={view.settings.minRechargePaise / 100}
            step={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={!view.rechargeEnabled}
          />

          <div className="mt-3 rounded-2xl border border-line bg-surface3 px-4 py-3 text-[12.5px] text-ink2">
            {paise
              ? `You'll receive ${preview} SMS for ₹${amount}.`
              : "Enter an amount to see the SMS credits."}
          </div>

          <div className="mt-4">
            <Btn
              icon={CreditCard}
              loading={recharging}
              disabled={!view.rechargeEnabled || !paise || preview < 1}
              onClick={() => void submit()}
              className="w-full"
            >
              Recharge with PhonePe
            </Btn>
          </div>

          {!view.rechargeEnabled && (
            <p className="mt-2 text-[12px] text-muted">
              Online recharge isn&apos;t available yet. Please contact support to add credits.
            </p>
          )}
        </Card>

        {/* Usage */}
        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brandsoft text-brand">
              <Send size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-ink">OTP usage</h3>
          </div>
          {view.usage.length === 0 ? (
            <EmptyState
              icon={Send}
              title="No OTP SMS yet"
              description="Login OTP messages sent to your team will appear here."
            />
          ) : (
            <ul className="max-h-[320px] divide-y divide-line overflow-y-auto">
              {view.usage.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                  <span className="text-muted">{fmt(u.createdAt)}</span>
                  <span className="flex items-center gap-3">
                    <span className="text-ink2">{u.credits} credit{u.credits === 1 ? "" : "s"}</span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                        u.status === "sent" && "bg-success/10 text-success",
                        u.status === "reserved" && "bg-brandsoft text-brand",
                        u.status === "failed" && "bg-danger/10 text-danger",
                        u.status === "released" && "bg-surface3 text-muted",
                      )}
                    >
                      {u.status}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Transaction history */}
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brandsoft text-brand">
              <Receipt size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-ink">Transaction history</h3>
          </div>
          {view.transactions.length === 0 ? (
            <EmptyState icon={Receipt} title="No transactions yet" description="Credits and usage will show here." />
          ) : (
            <div className="max-h-[360px] overflow-y-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="text-muted">
                  <tr>
                    <th className="py-2 font-semibold">Date</th>
                    <th className="py-2 font-semibold">Type</th>
                    <th className="py-2 text-right font-semibold">Credits</th>
                    <th className="py-2 text-right font-semibold">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {view.transactions.map((t) => (
                    <tr key={t.id} className="border-t border-line">
                      <td className="py-2 text-muted">{fmt(t.createdAt)}</td>
                      <td className="py-2 capitalize text-ink2">{t.type.replace(/_/g, " ")}</td>
                      <td
                        className={cn(
                          "py-2 text-right font-semibold tabular-nums",
                          t.delta > 0 ? "text-success" : t.delta < 0 ? "text-danger" : "text-muted",
                        )}
                      >
                        {t.delta > 0 ? "+" : ""}
                        {t.delta}
                      </td>
                      <td className="py-2 text-right tabular-nums text-ink2">{t.balanceAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Recharge history */}
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brandsoft text-brand">
              <IndianRupee size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-ink">Recharge history</h3>
          </div>
          {view.recharges.length === 0 ? (
            <EmptyState icon={MessageSquare} title="No recharges yet" description="Your PhonePe recharges will appear here." />
          ) : (
            <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
              {view.recharges.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">₹{paiseToRupeeLabel(r.amountInPaise)}</div>
                    <div className="truncate text-muted">
                      {fmt(r.createdAt)} · {r.credits} SMS
                    </div>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold capitalize",
                      r.status === "credited" && "bg-success/10 text-success",
                      (r.status === "pending" || r.status === "initiated" || r.status === "paid") && "bg-brandsoft text-brand",
                      r.status === "failed" && "bg-danger/10 text-danger",
                      (r.status === "expired" || r.status === "cancelled") && "bg-surface3 text-muted",
                    )}
                  >
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
