"use client";

import { useState, useRef, useEffect } from "react";
import { Check, ChevronDown, Store } from "lucide-react";
import type { Restaurant } from "@/types/database";

export default function BranchSwitcher({
  current,
  restaurants,
  subtitle,
  dark = false,
  onSelect,
}: {
  current: Restaurant;
  restaurants: Restaurant[];
  subtitle: string;
  dark?: boolean;
  onSelect: (restaurantId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const hasMultiple = restaurants.length > 1;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  return (
    <div className="relative min-w-0" ref={ref}>
      <button
        type="button"
        disabled={!hasMultiple}
        onClick={() => hasMultiple && setOpen((o) => !o)}
        className={`group flex min-w-0 items-center gap-2.5 rounded-xl p-1 pr-2 text-left transition ${
          hasMultiple
            ? dark
              ? "cursor-pointer hover:bg-white/10"
              : "cursor-pointer hover:bg-slate-100"
            : "cursor-default"
        }`}
      >
        {current.logo_url ? (
          <img
            src={current.logo_url}
            alt={current.name}
            className={`h-10 w-10 shrink-0 rounded-xl border object-cover shadow-2xs ${
              dark ? "border-white/15" : "border-slate-200"
            }`}
          />
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20">
            <Store className="h-5 w-5" />
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-extrabold tracking-tight sm:text-base">
              {current.name}
            </span>
            {hasMultiple && (
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${
                  open ? "rotate-180" : ""
                } ${dark ? "text-slate-400" : "text-slate-500"}`}
              />
            )}
            <span
              className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase sm:inline-flex ${
                current.is_active
                  ? dark
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-emerald-100 text-emerald-700"
                  : dark
                  ? "bg-red-500/20 text-red-300"
                  : "bg-red-100 text-red-700"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  current.is_active ? "bg-emerald-500" : "bg-red-500"
                }`}
              />
              {current.is_active ? "Active" : "Closed"}
            </span>
          </div>
          <p
            className={`truncate text-[11px] ${
              dark ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {hasMultiple
              ? `${subtitle} • ${restaurants.length} branches`
              : subtitle}
          </p>
        </div>
      </button>

      {open && hasMultiple && (
        <div className="animate-scale-in absolute left-0 z-50 mt-2 w-72 max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-2xl">
          <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Switch Restaurant Branch
          </p>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {restaurants.map((r) => {
              const selected = r.id === current.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (!selected) onSelect(r.id);
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                    selected
                      ? "bg-orange-50 text-orange-900"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {r.logo_url ? (
                      <img
                        src={r.logo_url}
                        alt={r.name}
                        className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                        <Store className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{r.name}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {r.address || (r.is_active ? "Active" : "Closed")}
                      </p>
                    </div>
                  </div>
                  {selected && (
                    <Check className="h-4 w-4 shrink-0 text-orange-600" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
