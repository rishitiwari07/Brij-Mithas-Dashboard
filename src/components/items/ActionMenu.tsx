"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";

export default function ActionMenu({
  onEdit,
  onDelete,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const computePosition = useCallback(() => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const menuWidth = 160;
    const gap = 6;
    const MENU_HEIGHT = 120;

    let top: number;
    let left: number;

    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow >= MENU_HEIGHT + gap) {
      top = rect.bottom + gap;
    } else {
      top = rect.top - gap - MENU_HEIGHT;
    }

    left = rect.right - menuWidth;
    if (left < 8) left = 8;
    if (left + menuWidth > window.innerWidth - 8) {
      left = window.innerWidth - menuWidth - 8;
    }

    setMenuStyle({ position: "fixed", top, left, width: menuWidth, zIndex: 50 });
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      computePosition();
      window.addEventListener("resize", computePosition);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("resize", computePosition);
    };
  }, [open, computePosition]);

  const menu = open
    ? createPortal(
        <div
          className="bg-white border border-line rounded-2xl shadow-pop py-1.5 animate-in"
          style={menuStyle}
          ref={ref}
        >
          {onEdit && (
            <button
              onClick={() => { onEdit(); setOpen(false); }}
              className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] font-medium text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors rounded-lg mx-0.5"
            >
              <Pencil className="w-4 h-4" />
              Edit Item
            </button>
          )}
          {onDelete && (
            <>
              <div className="my-1.5 border-t border-divider mx-3" />
              <button
                onClick={() => { onDelete(); setOpen(false); }}
                className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] font-medium text-danger hover:bg-danger-light transition-colors rounded-lg mx-0.5"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            </>
          )}
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="relative" ref={ref}>
      <button
        ref={btnRef}
        onClick={() => setOpen((p) => !p)}
        className="p-2 rounded-xl hover:bg-surface-hover transition-all duration-150 active:scale-95"
      >
        <MoreVertical className="w-4 h-4 text-text-muted" />
      </button>
      {menu}
    </div>
  );
}
