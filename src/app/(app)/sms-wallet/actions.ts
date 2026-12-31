"use server";

// Restaurant SMS Wallet — the restaurant's OWN isolated SMS credit wallet.
//
// Reads go through the authenticated client, so RLS (`private.visible_restaurant`)
// restricts every row to the caller's own restaurant: a member can never see
// another restaurant's wallet, usage or recharges even by tampering with ids.
//
// Writes never touch a balance directly. Charging credits is a service-role
// database RPC (`sms_wallet_credit_recharge`) that only runs after a verified
// PhonePe payment, and creating an order is the service-role
// `sms_wallet_create_recharge_order` with the tenant resolved server-side from
// `current_restaurant_id()` — a browser-supplied restaurant id is never used.

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requirePageLevel } from "@/lib/require-access";
import { createPhonePeCharge, loadPhonePeConfig } from "@/lib/payments/phonepe";

const PAGE = "SMS Wallet";
const MODULE = "SMS Wallet";

export interface SmsWalletSettings {
  smsPerRupee: number;
  minRechargePaise: number;
  maxRechargePaise: number;
  lowBalanceThreshold: number;
  phonepeEnabled: boolean;
}

export interface SmsWalletTransaction {
  id: number;
  type: string;
  delta: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
}

export interface SmsWalletUsage {
  id: string;
  status: string;
  purpose: string;
  credits: number;
  createdAt: string;
}

export interface SmsWalletRecharge {
  id: string;
  amountInPaise: number;
  credits: number;
  smsPerRupee: number;
  status: string;
  merchantOrderId: string;
  createdAt: string;
  creditedAt: string | null;
}

export interface SmsWalletView {
  balance: number;
  lifetimeAllocated: number;
  lifetimePurchased: number;
  lifetimeUsed: number;
  walletStatus: string;
  lowBalance: boolean;
  lastUsedAt: string | null;
  settings: SmsWalletSettings;
  rechargeEnabled: boolean;
  transactions: SmsWalletTransaction[];
  usage: SmsWalletUsage[];
  recharges: SmsWalletRecharge[];
}

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v) || 0);

export async function currentRestaurantId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_restaurant_id");
  return typeof data === "string" ? data : null;
}

async function audit(action: string, metadata: Record<string, unknown>): Promise<void> {
  try {
    const supabase = await createClient();
    const restaurantId = await currentRestaurantId();
    if (!restaurantId) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    await supabase.from("audit_logs").insert({
      actor: user?.email || "Restaurant Admin",
      action,
      module: MODULE,
      restaurant_id: restaurantId,
      status: "success",
      metadata,
    });
  } catch {
    /* audit is best-effort and must never break the primary operation */
  }
}

