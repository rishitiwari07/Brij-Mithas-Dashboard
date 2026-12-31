"use client";

/**
 * Order-alert chime — bundled asset (`/sounds/new-order.wav`), played through a
 * single long-lived Audio element with a WebAudio-oscillator fallback.
 *
 * Autoplay policy handling (honest, no bypass attempts):
 *   - `unlockAudio()` must run inside a user gesture (the first click/keypress
 *     anywhere on the dashboard). It resumes the AudioContext and primes the
 *     Audio element by playing it at volume 0.
 *   - `probeAudio()` re-checks permission after a reload by attempting an
 *     (almost silent) real play().
 *   - Every play() is best-effort: failures are reported, never thrown, and
 *     never loop. There is no enable prompt — the first gesture unlocks sound
 *     silently and alerts stay on.
 */
import type { AlertSoundPlayer } from "./engine";

const STORAGE_KEY = "order_alerts_audio_unlocked";
const ASSET_SRC = "/sounds/new-order.wav";
const FALLBACK_VOLUME = 0.01; // probe: quiet enough to be polite, unmuted so the browser's ruling is real

let audioEl: HTMLAudioElement | null = null;
let audioContext: AudioContext | null = null;

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // storage disabled — unlocks only for this session
  }
}

export function wasAudioUnlockedBefore(): boolean {
  return store()?.getItem(STORAGE_KEY) === "1";
}

function ensureAudioElement(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!audioEl) {
    try {
      audioEl = new Audio(ASSET_SRC);
      audioEl.preload = "auto";
      audioEl.loop = false;
    } catch {
      return null;
    }
  }
  return audioEl;
}

function ensureAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) {
    try {
      audioContext = new Ctor();
    } catch {
      return null;
    }
  }
  return audioContext;
}

/**
 * Call from a user gesture. Resolves true only when the AudioContext is
 * actually running AND the chime element accepted a real (primed) play.
 */
export async function unlockAudio(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  let ok = false;

  const element = ensureAudioElement();
  if (element) {
    try {
      const previousVolume = element.volume;
      element.volume = FALLBACK_VOLUME;
      await element.play(); // rejected without a gesture in strict browsers
      // Never cut an active new-order ring short (or lower its volume).
      if (!isRinging()) {
        element.pause();
        element.volume = previousVolume;
      }
      ok = true;
    } catch {
      ok = false;
    }
  }

  const context = ensureAudioContext();
  if (context) {
    try {
      if (context.state === "suspended") await context.resume();
      if (context.state === "running") ok = true;
    } catch {
      /* keep the element's verdict */
    }
  }

  if (ok) {
    try {
      store()?.setItem(STORAGE_KEY, "1");
    } catch {
      /* storage disabled — unlock still holds for this session */
    }
  }
  return ok;
}

/** Post-reload readiness check: NOT a gesture, so it may legitimately fail. */
export async function probeAudio(): Promise<boolean> {
  if (!wasAudioUnlockedBefore()) return false;
  const element = ensureAudioElement();
  if (!element) return false;
  try {
    const previousVolume = element.volume;
    element.volume = FALLBACK_VOLUME;
    await element.play();
    // The probe must not silence a ring that is already playing.
    if (!isRinging()) {
      element.pause();
      element.volume = previousVolume;
    }
    return true;
  } catch {
    return false;
  }
}

/** Last-resort tones, used when the wav asset is missing or blocked. */
const activeOscillators = new Set<OscillatorNode>();

function playOscillatorChime(): boolean {
  const context = ensureAudioContext();
  if (!context || context.state !== "running") return false;
  try {
    const start = context.currentTime;
    for (const [index, freq] of [880, 1318.51].entries()) {
      const osc = context.createOscillator();
      const gainNode = context.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t0 = start + index * 0.14;
      const dur = 0.3;
      gainNode.gain.setValueAtTime(0.0001, t0);
      gainNode.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gainNode).connect(context.destination);
      osc.onended = () => activeOscillators.delete(osc);
      activeOscillators.add(osc);
      osc.start(t0);
      osc.stop(t0 + dur);
    }
    return true;
  } catch {
    return false;
  }
}

let playFailureWarned = false;

