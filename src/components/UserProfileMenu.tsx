"use client";

import { useState, useRef, useEffect } from "react";
import { ChevronDown, LogOut, Mail, Shield, Store, User } from "lucide-react";
import type { Profile, Restaurant } from "@/types/database";

export default function UserProfileMenu({
  profile,
  restaurant,
  dark = false,
  onSignOut,
}: {
  profile: Profile;
  restaurant?: Restaurant | null;
  dark?: boolean;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const displayName =
    profile.full_name?.trim() ||
    profile.email?.split("@")[0] ||
    (profile.role === "super_admin" ? "Super Admin" : "Restaurant Owner");

  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const roleLabel =
    profile.role === "super_admin" ? "Super Admin" : "Restaurant Owner";

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left transition ${
          dark
            ? "border-white/15 bg-white/5 text-white hover:bg-white/10"
            : "border-slate-200 bg-white text-slate-900 shadow-2xs hover:bg-slate-50"
        }`}
      >
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
            profile.role === "super_admin"
              ? "bg-purple-600 text-white"
              : "bg-orange-500 text-white"
          }`}
        >
          {initials || <User className="h-4 w-4" />}
        </div>
        <div className="hidden min-w-0 sm:block">
          <div className="truncate text-xs font-bold leading-tight">
            {displayName}
          </div>
          <div
            className={`truncate text-[11px] leading-tight ${
              dark ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {roleLabel}
          </div>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${
            open ? "rotate-180" : ""
          } ${dark ? "text-slate-400" : "text-slate-500"}`}
        />
      </button>

      {open && (
        <div className="animate-scale-in absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white ${
                profile.role === "super_admin" ? "bg-purple-600" : "bg-orange-500"
              }`}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{displayName}</p>
              <span
                className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  profile.role === "super_admin"
                    ? "bg-purple-100 text-purple-700"
                    : "bg-orange-100 text-orange-700"
                }`}
              >
                <Shield className="h-2.5 w-2.5" /> {roleLabel}
              </span>
            </div>
          </div>

          <div className="space-y-2 py-3 text-xs text-slate-600">
            {profile.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{profile.email}</span>
              </div>
            )}
            {restaurant && (
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Store className="h-3.5 w-3.5 text-orange-500" />
                  <span className="truncate">{restaurant.name}</span>
                </div>
                {restaurant.address && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {restaurant.address}
                  </p>
                )}
                {restaurant.phone && (
                  <p className="text-[11px] text-slate-500">{restaurant.phone}</p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
