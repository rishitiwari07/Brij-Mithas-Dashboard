"use client";

import { AlertTriangle, X } from "lucide-react";
import { Fragment, type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Btn } from "@/components/ui/Btn";
import { cn } from "@/lib/utils";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Action bar pinned under the scrollable body (Super Admin parity). */
  footer?: ReactNode;
  className?: string;
  size?: "sm" | "md" | "lg" | "xl" | "full";
}

type ModalSize = "sm" | "md" | "lg" | "xl" | "full";

const SIZES: Record<ModalSize, string> = {
  sm: "max-w-[380px]",
  md: "max-w-[520px]",
  lg: "max-w-[720px]",
  xl: "max-w-[960px]",
  full: "max-w-[calc(100vw-48px)]",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  size = "md",
}: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";
    contentRef.current?.focus();
    return () => {
      document.body.style.overflow = "";
      previouslyFocused.current?.focus();
    };
  }, [open]);

  const trapFocus = (e: KeyboardEvent) => {
    const focusable = contentRef.current?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") trapFocus(e);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <Fragment>
      <div
        ref={overlayRef}
        className="fixed inset-0 z-[60] bg-ink/40 anim-fade"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={contentRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        {...(description ? { "aria-describedby": "modal-desc" } : {})}
        className={cn(
          "fixed left-1/2 top-1/2 z-[70] flex max-h-[88vh] w-full -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-line bg-surface neo-5 anim-pop",
          SIZES[size],
          className
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line p-5">
          <div>
            <h2 id="modal-title" className="text-[16px] font-bold text-ink">
              {title}
            </h2>
            {description && (
              <p id="modal-desc" className="mt-0.5 text-[13px] text-muted">
                {description}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="neo-control flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-glass text-ink2 transition-all duration-150 hover:border-line2 hover:bg-surface3 hover:text-ink focus-visible:ring-4 focus-visible:ring-coral/25 outline-none"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-line bg-surface3/70 px-5 py-4">
            {footer}
          </div>
        )}
      </div>
    </Fragment>,
    document.body
  );
}

/** Danger / confirm prompt over the shared Modal — replaces `window.confirm`. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  danger,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Btn variant="soft" onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            variant={danger ? "danger" : "primary"}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Btn>
        </>
      }
    >
      <div className="flex gap-3.5">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
            danger ? "tint-red" : "tint-orange"
          )}
        >
          <AlertTriangle size={18} />
        </div>
        <p className="pt-1.5 text-sm leading-relaxed text-ink2">{message}</p>
      </div>
    </Modal>
  );
}