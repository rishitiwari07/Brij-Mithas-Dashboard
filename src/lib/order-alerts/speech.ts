"use client";

/**
 * Web Speech API wrapper — the platform's built-in TTS. No network calls, no
 * external voice service, nothing to install.
 *
 * Voice policy (language-aware, never silent about a missing voice):
 *   - "en" segments prefer a natural American English voice (`en-US`), then any
 *     other English voice. A Hindi voice is never selected for English.
 *   - "hi" segments prefer a natural Indian Hindi voice (`hi-IN`), then any
 *     other Hindi voice. If none exists, the announcement FAILS with a clear
 *     error instead of reading Hindi text through an American English voice.
 *   - Mixed-language announcements are spoken as a sequence of segments, one
 *     utterance at a time, each with its own voice — never overlapping.
 *
 * Voices load asynchronously in most browsers (`speechSynthesis.getVoices()` is
 * empty until `voiceschanged` fires). Every selection therefore happens at
 * speak time and waits briefly for the voice list; listeners are added with
 * matching cleanup and never accumulate.
 */
import type { AlertSpeechEngine } from "./engine";
import type { AnnouncementSegment } from "./announcement";

const SPEAK_TIMEOUT_GRACE_MS = 2_000;
/** How long to wait for an asynchronously-loading voice list at speak time. */
const VOICES_LOAD_TIMEOUT_MS = 1_000;

/**
 * The browser exposes ONE global `speechSynthesis` queue for the whole page.
 * The real-order engine and the Settings demo are separate wrappers, so they
 * track which of them currently owns speech: a preview may never cancel the
 * real announcement queue, and a real announcement preempts a preview.
 */
interface ActiveSpeech {
  owner: symbol;
  priority: number;
  /** Stop that run (its own session invalidated) and report why to its caller. */
  stop: (error?: unknown) => void;
}
let activeSpeech: ActiveSpeech | null = null;

export interface SpeechEngineOptions {
  /**
   * Higher wins. A real order announcement uses a higher priority than the
   * Settings preview, so an order arriving mid-demo takes over the shared
   * speech queue instead of being silently dropped.
   */
  priority?: number;
}

/** Priority of real order announcements (they always beat a preview). */
export const SPEECH_PRIORITY_REAL = 10;
/** Priority of the Settings preview. */
export const SPEECH_PRIORITY_DEMO = 0;

export interface SpeechVoiceSupport {
  /** A usable English voice is installed. */
  english: boolean;
  /** A usable Hindi (hi / hi-IN) voice is installed. */
  hindi: boolean;
  /** The browser exposes speech synthesis at all. */
  supported: boolean;
  /** The voice list has loaded (false means "not known yet", not "missing"). */
  ready: boolean;
}

/**
 * Raised when the requested language has no installed voice. Deliberately not
 * swallowed: reading an entire Hindi sentence with an American English voice is
 * worse than telling the owner a Hindi voice is unavailable.
 */
export class SpeechVoiceUnavailableError extends Error {
  readonly lang: "en" | "hi";
  constructor(lang: "en" | "hi") {
    super(
      lang === "hi"
        ? "Hindi voice is not installed on this device. Install a Hindi (hi-IN) voice in your system/browser settings, then try again."
        : "English voice is not installed on this device."
    );
    this.name = "SpeechVoiceUnavailableError";
    this.lang = lang;
  }
}

function synth(): SpeechSynthesis | null {
  if (typeof window === "undefined") return null;
  return window.speechSynthesis ?? null;
}

function normalizeLang(lang?: string | null): string {
  return (lang ?? "").toLowerCase().replace(/_/g, "-");
}

function voicesOf(s: SpeechSynthesis): SpeechSynthesisVoice[] {
  try {
    return s.getVoices() ?? [];
  } catch {
    return [];
  }
}

/**
 * Pick the best installed voice for one segment language.
 * Returns null when that language has no voice at all.
 */
