"use client";

import { useState, useRef, useEffect } from "react";
import { Check, ChevronDown, Store } from "lucide-react";
import type { Restaurant } from "@/types/database";

export default function BranchSwitcher({
  current,
  restaurants,
  subtitle,
  dark = false,
  fullWidth = false,
  onSelect,
}: {
  current: Restaurant;
  restaurants: Restaurant[];
  subtitle: string;
  dark?: boolean;
  fullWidth?: boolean;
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
    <div
      className={`relative min-w-0 max-w-full ${fullWidth ? "w-full" : ""}`}
      ref={ref}
    >
      <button
        type="button"
        disabled={!hasMultiple}
        onClick={() => hasMultiple && setOpen((o) => !o)}
        className={`group flex w-full min-w-0 items-center justify-between gap-2 rounded-xl p-1.5 text-left transition ${
          fullWidth ? "" : "sm:w-auto sm:pr-2.5"
        } ${
          hasMultiple
            ? dark
              ? "cursor-pointer hover:bg-white/10"
              : "cursor-pointer hover:bg-slate-100"
            : "cursor-default"
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {current.logo_url ? (
            <img
              src={current.logo_url}
              alt={current.name}
              className={`h-9 w-9 shrink-0 rounded-xl border object-cover shadow-2xs ${
                dark ? "border-white/15 bg-white" : "border-slate-200 bg-white"
              }`}
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20">
              <Store className="h-4 w-4" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-extrabold tracking-tight">
                {current.name}
              </span>
              <span
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                  current.is_active ? "bg-emerald-400" : "bg-red-400"
                }`}
                title={current.is_active ? "Active" : "Closed"}
              />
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
        </div>

        {hasMultiple && (
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform ${
              open ? "rotate-180" : ""
            } ${dark ? "text-slate-400" : "text-slate-500"}`}
          />
        )}
      </button>

      {open && hasMultiple && (
        <div
          className={`animate-scale-in absolute left-0 z-50 mt-2 rounded-2xl border p-1.5 shadow-2xl ${
            fullWidth ? "right-0" : "w-72 max-w-[calc(100vw-24px)]"
          } ${
            dark
              ? "border-white/15 bg-slate-900 text-slate-100 ring-1 ring-black/40"
              : "border-slate-200 bg-white text-slate-900"
          }`}
        >
          <p
            className={`px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
              dark ? "text-slate-400" : "text-slate-400"
            }`}
          >
            Switch Restaurant Branch
          </p>
          <div className="max-h-60 space-y-1 overflow-y-auto">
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
                      ? dark
                        ? "bg-orange-500/20 text-orange-200 ring-1 ring-orange-400/30"
                        : "bg-orange-50 text-orange-900"
                      : dark
                      ? "text-slate-200 hover:bg-white/10"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {r.logo_url ? (
                      <img
                        src={r.logo_url}
                        alt={r.name}
                        className={`h-8 w-8 shrink-0 rounded-lg border object-cover ${
                          dark
                            ? "border-white/15 bg-white"
                            : "border-slate-200 bg-white"
                        }`}
                      />
                    ) : (
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          dark
                            ? "bg-slate-800 text-slate-300"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        <Store className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{r.name}</p>
                      <p
                        className={`truncate text-[11px] ${
                          dark ? "text-slate-400" : "text-slate-500"
                        }`}
                      >
                        {r.address || (r.is_active ? "Active" : "Closed")}
                      </p>
                    </div>
                  </div>
                  {selected && (
                    <Check
                      className={`h-4 w-4 shrink-0 ${
                        dark ? "text-orange-400" : "text-orange-600"
                      }`}
                    />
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
