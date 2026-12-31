"use client";

import { ChevronDown, X, type LucideIcon } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface Option {
  value: string;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  className?: string;
}

interface DropdownProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
  multiple?: boolean;
}

export function Dropdown({
  options,
  value,
  onChange,
  placeholder = "Select...",
  disabled,
  className,
  searchable = false,
  multiple = false,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab") trapFocus(e);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node) &&
        contentRef.current &&
        !contentRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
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

  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(search.toLowerCase())
  );

  const selected = options.find((o) => o.value === value);

  return (
    <div className={cn("relative inline-flex w-full", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => !disabled && setOpen(!open)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-listbox` : undefined}
        id={`${id}-trigger`}
        className={cn(
          "neo-field w-full flex items-center justify-between gap-2 rounded-xl border border-line bg-field px-3 py-2.5 text-sm text-ink outline-none transition-all duration-150",
          "focus:border-brand focus:ring-4 focus:ring-brand/10",
          "hover:border-line2",
          disabled && "opacity-50 pointer-events-none",
          open && "border-brand"
        )}
      >
        <span className="truncate flex-1">{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted transition-transform duration-150",
            open && "rotate-180"
          )}
        />
      </button>

      {open &&
        createPortal(
          <Fragment>
            <div
              className="fixed inset-0 z-[50]"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={contentRef}
              id={`${id}-listbox`}
              role="listbox"
              aria-label={placeholder}
              className={cn(
                "fixed z-[60] mt-1.5 w-full rounded-2xl border border-line bg-surface neo-4 shadow-lg anim-pop",
                "max-h-[320px] overflow-y-auto"
              )}
              style={{ minWidth: triggerRef.current?.offsetWidth }}
            >
              {searchable && (
                <div className="p-2 border-b border-line sticky top-0 bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search..."
                    className="neo-field w-full h-9 rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
                    autoFocus
                  />
                </div>
              )}
              <div className="py-1">
                {filtered.length === 0 ? (
                  <div className="px-3 py-4 text-center text-sm text-muted">No options found</div>
                ) : (
                  filtered.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={option.value === value}
                      disabled={option.disabled}
                      onClick={() => {
                        if (!option.disabled) {
                          onChange(option.value);
                          if (!multiple) setOpen(false);
                        }
                      }}
                      className={cn(
                        "w-full flex items-center gap-2 px-3 py-2 text-sm text-ink outline-none transition-colors",
                        "hover:bg-surface3",
                        option.value === value && "bg-brandsoft text-brand font-medium",
                        option.disabled && "opacity-50 pointer-events-none"
                      )}
                    >
                      {option.icon && <option.icon size={16} className="shrink-0" />}
                      <span className="truncate flex-1">{option.label}</span>
                      {multiple && option.value === value && (
                        <X className="h-4 w-4 shrink-0 text-brand" />
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          </Fragment>,
          document.body
        )}
    </div>
  );
}