export function pickVoiceFor(
  voices: SpeechSynthesisVoice[],
  lang: "en" | "hi"
): SpeechSynthesisVoice | null {
  if (lang === "hi") {
    return (
      voices.find((v) => normalizeLang(v.lang) === "hi-in") ??
      voices.find((v) => normalizeLang(v.lang).startsWith("hi")) ??
      null
    );
  }
  return (
    voices.find((v) => normalizeLang(v.lang) === "en-us") ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en")) ??
    null
  );
}

/** Current voice availability, safe to call before the list has loaded. */
export function getSpeechVoiceSupport(): SpeechVoiceSupport {
  const s = synth();
  if (!s) return { english: false, hindi: false, supported: false, ready: false };
  const voices = voicesOf(s);
  return {
    english: pickVoiceFor(voices, "en") !== null,
    hindi: pickVoiceFor(voices, "hi") !== null,
    supported: true,
    ready: voices.length > 0,
  };
}

/**
 * Subscribe to voice-list changes (browsers populate voices asynchronously).
 * Returns an unsubscribe function; one listener per subscriber, always removed.
 */
export function onSpeechVoicesChanged(listener: () => void): () => void {
  const s = synth();
  if (!s) return () => {};
  const handler = () => listener();
  try {
    s.addEventListener("voiceschanged", handler);
  } catch {
    return () => {};
  }
  return () => {
    try {
      s.removeEventListener("voiceschanged", handler);
    } catch {
      /* already gone */
    }
  };
}

/** Resolve as soon as the voice list is non-empty, or after a short timeout. */
function waitForVoices(s: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const immediate = voicesOf(s);
  if (immediate.length > 0) return Promise.resolve(immediate);
  if (typeof window === "undefined") return Promise.resolve([]);
  return new Promise((resolve) => {
    let settled = false;
    let timer: number | null = null;
    const done = () => {
      if (settled) return;
      settled = true;
      if (timer !== null && typeof window !== "undefined") window.clearTimeout(timer);
      try {
        s.removeEventListener("voiceschanged", onChange);
      } catch {
        /* already gone */
      }
      resolve(voicesOf(s));
    };
    const onChange = () => done();
    timer = window.setTimeout(done, VOICES_LOAD_TIMEOUT_MS);
    try {
      s.addEventListener("voiceschanged", onChange);
    } catch {
      done();
    }
  });
}