/** The exact same chime both real alerts and demos play — one shared element. */
function playChimeNow(): void {
  const element = ensureAudioElement();
  if (element) {
    try {
      element.currentTime = 0;
      element.volume = 1;
      const playing = element.play();
      if (playing && typeof playing.catch === "function") {
        playing.catch(() => {
          if (!playOscillatorChime() && !playFailureWarned) {
            playFailureWarned = true;
            console.warn(
              "[order-alerts] Could not play the notification sound. Click anywhere on the page once to unlock audio."
            );
          }
        });
      }
      return;
    } catch {
      /* fall through to the oscillator */
    }
  }
  if (!playOscillatorChime() && !playFailureWarned) {
    playFailureWarned = true;
    console.warn("[order-alerts] Audio is unavailable; new orders stay visible in the list.");
  }
}

/**
 * Stop the chime mid-play (Stop Demo, mode switch, unmount). Pauses the shared
 * element and silences any fallback oscillators. Safe when nothing plays.
 */
export function stopChime(): void {
  try {
    audioEl?.pause();
  } catch {
    /* already gone */
  }
  for (const osc of [...activeOscillators]) {
    try {
      osc.stop();
    } catch {
      /* already stopped */
    }
  }
  activeOscillators.clear();
}

/**
 * Start the urgent new-order ring: a repeating bell pattern with the bundled
 * chime accent, until [stopRing] runs (order accepted/rejected, the 2-minute
 * window ending, unmount). Repeats are driven here instead of `element.loop`
 * so an external pause cannot silently end the ring. Best-effort like every
 * play(): a blocked browser stays silent and the order still appears in the
 * list.
 */
export function startRing(): void {
  ringing = true;
  const element = ensureAudioElement();
  if (element) element.loop = false;
  // Sticky activation usually lets a suspended context resume here; if the
  // browser refuses, the WAV accent below still rings.
  const context = ensureAudioContext();
  if (context && context.state === "suspended") {
    void context.resume().catch(() => {});
  }
  playRingCycle();
  if (ringCycleTimer === null) {
    ringCycleTimer = setInterval(playRingCycle, RING_CYCLE_MS);
  }
}

/** One 2-second ring cycle: the WAV accent plus a double bell pattern. */
function playRingCycle(): void {
  if (!ringing) return;

  // The bundled chime accent: works even when WebAudio is unavailable.
  const element = ensureAudioElement();
  if (element) {
    try {
      element.currentTime = 0;
      element.volume = 1;
      const playing = element.play();
      if (playing && typeof playing.catch === "function") {
        playing.catch(() => {});
      }
    } catch {
      /* the bell pattern below is the fallback */
    }
  }

  // The bell pattern: louder and unmistakably repeating, so the ring cannot
  // collapse back to one short chime.
  const context = ensureAudioContext();
  if (!context || context.state !== "running") return;
  const start = context.currentTime + 0.55;
  playBellBurst(context, start);
  playBellBurst(context, start + 0.5);
}

/** Two-note bell ("ring-ring"), scheduled on the shared AudioContext. */
function playBellBurst(context: AudioContext, at: number): void {
  for (const [index, freq] of [1046.5, 1318.51].entries()) {
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t0 = at + index * 0.11;
      const duration = 0.32;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.4, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain).connect(context.destination);
      osc.onended = () => activeOscillators.delete(osc);
      activeOscillators.add(osc);
      osc.start(t0);
      osc.stop(t0 + duration);
    } catch {
      /* a refused node must not break the ring */
    }
  }
}

/** True while the urgent ring is playing (unlock must not pause it). */
export function isRinging(): boolean {
  return ringing;
}

/**
 * Stop the ring immediately (order handled, timeout or unmount). Safe when
 * nothing is ringing.
 */
export function stopRing(): void {
  ringing = false;
  if (ringCycleTimer !== null) {
    clearInterval(ringCycleTimer);
    ringCycleTimer = null;
  }
  try {
    if (audioEl) {
      audioEl.loop = false;
      audioEl.currentTime = 0;
    }
  } catch {
    /* already gone */
  }
  stopChime();
}

let ringing = false;
let ringCycleTimer: ReturnType<typeof setInterval> | null = null;
/** One full ringtone cycle (WAV accent + double bell). */
const RING_CYCLE_MS = 2000;

export function createChimePlayer(): AlertSoundPlayer {
  return {
    play: playChimeNow,
  };
}

/** Same asset as real alerts, with the stop capability demos need. */
export function createStoppableChimePlayer() {
  return {
    play: playChimeNow,
    stop: stopChime,
  };
}
