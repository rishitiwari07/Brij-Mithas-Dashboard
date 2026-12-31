/**
 * Order-notification demo player — lets an owner preview each notification mode
 * from Settings before choosing one, without touching anything real.
 *
 * Safety properties (all covered by `order-alerts.test.ts`):
 *   - demos play through their OWN chime/speech instances; they never enter the
 *     real announcement queue, never mark ids as seen, never create/modify or
 *     acknowledge an order, and never persist settings;
 *   - only one demo can play at a time — starting one stops the other, and a
 *     repeated click on the same demo is ignored (never overlapping audio);
 *   - `stop()` cancels BOTH the chime and any active speech. The Settings page
 *     calls it for Stop Demo, on unmount, and when the mode changes; the
 *     app-level provider calls it when a REAL order arrives — the documented
 *     policy is that real alerts always win: the demo is cancelled and the
 *     real order is then processed normally, exactly once;
 *   - a watchdog (same policy as the real engine) prevents a speech engine
 *     that never fires its callback from leaving the demo stuck "playing".
 *
 * The sample is entirely local: static data, no network request, no database
 * write, no customer information — the voice text comes from the SAME
 * formatter used for real announcements, so owners hear exactly what a real
 * order sounds like in the restaurant's configured currency.
 */
import {
  buildOrderAnnouncement,
  buildOrderAnnouncementSegments,
  estimateSpeechMs,
  normalizeAnnouncementLang,
  type AnnouncementLanguage,
} from "./announcement.ts";
import type { AlertSpeechEngine } from "./engine.ts";
import type { OrderAlertOrder } from "./types.ts";

/** The chime player a demo needs: the real chime, plus the ability to stop it. */
export interface DemoSoundPlayer {
  play(): void;
  stop(): void;
}

/** Which demo is playing, or null when idle. */
export type DemoKind = "ring" | "ring_voice";

export interface DemoPlayerDeps {
  sound: DemoSoundPlayer;
  speech: AlertSpeechEngine;
  /** Injectable clock (tests). Method syntax = bivariant params. */
  setTimeout?(callback: () => void, ms?: number): unknown;
  clearTimeout?(handle: unknown): void;
  /** Silence between the chime and the spoken announcement. */
  chimeGapMs?: number;
}

/** What a demo says and how: preview-only, never saved as a setting. */
export interface DemoPlayOptions {
  currency?: string;
  /** "english" (default) or "hindi" — natural Indian Hindi in Devanagari. */
  lang?: AnnouncementLanguage;
}

/**
 * Realistic sample data — demonstrates order number, item names, quantities
 * and total. The id is explicitly namespaced so it can NEVER collide with a
 * real order id even if something were to feed it to the real engine.
 */
export const DEMO_SAMPLE_ORDER: OrderAlertOrder = {
  id: "demo-sample-order",
  order_code: "1042",
  status: "new",
  source: "online",
  items: [
    { name: "Butter Naan", quantity: 2 },
    { name: "Paneer Butter Masala", quantity: 1 },
  ],
  total: 450,
  final_total: 450,
};

/** Same formatter as real announcements → the demo sounds exactly like reality. */
export function buildDemoAnnouncement(
  currency: string,
  lang: AnnouncementLanguage = "english"
): string | null {
  return buildOrderAnnouncement(
    DEMO_SAMPLE_ORDER,
    currency.trim() ? currency.trim() : "INR",
    normalizeAnnouncementLang(lang)
  );
}

/**
 * A failed preview must be explained, never silently replaced by a different
 * voice — e.g. a device with no Hindi voice reports that instead of reading the
 * Hindi sentence through an American English voice.
 */
function speechErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  return "The voice preview could not be played on this device.";
}

export interface DemoPlayer {
  /**
   * Start a demo. Returns false (and changes nothing) when that same demo is
   * already playing; starting the OTHER demo stops it first. Real chime,
   * then — for ring_voice — the spoken sample announcement in the requested
   * language and currency.
   */
  play(demo: DemoKind, options?: DemoPlayOptions): boolean;
  /** Cancel immediately: stops the chime and any active speech. Safe when idle. */
  stop(): void;
  isPlaying(): boolean;
  playingKind(): DemoKind | null;
  /** UI subscribes to reflect Playing/Stop states as demos start and end. */
  subscribe(listener: (playing: DemoKind | null) => void): () => void;
  /** Why the last spoken demo could not play (e.g. no Hindi voice), or null. */
  lastNotice(): string | null;
  /** Subscribe to those notices — the Settings page shows them as a hint. */
  subscribeNotice(listener: (notice: string | null) => void): () => void;
  /** Stop and detach all listeners (component unmount). */
  dispose(): void;
}

