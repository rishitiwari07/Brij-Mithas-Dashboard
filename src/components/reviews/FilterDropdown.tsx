"use client";

import { useState, useRef, useEffect } from "react";
import { SlidersHorizontal, ChevronDown } from "lucide-react";

const options = [
  "All Ratings",
  "5 Star",
  "4 Star",
  "3 Star",
  "2 Star",
  "1 Star",
];

export default function FilterDropdown({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) {
      document.addEventListener("mousedown", handleClick);
      document.addEventListener("keydown", handleKey);
    }
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-text-primary bg-white border border-line rounded-full hover:bg-surface-hover transition-all shadow-sm cursor-pointer"
      >
        <SlidersHorizontal className="w-4 h-4 text-text-secondary" />
        {value}
        <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 w-[180px] bg-white border border-line rounded-2xl shadow-pop py-1.5 z-50 animate-in">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChange(opt);
                setOpen(false);
              }}
              className={`w-full px-3.5 py-2.5 text-[12px] font-medium text-left transition-colors whitespace-nowrap rounded-lg mx-0.5 ${
                value === opt
                  ? "bg-primary text-white"
                  : "text-text-secondary hover:bg-surface3 hover:text-ink"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