export function createWebSpeechEngine(options: SpeechEngineOptions = {}): AlertSpeechEngine {
  /** Identifies this wrapper's claim on the page-global speech queue. */
  const owner = Symbol("order-alerts-speech");
  const priority = options.priority ?? SPEECH_PRIORITY_DEMO;
  /** Increments on cancel so callbacks from a stopped run can never resume it. */
  let sessionId = 0;
  let activeFinish: ((error?: unknown) => void) | null = null;

  /**
   * End this wrapper's current run: invalidate its session first (no queued
   * segment can resume), release the shared queue only if this wrapper still
   * owns it, then settle the caller exactly once.
   */
  const releaseRun = (error?: unknown) => {
    sessionId += 1;
    if (activeSpeech?.owner === owner) {
      activeSpeech = null;
      try {
        synth()?.cancel();
      } catch {
        /* already gone */
      }
    }
    const finish = activeFinish;
    activeFinish = null;
    if (finish) finish(error);
  };

  const engine: AlertSpeechEngine = {
    supported: () => synth() !== null,

    hasVoiceFor(lang) {
      const s = synth();
      if (!s) return false;
      return pickVoiceFor(voicesOf(s), lang) !== null;
    },

    isBusy: () => activeSpeech !== null,

    speak(text, onDone) {
      // Single-language convenience path; still goes through the same
      // segment machinery so voice selection and cancellation behave identically.
      engine.speakSegments?.([{ text, lang: "en" }], onDone, { primaryLang: "en" });
    },

    speakSegments(segments, onDone, options) {
      const s = synth();
      if (!s) {
        onDone(new Error("Speech synthesis is not available in this browser."));
        return;
      }
      const planned = segments.filter((segment) => segment && segment.text.trim().length > 0);
      if (planned.length === 0) {
        onDone();
        return;
      }
      // One announcement at a time. A higher-priority run (a real order) takes
      // the queue over from a preview; equal/lower priority is refused.
      if (activeSpeech && activeSpeech.owner !== owner) {
        if (priority > activeSpeech.priority) {
          activeSpeech.stop(
            new Error("An order announcement is playing right now — the voice demo stopped.")
          );
        } else {
          onDone(new Error("Another announcement is currently playing."));
          return;
        }
      }
      const primaryLang = options?.primaryLang ?? "en";
      const session = ++sessionId;
      let finished = false;
      let index = 0;
      let graceTimer: number | null = null;

      const settle = (error?: unknown) => {
        if (finished) return;
        finished = true;
        if (activeSpeech?.owner === owner) activeSpeech = null;
        if (graceTimer !== null && typeof window !== "undefined") {
          window.clearTimeout(graceTimer);
          graceTimer = null;
        }
        if (activeFinish === settle) activeFinish = null;
        onDone(error);
      };

      activeFinish = settle;
      activeSpeech = { owner, priority, stop: (error) => releaseRun(error) };

      const speakNext = (voices: SpeechSynthesisVoice[]) => {
        if (finished || session !== sessionId) return;
        // The previous utterance's grace timer must never advance the queue in
        // the middle of the next utterance — clear it at every boundary.
        if (graceTimer !== null) {
          window.clearTimeout(graceTimer);
          graceTimer = null;
        }
        if (index >= planned.length) {
          settle();
          return;
        }
        const segment: AnnouncementSegment = planned[index++];
        const voice = pickVoiceFor(voices, segment.lang);

        // The announcement's own language must never be read by the wrong
        // voice. A secondary-language item name inside an announcement of the
        // other language may use the platform default (best effort) so one
        // missing voice cannot break the whole sentence.
        if (!voice && segment.lang === primaryLang) {
          settle(new SpeechVoiceUnavailableError(segment.lang));
          return;
        }

        let utterance: SpeechSynthesisUtterance;
        try {
          utterance = new SpeechSynthesisUtterance(segment.text);
        } catch (error) {
          settle(error);
          return;
        }
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang ?? (segment.lang === "hi" ? "hi-IN" : "en-US");
        // Clear for a busy restaurant floor: slightly slow, neutral pitch.
        utterance.rate = segment.lang === "hi" ? 0.92 : 0.95;
        utterance.pitch = 1;
        utterance.volume = 1;

        let advanced = false;
        const advance = () => {
          if (advanced) return;
          advanced = true;
          if (graceTimer !== null) {
            window.clearTimeout(graceTimer);
            graceTimer = null;
          }
          if (finished || session !== sessionId) return;
          speakNext(voices);
        };
        utterance.onend = advance;
        utterance.onerror = (event) => {
          // "interrupted"/"canceled" arrive on normal cancel(); keep them quiet.
          if (event.error === "interrupted" || event.error === "canceled") {
            advance();
            return;
          }
          settle(new Error(`Speech failed: ${event.error}`));
        };

        // Belt and braces: some engines fire neither onend nor onerror. The
        // per-utterance grace period is short because the caller (engine/demo)
        // also runs an announcement-level watchdog.
        graceTimer = window.setTimeout(
          () => advance(),
          Math.round(segment.text.length * 90) + SPEAK_TIMEOUT_GRACE_MS
        );

        try {
          s.speak(utterance);
        } catch (error) {
          settle(error);
        }
      };

      // Do not start until we know which voices exist — otherwise a loaded-late
      // Hindi voice would be mistaken for a missing one on first use.
      void waitForVoices(s).then((voices) => {
        if (!finished && session === sessionId) speakNext(voices);
      });
    },

    cancel() {
      // Caller-initiated stop: invalidates the session, releases the shared
      // queue only when this wrapper owns it (a Settings preview stopping must
      // never cut a real order announcement), and settles the caller once.
      releaseRun();
    },
  };

  return engine;
}