export function createDemoPlayer(deps: DemoPlayerDeps): DemoPlayer {
  const setTimeoutFn: (callback: () => void, ms?: number) => unknown =
    deps.setTimeout ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimeoutFn: (handle: unknown) => void =
    deps.clearTimeout ?? ((handle) => clearTimeout(handle as Parameters<typeof clearTimeout>[0]));
  const gapMs = deps.chimeGapMs ?? 700; // the bundled chime lasts ~0.6 s

  let active: DemoKind | null = null;
  let phaseTimer: unknown = null;
  let watchdog: unknown = null;
  let notice: string | null = null;
  const listeners = new Set<(playing: DemoKind | null) => void>();
  const noticeListeners = new Set<(notice: string | null) => void>();

  const notify = () => {
    for (const listener of [...listeners]) {
      try {
        listener(active);
      } catch {
        /* a broken subscriber must not break playback */
      }
    }
  };

  const setNotice = (next: string | null) => {
    notice = next;
    for (const listener of [...noticeListeners]) {
      try {
        listener(next);
      } catch {
        /* a broken subscriber must not break playback */
      }
    }
  };

  const clearTimers = () => {
    if (phaseTimer !== null) {
      clearTimeoutFn(phaseTimer);
      phaseTimer = null;
    }
    if (watchdog !== null) {
      clearTimeoutFn(watchdog);
      watchdog = null;
    }
  };

  const end = (stopAudio: boolean) => {
    clearTimers();
    const wasActive = active !== null;
    if (wasActive) {
      active = null;
      notify();
    }
    // Only cut audio when a demo was actually running — play() from idle must
    // not pause the shared chime element (a real alert's chime may be sounding).
    if (stopAudio && wasActive) {
      try {
        deps.sound.stop();
      } catch {
        /* already gone */
      }
      try {
        deps.speech.cancel();
      } catch {
        /* already gone */
      }
    }
  };

  return {
    play(demo, options) {
      if (active === demo) return false; // repeated click — never overlap
      // A real order announcement is speaking: let it finish. The demo must not
      // ring over it or cancel it (real alerts always win).
      if (active === null && deps.speech.isBusy?.()) {
        setNotice("An order announcement is playing right now — try the demo again in a moment.");
        return false;
      }
      end(true); // starting the other demo cancels it cleanly first
      setNotice(null);

      const rawCurrency = options?.currency;
      const lang = normalizeAnnouncementLang(options?.lang);
      const currency =
        typeof rawCurrency === "string" && rawCurrency.trim() ? rawCurrency.trim() : "INR";
      active = demo;
      notify();
      try {
        deps.sound.play();
      } catch {
        /* a failed sound must not stop the demo */
      }

      if (demo === "ring") {
        // Fire-and-forget chime: the demo simply "plays" for the chime's
        // duration so the UI can show Playing Demo, then returns to idle.
        phaseTimer = setTimeoutFn(() => {
          phaseTimer = null;
          if (active === "ring") end(false);
        }, gapMs);
        return true;
      }

      phaseTimer = setTimeoutFn(() => {
        phaseTimer = null;
        if (active !== "ring_voice") return;
        const segments = buildOrderAnnouncementSegments(DEMO_SAMPLE_ORDER, currency, lang);
        const text = segments.map((segment) => segment.text).join(" ");
        if (segments.length === 0 || !text) {
          end(false);
          return;
        }
        const primaryLang: "en" | "hi" = lang === "hindi" ? "hi" : "en";
        // Same watchdog policy as the real queue: an engine that never calls
        // back cannot leave the demo stuck.
        watchdog = setTimeoutFn(() => {
          watchdog = null;
          end(true);
        }, estimateSpeechMs(text));
        const finishSpeech = (error?: unknown) => {
          if (error) setNotice(speechErrorMessage(error));
          // Natural completion: only reset state — never sound.stop(), which
          // would cut a real order's chime that may have started meanwhile.
          if (active === "ring_voice") end(false);
        };
        try {
          if (deps.speech.speakSegments) {
            deps.speech.speakSegments(segments, finishSpeech, { primaryLang });
          } else {
            deps.speech.speak(text, finishSpeech);
          }
        } catch (error) {
          setNotice(speechErrorMessage(error));
          end(false);
        }
      }, gapMs);
      return true;
    },

    stop() {
      end(true);
    },

    isPlaying: () => active !== null,
    playingKind: () => active,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    lastNotice: () => notice,

    subscribeNotice(listener) {
      noticeListeners.add(listener);
      return () => {
        noticeListeners.delete(listener);
      };
    },

    dispose() {
      end(true);
      listeners.clear();
      noticeListeners.clear();
    },
  };
}
