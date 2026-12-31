"use client";

/**
 * Browser wiring for the order-alerts engine: one engine instance per browser
 * session (module singleton), fed by the OrderAlertsProvider and configured by
 * the Settings page.
 *
 * It survives client-side navigation, so the seen-order set and the active
 * mode persist across pages, and there is exactly one engine (and therefore
 * one announcement queue) no matter how many components render.
 */
import { createOrderAlertsEngine, type OrderAlertsEngine } from "./engine";
import { createDemoPlayer, type DemoPlayer } from "./demo";
import { createChimePlayer, createStoppableChimePlayer } from "./sound";
import { createWebSpeechEngine, SPEECH_PRIORITY_REAL } from "./speech";

let instance: OrderAlertsEngine | null = null;

export function getOrderAlertsEngine(): OrderAlertsEngine {
  if (!instance) {
    instance = createOrderAlertsEngine({
      sound: createChimePlayer(),
      // Real announcements outrank the Settings preview on the shared
      // page-global speech queue: an order arriving mid-demo still speaks.
      speech: createWebSpeechEngine({ priority: SPEECH_PRIORITY_REAL }),
    });
  }
  return instance;
}

let demoInstance: DemoPlayer | null = null;

/**
 * Settings-page demo player — deliberately a SEPARATE instance from the real
 * engine above: demo playback shares only the chime asset and the Web Speech
 * wrapper, never the engine's queue, seen-set or mode state.
 */
export function getDemoPlayer(): DemoPlayer {
  if (!demoInstance) {
    demoInstance = createDemoPlayer({
      sound: createStoppableChimePlayer(),
      speech: createWebSpeechEngine(),
    });
  }
  return demoInstance;
}

/** Settings page → live engine, without a page reload. */
export const ORDER_ALERTS_MODE_EVENT = "order-alerts:mode-changed";
export const ORDER_ALERTS_LANGUAGE_EVENT = "order-alerts:language-changed";

export function notifyOrderAlertsModeChanged(mode: string): void {
  window.dispatchEvent(new CustomEvent(ORDER_ALERTS_MODE_EVENT, { detail: mode }));
}

/** The workspace language was saved — future real announcements use it. */
export function notifyOrderAlertsLanguageChanged(language: string): void {
  window.dispatchEvent(new CustomEvent(ORDER_ALERTS_LANGUAGE_EVENT, { detail: language }));
}
