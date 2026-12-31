import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getPhonePeOrderStatus, loadPhonePeConfig, verifyWebhookAuth } from "@/lib/payments/phonepe";

/**
 * PhonePe Payment Gateway webhook (S2S callback) for SMS-wallet recharge.
 *
 * Crediting rules:
 *   * The wallet is resolved from the INTERNAL order row (via merchantOrderId),
 *     never from the request body — a webhook can only ever credit the order's
 *     own restaurant.
 *   * Authentication is verified first; an unverifiable callback is rejected.
 *   * Payment state is confirmed server-side against PhonePe's Order Status API,
 *     not trusted from the callback alone.
 *   * Crediting is idempotent: a replayed webhook credits exactly once.
 *
 * A 2xx acknowledges the event; 401 rejects auth; 502 asks PhonePe to retry when
 * we could not reach PhonePe's status API (crediting is safe to retry).
 */

export const dynamic = "force-dynamic";

type PhonePeWebhookPayload = {
  event?: string;
  payload?: {
    orderId?: string;
    merchantId?: string;
    merchantOrderId?: string;
    state?: string;
    amount?: number;
    paymentDetails?: { transactionId?: string; state?: string }[];
  };
};

function ok(body: Record<string, unknown> = {}) {
  return Response.json({ received: true, ...body }, { status: 200 });
}

async function audit(restaurantId: string | null, action: string, metadata: Record<string, unknown>) {
  try {
    await createServiceRoleClient().from("audit_logs").insert({
      actor: "phonepe-webhook",
      action,
      module: "SMS Wallet",
      restaurant_id: restaurantId,
      status: "success",
      metadata,
    });
  } catch {
    /* audit is best-effort */
  }
}

export async function POST(request: Request) {
  const rawBody = await request.text();

  const cfg = await loadPhonePeConfig();
  if (!cfg) {
    // Not configured: never credit anything. PhonePe will keep retrying; once
    // credentials are added the same event verifies and credits.
    return Response.json({ error: "Payment provider is not configured." }, { status: 503 });
  }

  const auth = verifyWebhookAuth(cfg, request, rawBody);
  if (!auth.ok) {
    // Safe operational log only: no body, no header value, no secret.
    console.warn("[phonepe-webhook] rejected:", auth.reason);
    return Response.json({ error: "Invalid webhook authentication." }, { status: 401 });
  }

  let body: PhonePeWebhookPayload;
  try {
    body = JSON.parse(rawBody) as PhonePeWebhookPayload;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const event = String(body.event ?? "");
  const payload = body.payload ?? {};
  const merchantOrderId = String(payload.merchantOrderId ?? payload.orderId ?? "").trim();
  const state = String(payload.state ?? "").toUpperCase();
  const bodyAmount = typeof payload.amount === "number" ? payload.amount : null;

  if (!merchantOrderId) return ok({ ignored: "no merchant order id" });

  const svc = createServiceRoleClient();
  const { data: order } = await svc
    .from("sms_recharge_orders")
    .select("id, restaurant_id, amount_in_paise, status, provider_transaction_id")
    .eq("merchant_order_id", merchantOrderId)
    .maybeSingle();

  if (!order) {
    // Unknown order: acknowledge so PhonePe stops retrying, record nothing.
    console.warn("[phonepe-webhook] unknown order");
    return ok({ ignored: "unknown order" });
  }

  const restaurantId = order.restaurant_id as string;

  // The merchant id in the payload, when present, must be ours.
  if (payload.merchantId && String(payload.merchantId) !== cfg.merchantId) {
    await audit(restaurantId, "PhonePe webhook rejected (merchant mismatch)", { merchantOrderId });
    return Response.json({ error: "Merchant mismatch." }, { status: 401 });
  }

  // Already credited -> idempotent acknowledgement.
  if (order.status === "credited") return ok({ status: "already_credited" });

  if (event === "checkout.order.failed" || state === "FAILED") {
    await svc
      .from("sms_recharge_orders")
      .update({ status: "failed", failure_reason: "PhonePe reported a failed order", updated_at: new Date().toISOString() })
      .eq("id", order.id);
    await audit(restaurantId, "PhonePe payment failed", { merchantOrderId, amountInPaise: order.amount_in_paise });
    return ok({ status: "failed" });
  }

  if (event && event !== "checkout.order.completed") {
    // Refund and other events do not affect a recharge order here.
    return ok({ ignored: event });
  }

  // Confirm the payment server-side; never credit from the callback alone.
  const status = await getPhonePeOrderStatus(cfg, merchantOrderId);
  if (!status) {
    // Could not verify right now: ask PhonePe to retry. Crediting is idempotent.
    await audit(restaurantId, "PhonePe payment pending verification", { merchantOrderId });
    return Response.json({ error: "Payment status could not be verified yet." }, { status: 502 });
  }

  if (status.state.toUpperCase() !== "COMPLETED") {
    await svc
      .from("sms_recharge_orders")
      .update({ status: "failed", failure_reason: `PhonePe state ${status.state}`, updated_at: new Date().toISOString() })
      .eq("id", order.id);
    await audit(restaurantId, "PhonePe payment not completed", { merchantOrderId, state: status.state });
    return ok({ status: status.state.toLowerCase() });
  }

  const paidAmount = status.amount ?? bodyAmount;
  const transactionId = status.transactionId ?? payload.paymentDetails?.[0]?.transactionId ?? null;

  const { data: credited, error: creditErr } = await svc.rpc("sms_wallet_credit_recharge", {
    p_order_id: order.id,
    p_provider_transaction_id: transactionId,
    p_amount_in_paise: paidAmount,
  });
  if (creditErr) {
    console.error("[phonepe-webhook] credit rpc failed");
    return Response.json({ error: "Could not credit the wallet." }, { status: 502 });
  }

  const result = (credited ?? {}) as { status?: string; credits?: number; balance?: number };

  if (result.status === "amount_mismatch") {
    await svc
      .from("sms_recharge_orders")
      .update({ status: "failed", failure_reason: "Paid amount did not match the order", updated_at: new Date().toISOString() })
      .eq("id", order.id);
    await audit(restaurantId, "PhonePe amount mismatch", { merchantOrderId });
    return ok({ status: "amount_mismatch" });
  }

  if (result.status === "ok" || result.status === "replay") {
    await audit(restaurantId, "PhonePe payment credited", {
      merchantOrderId,
      credits: result.credits ?? 0,
      balance: result.balance ?? 0,
      amountInPaise: order.amount_in_paise,
    });
    return ok({ status: result.status });
  }

  await audit(restaurantId, "PhonePe webhook ignored", { merchantOrderId, orderStatus: order.status });
  return ok({ status: result.status ?? "ignored" });
}
