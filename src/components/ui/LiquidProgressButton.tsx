"use client";

import { Check, RotateCw } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Controller handed to `onPress`. The operation reports REAL progress
 * (bytes/steps) when it can, otherwise nothing (indeterminate). Success is
 * only ever shown after the handler calls `complete()` — i.e. after the
 * server confirms — never optimistically.
 */
export interface LiquidProgressController {
  /** Real progress 0..1. */
  report(value: number): void;
  /** No numeric progress exists — indeterminate liquid. */
  indeterminate(): void;
  /** Call only after the server confirmed success. */
  complete(): void;
  /** Report a failure; the button switches to the retry state. */
  fail(): void;
  /** True once an outcome (success/failure) was signalled. */
  readonly isFinished: boolean;
}

export type LiquidProgressAction = (
  controller: LiquidProgressController
) => Promise<void>;

type Variant =
  | "primary"
  | "soft"
  | "ghost"
  | "outline"
  | "danger"
  | "success"
  | "ink";

/* Same variant language as Btn — pill, brand palette. */
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(109,40,217,0.7)] hover:bg-branddark hover:shadow-[0_8px_20px_-8px_rgba(109,40,217,0.75)]",
  soft: "bg-surface3 text-ink2 hover:bg-line/60 hover:text-ink",
  ghost: "text-ink2 hover:bg-surface3 hover:text-ink",
  outline: "border border-line bg-glass text-ink hover:border-line2 hover:bg-surface3",
  danger: "bg-danger text-white hover:brightness-95",
  success: "bg-success text-white hover:brightness-95",
  ink: "bg-ink text-white hover:shadow-lg hover:shadow-black/20",
};

export interface LiquidProgressButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: typeof Check;
  /** Idle content (also shown while an indeterminate run is in flight). */
  children: ReactNode;
  /** Shown in the success state (e.g. "Saved"). */
  successLabel?: string;
  /** Shown in the failure state; tapping retries. */
  errorLabel?: string;
  /** The async action; receives the real-progress controller. */
  onPress: LiquidProgressAction;
  /** How long the success state lingers before returning to idle. */
  successHeldMs?: number;
}

type Phase = "idle" | "processing" | "success" | "failure";

/** CSS keyframes for the liquid motion — injected once per mounted tree. */
const LIQUID_CSS = `
@keyframes lp-wave { from { transform: translateX(-25%); } to { transform: translateX(25%); } }
@keyframes lp-indeterminate { from { transform: translateX(-45%); } to { transform: translateX(110%); } }
@media (prefers-reduced-motion: reduce) {
  .lp-wave, .lp-indeterminate { animation: none !important; }
  .lp-fill-solid { transition: none !important; }
}`;

function createController(report: (v: number | null) => void): LiquidProgressController {
  let finished = false;
  const emit = (v: number | null) => {
    if (!finished) report(v);
  };
  return {
    report: (v: number) => emit(Math.min(1, Math.max(0, v))),
    indeterminate: () => emit(null),
    complete: () => {
      finished = true;
      report(1);
    },
    fail: () => {
      finished = true;
      report(-1);
    },
    get isFinished() {
      return finished;
    },
  };
}

/**
 * Premium liquid-fill progress button — one consistent interaction language
 * across the dashboards. Idle renders exactly like `Btn`; processing fills
 * left→right with a wave edge and real percentage (or an indeterminate band),
 * success shows a check + short label, failure a retry state. Duplicate
 * submissions are refused while running. No animation library is used; the
 * wave is pure CSS keyframes, killed by `prefers-reduced-motion`.
 */
export function LiquidProgressButton({
  variant = "primary",
  size = "md",
  icon: Icon,
  children,
  successLabel = "Saved",
  errorLabel = "Try again",
  onPress,
  successHeldMs = 1800,
  className,
  disabled,
  type = "button",
  ...rest
}: LiquidProgressButtonProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const busyRef = useRef(false);
  const phaseRef = useRef<Phase>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const setPhaseSafe = useCallback((p: Phase) => {
    phaseRef.current = p;
    if (aliveRef.current) setPhase(p);
  }, []);

  const enter = useCallback(
    (p: Phase) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      setPhaseSafe(p);
      if (p === "success") {
        timerRef.current = setTimeout(() => {
          if (aliveRef.current) {
            setPhaseSafe("idle");
            setProgress(null);
          }
        }, successHeldMs);
      }
    },
    [setPhaseSafe, successHeldMs]
  );

  const run = useCallback(() => {
    if (busyRef.current) return;
    busyRef.current = true;
    const ctrl = createController((v) => {
      if (!aliveRef.current) return;
      if (v === -1) {
        setProgress(null);
        enter("failure");
        return;
      }
      if (v === 1) {
        setProgress(1);
        enter("success");
        return;
      }
      setProgress(v);
    });

    setProgress(null);
    enter("processing");

    Promise.resolve()
      .then(() => onPress(ctrl))
      .then(() => {
        // Handler finished without signalling an outcome (e.g. a guard
        // halted it): settle back to idle instead of spinning forever.
        if (!ctrl.isFinished) {
          setProgress(null);
          enter("idle");
        }
      })
      .catch(() => {
        setProgress(null);
        enter("failure");
      })
      .finally(() => {
        busyRef.current = false;
      });
  }, [onPress, enter]);

  const processing = phase === "processing";
  const success = phase === "success";
  const failure = phase === "failure";
  const pct = progress != null && !Number.isNaN(progress) ? progress : null;

  return (
    <>
      <style>{LIQUID_CSS}</style>
      <button
        type={type}
        {...rest}
        disabled={disabled || processing}
        aria-busy={processing}
        onClick={run}
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center gap-2 overflow-hidden rounded-full font-semibold transition-all duration-150 outline-none focus-visible:ring-4 focus-visible:ring-coral/25 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
          size === "sm" ? "h-8 px-3.5 text-[13px]" : "h-10 px-4 text-sm",
          VARIANTS[phase === "failure" ? "danger" : variant],
          className
        )}
      >
        {/* Liquid fill layer */}
        {processing && (
          <span aria-hidden="true" className="absolute inset-0">
            {pct == null ? (
              <span className="lp-indeterminate absolute inset-y-0 left-0 w-2/5 rounded-[inherit] bg-black/25">
                <span className="lp-wave absolute inset-0 opacity-60" />
              </span>
            ) : (
              <span
                className="lp-fill-solid absolute inset-y-0 left-0 rounded-[inherit] bg-black/30"
                style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%`, transition: "width 300ms ease-out" }}
              >
                <span className="lp-wave absolute inset-0 opacity-50" />
              </span>
            )}
          </span>
        )}

        {/* Content */}
        <span className="relative z-10 inline-flex items-center gap-2">
          {success ? (
            <>
              <Check size={size === "sm" ? 14 : 16} />
              <span>{successLabel}</span>
            </>
          ) : failure ? (
            <>
              <RotateCw size={size === "sm" ? 14 : 16} />
              <span>{errorLabel}</span>
            </>
          ) : processing && pct != null ? (
            <span aria-live="polite">{Math.round(pct * 100)}%</span>
          ) : processing ? (
            <>
              {Icon && <Icon size={size === "sm" ? 14 : 16} />}
              {children}
            </>
          ) : (
            <>
              {Icon && <Icon size={size === "sm" ? 14 : 16} />}
              {children}
            </>
          )}
        </span>

      </button>
    </>
  );
}

export default LiquidProgressButton;
