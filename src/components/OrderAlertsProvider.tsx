"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { updateOrderStatus } from "@/app/(app)/orders/actions";
import { getOrderAlertsConfig } from "@/lib/order-alerts/actions";
import { normalizeAnnouncementLang } from "@/lib/order-alerts/announcement";
import { createHandledStore, type HandledStore } from "@/lib/order-alerts/handled-store";
import { enqueueIncoming, removeIncoming } from "@/lib/order-alerts/incoming-queue";
import {
  getDemoPlayer,
  getOrderAlertsEngine,
  ORDER_ALERTS_LANGUAGE_EVENT,
  ORDER_ALERTS_MODE_EVENT,
} from "@/lib/order-alerts/singleton";
import { probeAudio, startRing, stopRing, unlockAudio } from "@/lib/order-alerts/sound";
import { toOrderNotificationMode, type OrderAlertOrder, type OrderNotificationMode } from "@/lib/order-alerts/types";

/**
 * App-level order notification controller — mounted once in the protected
 * layout, outside the page tree, so it survives navigation.
 *
 * It owns the ONE extra Realtime channel dedicated to alerting (INSERT events
 * on `orders`, RLS-scoped server-side to this restaurant). The Orders page
 * keeps its own existing channel for list refresh; the two serve different
 * purposes. Events flow into the engine singleton, which does dedup,
 * eligibility, the chime and the announcement queue.
 *
 * Audio readiness is probed on mount; the first click/keypress anywhere on the
 * dashboard unlocks it silently. Browser autoplay policy means sound cannot be
 * guaranteed before that gesture, but order sound is always on: there is no
 * enable/silent switch on the dashboard and no unlock prompt is shown.
 */

type AudioState = "checking" | "locked" | "ready";

interface OrderAlertsContextValue {
  mode: OrderNotificationMode;
  /** True when the selected mode's voice announcements cannot work here. */
  speechSupported: boolean;
  audioReady: boolean;
  /**
   * Attempt an audio unlock, resolving true only when it really worked. The
   * Settings demos call this from their own click gesture before playing.
   */
  ensureAudio: () => Promise<boolean>;
}

const OrderAlertsContext = createContext<OrderAlertsContextValue>({
  mode: "ring",
  speechSupported: true,
  audioReady: true,
  ensureAudio: () => Promise.resolve(true),
});

export function useOrderAlertsStatus(): OrderAlertsContextValue {
  return useContext(OrderAlertsContext);
}

/** Coerce a realtime row into the narrow shape the engine understands. */
function toAlertOrder(row: Record<string, unknown>): OrderAlertOrder {
  const num = (value: unknown): number | null =>
    typeof value === "number" || typeof value === "string"
      ? Number.isFinite(Number(value))
        ? Number(value)
        : null
      : null;
  return {
    id: String(row.id ?? ""),
    order_code: typeof row.order_code === "string" ? row.order_code : null,
    status: typeof row.status === "string" ? row.status : "",
    source: typeof row.source === "string" ? row.source : null,
    items: Array.isArray(row.items) ? (row.items as OrderAlertOrder["items"]) : [],
    total: num(row.total),
    final_total: num(row.final_total),
    payment_method:
      typeof row.payment_method === "string" ? row.payment_method : null,
    payment_status:
      typeof row.payment_status === "string" ? row.payment_status : null,
  };
}

/** An arriving order kept in enough detail to render the action popup. */
interface IncomingOrder {
  id: string;
  order_code: string;
  customer_name: string;
  customer_mobile: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  total: number | null;
  final_total: number | null;
  payment_method: string | null;
  payment_status: string | null;
}

function toIncomingOrder(row: Record<string, unknown>): IncomingOrder {
  const num = (value: unknown): number | null =>
    typeof value === "number" || typeof value === "string"
      ? Number.isFinite(Number(value))
        ? Number(value)
        : null
      : null;
  const items = Array.isArray(row.items)
    ? (row.items as Array<Record<string, unknown>>).map((item) => ({
        name: typeof item?.name === "string" ? item.name : "Item",
        quantity: num(item?.quantity) ?? 1,
        price: num(item?.price) ?? 0,
      }))
    : [];
  return {
    id: String(row.id ?? ""),
    order_code: typeof row.order_code === "string" ? row.order_code : "",
    customer_name:
      typeof row.customer_name === "string" && row.customer_name
        ? row.customer_name
        : "Customer",
    customer_mobile:
      typeof row.customer_mobile === "string" ? row.customer_mobile : "",
    items,
    total: num(row.total),
    final_total: num(row.final_total),
    payment_method:
      typeof row.payment_method === "string" ? row.payment_method : null,
    payment_status:
      typeof row.payment_status === "string" ? row.payment_status : null,
  };
}

