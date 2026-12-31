/**
 * Order alerts engine — the single place new-order detection becomes sound +
 * (optionally) a queued voice announcement.
 *
 * Deliberately framework-free: all browser abilities are injected, so `node
 * --test` can drive it with fakes. The client wires the Web Speech API and the
 * chime player into `createOrderAlertsEngine` (see `singleton.ts`); the
 * `OrderAlertsProvider` feeds it only genuine INSERT events from the one
 * app-level Realtime channel.
 *
 * Queue policy (documented, also exercised by the tests):
 *   - announcements are formatted in the restaurant's saved workspace language
 *     (English or Hindi) and spoken as language-tagged segments, one utterance
 *     at a time, so mixed-script item names never get the wrong voice;
 *   - announcements are spoken strictly in arrival order, one at a time;
 *   - a speech engine that never calls back cannot block the queue forever —
 *     each announcement has a watchdog derived from its text length
 *     (`estimateSpeechMs`), after which it is cancelled and the next starts;
 *   - at most MAX_PENDING announcements wait. Beyond that the OLDEST queued
 *     announcement is dropped (with a warning naming only the order id): the
 *     order still rang and still appears in the list, and a queue minutes
 *     behind reality would be worse than a skipped sentence. The seen-set
 *     still remembers dropped ids, so they are never announced twice;
 *   - switching to ring-only cancels current speech and clears pending
 *     announcements; it does NOT clear the seen-set, so nothing replays;
 *   - a seen-set entry survives navigation (module singleton) and is bounded:
 *     beyond MAX_SEEN ids the oldest is evicted so memory cannot grow forever.
 */
import {
  buildOrderAnnouncementSegments,
  estimateSpeechMs,
  normalizeAnnouncementLang,
  type AnnouncementLanguage,
  type AnnouncementSegment,
} from "./announcement.ts";
import {
  DEFAULT_ORDER_NOTIFICATION_MODE,
  type OrderAlertOrder,
  type OrderNotificationMode,
} from "./types.ts";

export interface AlertSoundPlayer {
  /** Best-effort; must never throw and never loop. */
  play(): void;
}

export interface SpeakSegmentsOptions {
  /** Language of the announcement itself; its voice must never be substituted. */
  primaryLang?: "en" | "hi";
}

export interface AlertSpeechEngine {
  supported(): boolean;
  /** Single-language playback (legacy / test path). */
  speak(text: string, onDone: (error?: unknown) => void): void;
  /**
   * Language-aware playback: speak the segments strictly in order, one at a
   * time, each with a voice matching its language. Optional so tests and
   * alternative engines can stay simple; callers fall back to `speak`.
   */
  speakSegments?(
    segments: AnnouncementSegment[],
    onDone: (error?: unknown) => void,
    options?: SpeakSegmentsOptions
  ): void;
  /** True when an installed voice can read this language. */
  hasVoiceFor?(lang: "en" | "hi"): boolean;
  /** True while any announcement is being spoken on this page. */
  isBusy?(): boolean;
  /** Stop current speech immediately. Safe when idle. */
  cancel(): void;
}

export interface OrderAlertsEngineDeps {
  sound: AlertSoundPlayer;
  speech: AlertSpeechEngine;
  /** Injectable clock for the watchdog (tests). Method syntax = bivariant params. */
  setTimeout?(callback: () => void, ms?: number): unknown;
  clearTimeout?(handle: unknown): void;
  /** Injectable logger (tests). */
  warn?: (message: string) => void;
}

/** How many recently-seen order ids to remember. */
const MAX_SEEN = 500;
/** How many announcements may wait while one is being spoken. */
const MAX_PENDING = 20;

export interface OrderAlertsEngine {
  getMode(): OrderNotificationMode;
  /** Takes effect immediately; ring-only also clears pending + current speech. */
  setMode(mode: OrderNotificationMode): void;
  setCurrency(currency: string): void;
  /** Announcement language for real orders (the saved workspace language). */
  setLanguage(language: AnnouncementLanguage): void;
  isSpeechSupported(): boolean;
  /**
   * Process one orders-row event. Returns true when this was a genuinely new,
   * eligible order (the caller may rely on exactly-once per order id).
   */
  processOrder(order: OrderAlertOrder): boolean;
  /** Stop everything; the engine instance is done. */
  dispose(): void;
  // --- introspection for tests ---
  seenCount(): number;
  pendingCount(): number;
  isSpeaking(): boolean;
}

/** Only a brand-new, paid, actionable order deserves the bell. */
export function isEligibleNewOrder(order: OrderAlertOrder): boolean {
  const online = order?.payment_method === "online";
  return (
    !!order &&
    typeof order.id === "string" &&
    order.id.length > 0 &&
    order.status === "new" &&
    // Online orders exist in the table before the money arrives. They are only
    // real restaurant orders once the server confirms the payment; the
    // provider re-processes the row on the `paid` UPDATE.
    (!online || order.payment_status === "paid") &&
    // POS/offline orders are entered by staff who are already looking at them
    // (Orders page: "Use POS Admin → Offline Orders for in-store sales").
    order.source !== "pos"
  );
}