export async function loadSmsWalletAction(): Promise<{ error?: string; view?: SmsWalletView }> {
  try {
    const supabase = await createClient();

    const [wallet, settings, ledger, usage, recharges] = await Promise.all([
      supabase.from("restaurant_otp_wallets").select("*").maybeSingle(),
      supabase
        .from("sms_wallet_settings")
        .select("sms_per_rupee, min_recharge_paise, max_recharge_paise, low_balance_threshold, phonepe_enabled")
        .maybeSingle(),
      supabase
        .from("restaurant_otp_ledger")
        .select("id, transaction_type, delta, balance_after, note, created_at")
        .order("id", { ascending: false })
        .limit(100),
      supabase
        .from("otp_requests")
        .select("id, status, purpose, credits, cost, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("sms_recharge_orders")
        .select("id, amount_in_paise, credits_to_add, sms_per_rupee, status, merchant_order_id, created_at, credited_at")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (ledger.error) return { error: ledger.error.message };
    if (usage.error) return { error: usage.error.message };
    if (recharges.error) return { error: recharges.error.message };

    // Whether PhonePe is usable is decided server-side (the configured flag AND
    // the presence of charge credentials); the browser only receives a boolean.
    let configured = false;
    if (settings.data?.phonepe_enabled) {
      const { data } = await createServiceRoleClient().rpc("phonepe_configured");
      configured = data === true;
    }

    const rate = settings.data ? num(settings.data.sms_per_rupee) : 1;
    const threshold = settings.data ? num(settings.data.low_balance_threshold) : 0;
    const balance = wallet.data ? num(wallet.data.balance) : 0;

    const view: SmsWalletView = {
      balance,
      lifetimeAllocated: wallet.data ? num(wallet.data.lifetime_allocated) : 0,
      lifetimePurchased: wallet.data ? num(wallet.data.lifetime_purchased) : 0,
      lifetimeUsed: wallet.data ? num(wallet.data.lifetime_used) : 0,
      walletStatus: (wallet.data?.status as string) ?? "active",
      lowBalance: balance <= threshold,
      lastUsedAt: (wallet.data?.last_used_at as string | null) ?? null,
      settings: {
        smsPerRupee: rate,
        minRechargePaise: settings.data ? num(settings.data.min_recharge_paise) : 1000,
        maxRechargePaise: settings.data ? num(settings.data.max_recharge_paise) : 5000000,
        lowBalanceThreshold: threshold,
        phonepeEnabled: Boolean(settings.data?.phonepe_enabled),
      },
      rechargeEnabled: Boolean(settings.data?.phonepe_enabled) && configured,
      transactions: (ledger.data ?? []).map((r) => ({
        id: num(r.id),
        type: (r.transaction_type as string) ?? "adjustment",
        delta: num(r.delta),
        balanceAfter: num(r.balance_after),
        note: (r.note as string | null) ?? null,
        createdAt: r.created_at as string,
      })),
      usage: (usage.data ?? []).map((r) => ({
        id: r.id as string,
        status: r.status as string,
        purpose: (r.purpose as string) ?? "login_verification",
        credits: num(r.credits ?? r.cost),
        createdAt: r.created_at as string,
      })),
      recharges: (recharges.data ?? []).map((r) => ({
        id: r.id as string,
        amountInPaise: num(r.amount_in_paise),
        credits: num(r.credits_to_add),
        smsPerRupee: num(r.sms_per_rupee),
        status: r.status as string,
        merchantOrderId: r.merchant_order_id as string,
        createdAt: r.created_at as string,
        creditedAt: (r.credited_at as string | null) ?? null,
      })),
    };

    return { view };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to load your SMS wallet." };
  }
}

async function siteOrigin(): Promise<string> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    if (!host) return "";
    const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") || host.startsWith("127.") ? "http" : "https");
    return `${proto}://${host}`;
  } catch {
    return "";
  }
}

/**
 * Create a recharge order and a PhonePe charge. The credits are NOT added here:
 * only a verified server-side payment (webhook / status API) credits the wallet,
 * via the idempotent `sms_wallet_credit_recharge` RPC.
 */
export async function createRechargeOrderAction(input: {
  amountRupees: number;
  idempotencyKey: string;
}): Promise<{ error?: string; redirectUrl?: string; orderId?: string; credits?: number }> {
  try {
    await requirePageLevel(PAGE, "edit");

    const restaurantId = await currentRestaurantId();
    if (!restaurantId) return { error: "Your restaurant could not be resolved." };

    const amountRupees = Number(input.amountRupees);
    if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
      return { error: "Enter a valid recharge amount." };
    }
    const amountPaise = Math.round(amountRupees * 100);
    const idempotencyKey = String(input.idempotencyKey ?? "").trim();
    if (!idempotencyKey) return { error: "Something went wrong. Please try again." };

    const supabase = await createClient();
    const { data: settings } = await supabase
      .from("sms_wallet_settings")
      .select("sms_per_rupee, min_recharge_paise, max_recharge_paise, phonepe_enabled")
      .maybeSingle();

    if (!settings?.phonepe_enabled) {
      return { error: "Online recharge is not available yet. Please contact support." };
    }

    const cfg = await loadPhonePeConfig();
    if (!cfg) {
      return { error: "Online recharge is not available yet. Please contact support." };
    }

    // Server-side range validation (never trust the client's number alone).
    const minPaise = num(settings.min_recharge_paise);
    const maxPaise = num(settings.max_recharge_paise);
    if (amountPaise < minPaise || amountPaise > maxPaise) {
      return {
        error: `Enter an amount between ₹${minPaise / 100} and ₹${maxPaise / 100}.`,
      };
    }

    const svc = createServiceRoleClient();
    const { data: created, error: orderErr } = await svc.rpc("sms_wallet_create_recharge_order", {
      p_restaurant_id: restaurantId,
      p_amount_in_paise: amountPaise,
      p_created_by: null,
      p_idempotency_key: idempotencyKey,
    });
    if (orderErr) return { error: "Could not start the recharge. Please try again." };

    const order = (created ?? {}) as {
      status?: string;
      order_id?: string;
      merchant_order_id?: string;
      credits?: number;
      sms_per_rupee?: number;
      min?: number;
      max?: number;
    };

    if (order.status === "out_of_range") {
      return { error: `Enter an amount between ₹${num(order.min) / 100} and ₹${num(order.max) / 100}.` };
    }
    if (order.status === "too_small") {
      return { error: "That amount is too small for even one SMS credit." };
    }
    if (!order.order_id || !order.merchant_order_id) {
      return { error: "Could not start the recharge. Please try again." };
    }

    // Replay safety: an order that already has a charge returns the same
    // checkout link instead of opening a second charge.
    const { data: existing } = await svc
      .from("sms_recharge_orders")
      .select("id, status, credits_to_add, metadata")
      .eq("id", order.order_id)
      .maybeSingle();

    if (existing) {
      if (existing.status === "credited") {
        return { error: "This recharge is already complete." };
      }
      const meta = (existing.metadata ?? {}) as { redirect_url?: string };
      if (meta.redirect_url && order.status === "replay") {
        return {
          redirectUrl: meta.redirect_url,
          orderId: String(existing.id),
          credits: num(existing.credits_to_add),
        };
      }
    }

    const origin = await siteOrigin();
    if (!origin) return { error: "Could not determine the return URL for the payment." };

    const charge = await createPhonePeCharge(cfg, {
      merchantOrderId: order.merchant_order_id,
      amountInPaise: amountPaise,
      redirectUrl: `${origin}/sms-wallet?order=${order.order_id}`,
    });

    if (!charge.ok) {
      await svc
        .from("sms_recharge_orders")
        .update({ status: "failed", failure_reason: charge.error.slice(0, 500), updated_at: new Date().toISOString() })
        .eq("id", order.order_id);
      return { error: charge.error };
    }

    await svc
      .from("sms_recharge_orders")
      .update({
        status: "initiated",
        metadata: { provider_order_id: charge.providerOrderId, redirect_url: charge.redirectUrl },
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.order_id);

    await audit("SMS wallet recharge created", {
      orderId: order.order_id,
      merchantOrderId: order.merchant_order_id,
      amountInPaise: amountPaise,
      credits: num(order.credits),
      smsPerRupee: num(order.sms_per_rupee),
      provider: "phonepe",
    });

    return {
      redirectUrl: charge.redirectUrl,
      orderId: order.order_id,
      credits: num(order.credits),
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to start the recharge." };
  }
}