export default function OrderAlertsProvider({ children }: { children: ReactNode }) {
  const engine = getOrderAlertsEngine();
  const [mode, setModeState] = useState<OrderNotificationMode>(engine.getMode());
  const [speechSupported, setSpeechSupported] = useState(true);
  const [audioState, setAudioState] = useState<AudioState>("checking");
  const enablingRef = useRef(false);

  // Orders waiting for an Accept / Reject / Skip decision in the popup. The
  // first entry is shown; handling it reveals the next.
  const [incoming, setIncoming] = useState<IncomingOrder[]>([]);
  const [actingAction, setActingAction] = useState<"accept" | "reject" | null>(null);
  const acting = actingAction !== null;
  const [actionError, setActionError] = useState("");

  // Orders whose urgent ring is still playing: the chime loops until every one
  // is handled (accepted/rejected) or the 2-minute window ends.
  const ringingIds = useRef<Set<string>>(new Set());
  const ringTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopRinging = useCallback(() => {
    if (ringTimer.current !== null) {
      clearTimeout(ringTimer.current);
      ringTimer.current = null;
    }
    ringingIds.current.clear();
    stopRing();
  }, []);

  const markOrderHandled = useCallback(
    (orderId: string) => {
      if (!ringingIds.current.delete(orderId)) return;
      if (ringingIds.current.size === 0) stopRinging();
    },
    [stopRinging]
  );

  const dismissIncoming = useCallback((orderId: string) => {
    setIncoming((prev) => removeIncoming(prev, orderId));
  }, []);

  // Durable handled memory (localStorage): survives reloads so a handled order
  // is never alerted again. Unhandled orders are never suppressed.
  const handledRef = useRef<HandledStore | null>(null);
  const getHandled = useCallback((): HandledStore => {
    if (!handledRef.current) {
      let storage: Storage | null = null;
      try {
        storage = window.localStorage;
      } catch {
        storage = null; // storage disabled: dedupe still works for this page
      }
      handledRef.current = createHandledStore(storage);
    }
    return handledRef.current;
  }, []);

  const handleIncoming = useCallback(
    async (order: IncomingOrder, action: "accept" | "reject") => {
      setActingAction(action);
      setActionError("");
      try {
        // Same transitions as the Orders page: accept → preparing, reject → rejected.
        await updateOrderStatus(order.id, action === "accept" ? "preparing" : "rejected");
        getHandled().mark(order.id);
        dismissIncoming(order.id);
        markOrderHandled(order.id);
      } catch (e) {
        setActionError(e instanceof Error ? e.message : "Could not update this order.");
      } finally {
        setActingAction(null);
      }
    },
    [dismissIncoming, getHandled, markOrderHandled]
  );

  const skipIncoming = useCallback(
    (order: IncomingOrder) => {
      setActionError("");
      getHandled().mark(order.id);
      dismissIncoming(order.id);
      // Skip silences this order only; the ring keeps going for any other
      // unhandled order until its own window ends.
      markOrderHandled(order.id);
    },
    [dismissIncoming, getHandled, markOrderHandled]
  );

  // Load the saved mode + currency once per browser session. A failed read
  // keeps the default — the dashboard never blocks on this.
  useEffect(() => {
    let cancelled = false;
    getOrderAlertsConfig().then((config) => {
      if (cancelled) return;
      engine.setCurrency(config.currency);
      engine.setLanguage(config.language);
      engine.setMode(config.mode);
      setModeState(config.mode);
      setSpeechSupported(engine.isSpeechSupported());
    });
    return () => {
      cancelled = true;
    };
  }, [engine]);

  // Settings page announces a saved mode change; apply it without a reload.
  useEffect(() => {
    const onModeChanged = (event: Event) => {
      const next = toOrderNotificationMode((event as CustomEvent<string>).detail);
      // A mode switch cancels any playing demo safely (documented policy).
      getDemoPlayer().stop();
      engine.setMode(next);
      setModeState(next);
      setSpeechSupported(engine.isSpeechSupported());
    };
    window.addEventListener(ORDER_ALERTS_MODE_EVENT, onModeChanged);
    return () => window.removeEventListener(ORDER_ALERTS_MODE_EVENT, onModeChanged);
  }, [engine]);

  // Settings page announces a saved workspace language; future real orders speak
  // it without a reload. Queued announcements pick it up at speak time.
  useEffect(() => {
    const onLanguageChanged = (event: Event) => {
      engine.setLanguage(normalizeAnnouncementLang((event as CustomEvent<string>).detail));
    };
    window.addEventListener(ORDER_ALERTS_LANGUAGE_EVENT, onLanguageChanged);
    return () => window.removeEventListener(ORDER_ALERTS_LANGUAGE_EVENT, onLanguageChanged);
  }, [engine]);

  // Audio readiness: an honest probe after a reload, then a clear gesture path.
  useEffect(() => {
    let cancelled = false;
    probeAudio().then((ready) => {
      if (!cancelled) setAudioState(ready ? "ready" : "locked");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Any first interaction on the dashboard counts as the gesture browsers need;
  // after that alerts are unlocked for the rest of the session, silently.
  useEffect(() => {
    if (audioState === "ready") return;
    const onGesture = () => {
      void unlockAudio().then((ok) => {
        if (ok) setAudioState("ready");
      });
    };
    window.addEventListener("pointerdown", onGesture, { once: true, capture: true });
    window.addEventListener("keydown", onGesture, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture, { capture: true });
      window.removeEventListener("keydown", onGesture, { capture: true });
    };
  }, [audioState]);

  const ensureAudio = useCallback((): Promise<boolean> => {
    if (enablingRef.current) return Promise.resolve(audioState === "ready");
    enablingRef.current = true;
    return unlockAudio()
      .then((ok) => {
        if (ok) {
          setAudioState("ready");
          // Confirm out loud — only claim readiness once it is real.
          if (!engine.isSpeechSupported()) setSpeechSupported(false);
        }
        return ok;
      })
      .finally(() => {
        enablingRef.current = false;
      });
  }, [engine, audioState]);

  // A blocked browser keeps the ring silent until a gesture unlocks audio. The
  // popup's "enable sound" button is that gesture: unlock, then restart the ring
  // for whatever is still waiting so the alert is actually heard.
  const enableSound = useCallback(async () => {
    const ok = await ensureAudio();
    if (!ok || incoming.length === 0) return;
    for (const order of incoming) ringingIds.current.add(order.id);
    startRing();
    if (ringTimer.current !== null) clearTimeout(ringTimer.current);
    ringTimer.current = setTimeout(() => stopRinging(), 120_000);
  }, [ensureAudio, incoming, stopRinging]);

  // The single alerting subscription. INSERT covers COD/legacy orders. Online
  // orders are inserted as `pending` and only become alert-worthy when the
  // payment webhook flips them to `paid` (an UPDATE) — the engine's seen-set
  // and eligibility rules stop duplicates and every other event.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const cleanupFns: Array<() => void> = [];
    let active = true;

    // Imported lazily so the provider itself stays SSR-safe.
    void import("@/lib/supabase/client").then(async ({ createClient }) => {
      if (!active) return;
      const supabase = createClient();
      // The session is hydrated from cookies asynchronously right after load,
      // and this provider mounts very early: an RPC fired before hydration runs
      // as anon and returns null. Wait for the session, then retry the trusted
      // restaurant lookup instead of silently giving up on the first null.
      try {
        await supabase.auth.getSession();
      } catch {
        /* fall through to the RPC check */
      }
      let rid: unknown = null;
      for (let attempt = 0; active && attempt < 3; attempt++) {
        const { data } = await supabase.rpc("current_restaurant_id");
        rid = data;
        if (typeof rid === "string" && rid) break;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (!active) return;
      if (typeof rid !== "string" || !rid) {
        if (process.env.NODE_ENV !== "production") {
          console.warn("[order-alerts] no restaurant resolved; realtime alerts stay off");
        }
        return;
      }

      const announceIfEligible = (row: Record<string, unknown>) => {
        const id = String(row.id ?? "");
        // Durable handled memory: an order staff already accepted/rejected/
        // skipped must never alert again, even after a reload.
        if (!id || getHandled().has(id)) return;
        // Policy: a REAL order always wins. Cancel any playing demo first,
        // then process the real alert normally — never lost, never duplicated
        // (demos never touch the engine's queue or seen-set).
        getDemoPlayer().stop();
        const accepted = engine.processOrder(toAlertOrder(row));
        if (process.env.NODE_ENV !== "production") {
          console.warn(`[order-alerts] order ${id} accepted=${accepted}`);
        }
        if (!accepted) return;
        // Action popup: one card per arriving order, on every dashboard page.
        setIncoming((prev) => enqueueIncoming(prev, toIncomingOrder(row)));
        if (process.env.NODE_ENV !== "production") {
          console.warn(`[order-alerts] action popup queued for order ${id}`);
        }
        // Urgent ring: loops for up to 2 minutes, or until this order is
        // accepted/rejected (handled by the UPDATE listener below).
        ringingIds.current.add(id);
        startRing();
        if (ringTimer.current !== null) clearTimeout(ringTimer.current);
        ringTimer.current = setTimeout(() => stopRinging(), 120_000);
      };

      // Fallback sync: recovers events the websocket missed (reconnect,
      // background tab, offline). Both Realtime and this query feed the same
      // engine and queue, whose id dedupe makes the alert exactly-once.
      // The 30 s backdate tolerates clock skew; older orders are never replayed.
      const since = new Date(Date.now() - 30_000).toISOString();
      let syncing = false;
      const syncMissedOrders = () => {
        if (!active || syncing) return;
        syncing = true;
        void (async () => {
          try {
            const { data, error } = await supabase
              .from("orders")
              .select("*")
              .eq("status", "new")
              .gt("created_at", since)
              .order("created_at", { ascending: true })
              .limit(20);
            if (error) {
              if (process.env.NODE_ENV !== "production") {
                console.warn(`[order-alerts] fallback sync failed: ${error.message}`);
              }
              return;
            }
            if (!active || !data) return;
            for (const row of data) announceIfEligible(row as Record<string, unknown>);
          } finally {
            syncing = false;
          }
        })();
      };
      const pollId = setInterval(syncMissedOrders, 30_000);
      cleanupFns.push(() => clearInterval(pollId));

      // Recover immediately when connectivity returns or the tab comes back.
      const onOnline = () => syncMissedOrders();
      const onVisible = () => {
        if (document.visibilityState === "visible") syncMissedOrders();
      };
      window.addEventListener("online", onOnline);
      document.addEventListener("visibilitychange", onVisible);
      cleanupFns.push(() => window.removeEventListener("online", onOnline));
      cleanupFns.push(() => document.removeEventListener("visibilitychange", onVisible));

      const channel = supabase
        .channel("order-alerts")
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "orders", filter: `restaurant_id=eq.${rid}` },
          (payload) => {
            const row = (payload as unknown as { new?: Record<string, unknown> }).new;
            if (row) announceIfEligible(row);
          }
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "orders", filter: `restaurant_id=eq.${rid}` },
          (payload) => {
            const row = (payload as unknown as { new?: Record<string, unknown> }).new;
            if (!row) return;
            const id = String(row.id ?? "");
            const status = typeof row.status === "string" ? row.status : "";
            // Accepted (preparing), rejected, cancelled… any move away from
            // `new` means the order no longer needs to ring or ask for action.
            if (id && status && status !== "new") {
              markOrderHandled(id);
              dismissIncoming(id);
              return;
            }
            // Payment just confirmed for an online order: NOW it is a real
            // order for the restaurant. Later updates are deduped by the
            // engine's seen-set.
            if (status === "new" && row.payment_status === "paid") {
              announceIfEligible(row);
            }
          }
        )
        .subscribe((status) => {
          if (process.env.NODE_ENV !== "production") {
            console.warn(`[order-alerts] realtime channel: ${status}`);
          }
          // A (re)join may have missed events while disconnected.
          if (status === "SUBSCRIBED") syncMissedOrders();
        });
      cleanupFns.push(() => {
        supabase.removeChannel(channel);
      });
    });

    return () => {
      active = false;
      for (const fn of cleanupFns) fn();
      stopRinging();
    };
  }, [engine, markOrderHandled, stopRinging, dismissIncoming, getHandled]);

  const value: OrderAlertsContextValue = {
    mode,
    speechSupported,
    audioReady: audioState === "ready",
    ensureAudio,
  };

  const activeIncoming = incoming[0] ?? null;
  const amount = activeIncoming?.final_total ?? activeIncoming?.total ?? 0;
  const paymentLabel = activeIncoming
    ? activeIncoming.payment_method === "cod"
      ? "COD"
      : activeIncoming.payment_method === "online"
        ? activeIncoming.payment_status === "paid"
          ? "PAID ONLINE"
          : "ONLINE · PENDING"
        : activeIncoming.payment_method
    : null;
  const paymentTone =
    activeIncoming?.payment_method === "cod"
      ? "bg-warning-light text-warning"
      : activeIncoming?.payment_status === "paid"
        ? "bg-success-light text-success"
        : "bg-info-light text-info";

  // Temporary diagnostic: proves the popup actually reached the screen.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && activeIncoming) {
      console.warn(
        `[order-alerts] action popup on screen for order ${activeIncoming.id} (${incoming.length} waiting)`
      );
    }
  }, [activeIncoming, incoming.length]);

  return (
    <OrderAlertsContext.Provider value={value}>
      {children}
      {activeIncoming && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[8px] animate-in" />
          <div
            className="relative bg-white rounded-2xl shadow-pop max-h-[85vh] flex flex-col animate-in overflow-hidden w-[calc(100vw-24px)] sm:w-[min(650px,calc(100vw-32px))] max-w-[650px] mx-auto"
          >
            <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-divider">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold tracking-wide text-brand">NEW ORDER</p>
                <h2 className="text-[16px] font-semibold text-text-primary truncate">
                  #{activeIncoming.order_code}
                </h2>
              </div>
              <span className="shrink-0 px-2 py-0.5 text-[9px] font-semibold rounded-full bg-info-light text-info">
                {incoming.length > 1 ? `${incoming.length} WAITING` : "ACTION NEEDED"}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-text-primary truncate">
                    {activeIncoming.customer_name}
                  </p>
                  {activeIncoming.customer_mobile && (
                    <p className="text-[12px] text-text-muted truncate">
                      {activeIncoming.customer_mobile}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {paymentLabel && (
                    <span className={`px-1.5 py-0.5 text-[9px] font-semibold rounded ${paymentTone}`}>
                      {paymentLabel}
                    </span>
                  )}
                  <span className="text-[14px] font-bold text-text-primary">
                    ₹{amount.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="space-y-1 rounded-xl bg-surface2/60 px-2.5 py-2">
                {activeIncoming.items.map((item, index) => (
                  <div key={index} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[14px] font-semibold text-text-primary w-5 text-right shrink-0">
                        {item.quantity}
                      </span>
                      <span className="text-[14px] text-text-secondary truncate">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-[14px] font-medium text-text-primary shrink-0">
                      ₹{(item.quantity * item.price).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              {actionError && (
                <p className="text-[11px] font-medium text-danger">{actionError}</p>
              )}
            </div>

            <div className="px-5 py-3 border-t border-divider space-y-2">
              {audioState !== "ready" && (
                <button
                  onClick={() => void enableSound()}
                  className="w-full py-2 text-[12px] font-semibold rounded-lg border border-warning/30 bg-warning-light text-warning"
                >
                  Sound is blocked by the browser — tap to enable
                </button>
              )}
              <div className="flex gap-1.5">
                <button
                  disabled={acting}
                  onClick={() => skipIncoming(activeIncoming)}
                  className="flex-1 py-2 text-[14px] font-medium border border-line bg-surface text-ink hover:bg-surface3 rounded-lg transition-colors disabled:opacity-50"
                >
                  Skip
                </button>
                <button
                  disabled={acting}
                  onClick={() => void handleIncoming(activeIncoming, "reject")}
                  className="flex-1 py-2 text-[14px] font-medium text-danger bg-white border border-danger/30 rounded-lg hover:bg-danger-light transition-colors disabled:opacity-50"
                >
                  {actingAction === "reject" ? "…" : "Reject"}
                </button>
                <button
                  disabled={acting}
                  onClick={() => void handleIncoming(activeIncoming, "accept")}
                  className="flex-[1.4] py-2 text-[14px] font-semibold text-white bg-brand hover:opacity-90 rounded-lg transition-opacity disabled:opacity-50"
                >
                  {actingAction === "accept" ? "…" : "Accept"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </OrderAlertsContext.Provider>
  );
}
