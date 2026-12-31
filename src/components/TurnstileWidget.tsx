"use client";

// Official Cloudflare Turnstile widget (explicit rendering).
//
// Loads Cloudflare's own api.js once and renders one challenge into a div. The
// secret never exists here - the widget only produces a short-lived token that
// the server action validates with Siteverify. Every callback hands the token
// (or null) upward; a null token always disables the dependent action, so an
// expired or failed challenge can never be submitted.

import { useEffect, useRef } from "react";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id?: string) => void;
};

const api = (): TurnstileApi | undefined =>
  (window as unknown as { turnstile?: TurnstileApi }).turnstile;

let scriptPromise: Promise<void> | null = null;

/** Load Cloudflare's script exactly once, sharing the promise across mounts. */
function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (api()) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("turnstile script failed")));
      return;
    }
    const el = document.createElement("script");
    el.src = SCRIPT_SRC;
    el.async = true;
    el.defer = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("turnstile script failed"));
    document.head.appendChild(el);
  });
  return scriptPromise;
}

export function TurnstileWidget({
  siteKey,
  onToken,
  className,
}: {
  siteKey: string;
  onToken: (token: string | null) => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let widgetId: string | undefined;
    let cancelled = false;

    loadScript()
      .then(() => {
        const turnstile = api();
        if (cancelled || !turnstile || !containerRef.current) {
          onToken(null);
          return;
        }
        widgetId = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: "light",
          callback: (token: string) => onToken(token),
          "error-callback": () => onToken(null),
          "expired-callback": () => onToken(null),
          "timeout-callback": () => onToken(null),
        });
      })
      .catch(() => onToken(null));

    return () => {
      cancelled = true;
      try {
        if (widgetId) api()?.remove(widgetId);
      } catch {
        /* the widget is already gone (script unloaded / host removed) */
      }
    };
  }, [siteKey, onToken]);

  return <div ref={containerRef} className={className} />;
}