export function createOrderAlertsEngine(deps: OrderAlertsEngineDeps): OrderAlertsEngine {
  const setTimeoutFn: (callback: () => void, ms?: number) => unknown =
    deps.setTimeout ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimeoutFn: (handle: unknown) => void =
    deps.clearTimeout ?? ((handle) => clearTimeout(handle as Parameters<typeof clearTimeout>[0]));
  const warn = deps.warn ?? ((message: string) => console.warn(message));

  let mode: OrderNotificationMode = DEFAULT_ORDER_NOTIFICATION_MODE;
  let currency = "INR";
  let language: AnnouncementLanguage = "english";

  /** Recently announced order ids, oldest first, bounded by MAX_SEEN. */
  const seen: string[] = [];
  const seenSet = new Set<string>();

  interface Pending {
    id: string;
    /** Kept as the order, so a language/currency change applies to queued items. */
    order: OrderAlertOrder;
  }
  const queue: Pending[] = [];
  let speaking = false;
  let watchdog: unknown = null;

  const markSeen = (id: string) => {
    if (seenSet.has(id)) return;
    seen.push(id);
    seenSet.add(id);
    while (seen.length > MAX_SEEN) {
      const evicted = seen.shift();
      if (evicted !== undefined) seenSet.delete(evicted);
    }
  };

  const finishCurrent = () => {
    if (watchdog !== null) {
      clearTimeoutFn(watchdog);
      watchdog = null;
    }
    speaking = false;
  };

  const pump = () => {
    if (speaking || mode !== "ring_voice") return;
    const next = queue.shift();
    if (!next) return;

    // Formatted at speak time with the CURRENT currency + language, so a
    // setting change applies to anything still waiting in the queue.
    const segments = buildOrderAnnouncementSegments(next.order, currency, language);
    if (segments.length === 0) {
      // Nothing meaningful to say — the ring already happened. Continue.
      setTimeoutFn(() => pump(), 0);
      return;
    }
    const text = segments.map((segment) => segment.text).join(" ");
    const primaryLang: "en" | "hi" = language === "hindi" ? "hi" : "en";

    const done = (error?: unknown) => {
      if (error) {
        // A missing Hindi/English voice or a failed utterance is reported, then
        // the queue moves on — one order must never block the rest.
        warn(`[order-alerts] announcement failed for order ${next.id}; moving on.`);
      }
      finishCurrent();
      // Defer so a long chain of queue entries cannot recurse deeply.
      setTimeoutFn(() => pump(), 0);
    };

    speaking = true;
    // Watchdog FIRST: some engines never fire their completion callback.
    watchdog = setTimeoutFn(() => {
      try {
        deps.speech.cancel();
      } catch {
        /* already gone */
      }
      warn(`[order-alerts] announcement watchdog fired for order ${next.id}; moving on.`);
      finishCurrent();
      pump();
    }, estimateSpeechMs(text));
    try {
      if (deps.speech.speakSegments) {
        deps.speech.speakSegments(segments, done, { primaryLang });
      } else {
        deps.speech.speak(text, done);
      }
    } catch {
      // One failed announcement must never block the ones behind it.
      warn(`[order-alerts] announcement failed for order ${next.id}; moving on.`);
      finishCurrent();
      setTimeoutFn(() => pump(), 0);
    }
  };

  const enqueueAnnouncement = (order: OrderAlertOrder) => {
    if (buildOrderAnnouncementSegments(order, currency, language).length === 0) return; // ring only
    if (queue.length >= MAX_PENDING) {
      const dropped = queue.shift();
      warn(
        `[order-alerts] announcement backlog full — dropped the oldest queued announcement (order ${dropped?.id ?? "unknown"}).`
      );
    }
    queue.push({ id: order.id, order });
    pump();
  };

  return {
    getMode: () => mode,
    setMode(next) {
      if (next === mode) return;
      mode = next;
      if (mode === "ring") {
        // Policy: switching to Only Ring stops current speech and drops
        // pending announcements. Seen ids are kept, so a mode switch never
        // replays orders that already alerted.
        queue.length = 0;
        if (speaking) {
          finishCurrent();
          try {
            deps.speech.cancel();
          } catch {
            /* already gone */
          }
        }
      } else {
        pump(); // voice turned back on: start draining anything still queued
      }
    },
    setCurrency(next) {
      if (typeof next === "string" && next.trim()) currency = next.trim();
    },
    setLanguage(next) {
      language = normalizeAnnouncementLang(next);
    },
    isSpeechSupported: () => deps.speech.supported(),
    processOrder(order) {
      if (!isEligibleNewOrder(order)) return false;
      if (seenSet.has(order.id)) return false;
      markSeen(order.id);

      try {
        deps.sound.play();
      } catch {
        /* a failed sound must not stop order processing */
      }

      if (mode === "ring_voice") enqueueAnnouncement(order);
      return true;
    },
    dispose() {
      queue.length = 0;
      finishCurrent();
      try {
        deps.speech.cancel();
      } catch {
        /* already gone */
      }
    },
    seenCount: () => seen.length,
    pendingCount: () => queue.length,
    isSpeaking: () => speaking,
  };
}
