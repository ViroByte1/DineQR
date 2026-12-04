"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type ModalAccent = "orange" | "purple" | "red" | "slate";
type ModalSize = "sm" | "md" | "lg" | "2xl";

const ACCENT_ICON_BG: Record<ModalAccent, string> = {
  orange: "bg-orange-100 text-orange-600 ring-1 ring-orange-200/80",
  purple: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80",
  red: "bg-red-100 text-red-600 ring-1 ring-red-200/80",
  slate: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
};

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  "2xl": "max-w-2xl",
};

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  accent = "orange",
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  accent?: ModalAccent;
  size?: ModalSize;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`animate-scale-in flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white text-slate-900 shadow-2xl ${SIZE_CLASSES[size]}`}
      >
        {/* Sticky Modal Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-b from-slate-50/80 to-white px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${ACCENT_ICON_BG[accent]}`}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>,
    document.body
  );
}
