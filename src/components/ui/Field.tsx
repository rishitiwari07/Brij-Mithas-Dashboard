"use client";

import { type InputHTMLAttributes, type TextareaHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  description?: string;
  error?: string;
  /** Renders a brand-coloured required marker after the label (Super Admin parity). */
  required?: boolean;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ label, description, error, required, className, id, ...props }, ref) => {
    const inputId = id || `field-${Math.random().toString(36).slice(2, 9)}`;
    const descId = description ? `${inputId}-desc` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;

    return (
      <div className={cn("w-full", className)}>
        {label && (
          <label htmlFor={inputId} className="mb-1.5 flex items-center gap-1 text-[13px] font-semibold text-ink2">
            {label}
            {required && <span className="text-brand">*</span>}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-describedby={cn(descId, errorId)}
          aria-invalid={!!error}
          className={cn(
            "neo-field w-full h-10 rounded-xl border border-line bg-field px-3.5 text-sm text-ink outline-none transition-all duration-150",
            "placeholder:text-muted",
            "focus:border-brand focus:ring-4 focus:ring-brand/10",
            "hover:border-line2",
            error && "border-danger focus:border-danger focus:ring-danger/10",
            props.disabled && "opacity-50 pointer-events-none"
          )}
          {...props}
        />
        {description && !error && (
          <p id={descId} className="mt-1.5 text-[12px] text-muted">
            {description}
          </p>
        )}
        {error && (
          <p id={errorId} className="mt-1.5 text-[12px] font-medium text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Field.displayName = "Field";

export interface TextareaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  description?: string;
  error?: string;
}

export const TextareaField = forwardRef<HTMLTextAreaElement, TextareaFieldProps>(
  ({ label, description, error, className, id, ...props }, ref) => {
    const inputId = id || `textarea-${Math.random().toString(36).slice(2, 9)}`;
    const descId = description ? `${inputId}-desc` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;

    return (
      <div className={cn("w-full", className)}>
        {label && (
          <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-semibold text-ink2">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          aria-describedby={cn(descId, errorId)}
          aria-invalid={!!error}
          className={cn(
            "neo-field w-full rounded-xl border border-line bg-field px-3.5 py-2.5 text-sm text-ink outline-none transition-all duration-150 resize-none",
            "placeholder:text-muted",
            "focus:border-brand focus:ring-4 focus:ring-brand/10",
            "hover:border-line2",
            error && "border-danger focus:border-danger focus:ring-danger/10",
            props.disabled && "opacity-50 pointer-events-none"
          )}
          {...props}
        />
        {description && !error && (
          <p id={descId} className="mt-1.5 text-[12px] text-muted">
            {description}
          </p>
        )}
        {error && (
          <p id={errorId} className="mt-1.5 text-[12px] font-medium text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
);

TextareaField.displayName = "TextareaField";