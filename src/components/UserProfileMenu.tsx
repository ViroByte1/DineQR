"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Edit3,
  Loader2,
  LogOut,
  Mail,
  Shield,
  Store,
  User,
  X,
} from "lucide-react";
import { updateMyProfileAction } from "@/app/actions/profile";
import PasswordInput from "@/components/PasswordInput";
import type { Profile, Restaurant } from "@/types/database";

export default function UserProfileMenu({
  profile: initialProfile,
  restaurant,
  dark = false,
  onSignOut,
}: {
  profile: Profile;
  restaurant?: Restaurant | null;
  dark?: boolean;
  onSignOut: () => void;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [fullName, setFullName] = useState(initialProfile.full_name || "");
  const [email, setEmail] = useState(initialProfile.email || "");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  function openEditModal() {
    setFullName(profile.full_name || "");
    setEmail(profile.email || "");
    setNewPassword("");
    setErrorMsg(null);
    setOpen(false);
    setEditOpen(true);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const res = await updateMyProfileAction({
        fullName,
        email,
        newPassword: newPassword || undefined,
      });
      if (!res.ok) {
        setErrorMsg(res.error || "Failed to update profile");
        return;
      }
      if (res.profile) {
        setProfile(res.profile as Profile);
      }
      setEditOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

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
    profile.role === "super_admin" ? "Super Admin" : "Owner";

  const avatarGradient =
    profile.role === "super_admin"
      ? "bg-gradient-to-br from-purple-600 to-indigo-600"
      : "bg-gradient-to-br from-orange-500 to-amber-500";

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open account menu"
        className={`group flex items-center gap-2.5 rounded-full p-0.5 text-left transition sm:py-1 sm:pl-1 sm:pr-3 ${
          dark
            ? "text-white hover:bg-white/10 sm:bg-white/5 sm:ring-1 sm:ring-white/15"
            : "text-slate-900 hover:bg-slate-100 sm:bg-slate-100/80 sm:ring-1 sm:ring-slate-200/80"
        }`}
      >
        <div
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-sm ring-2 transition group-hover:scale-105 ${avatarGradient} ${
            dark ? "ring-white/20" : "ring-white"
          }`}
        >
          {initials || <User className="h-4 w-4" />}
          <span
            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ${
              dark ? "ring-slate-950" : "ring-white"
            }`}
          />
        </div>

        <div className="hidden min-w-0 max-w-[125px] sm:block">
          <div className="truncate text-xs font-bold leading-tight">
            {displayName}
          </div>
          <div
            className={`truncate text-[10px] leading-tight ${
              dark ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {roleLabel}
          </div>
        </div>

        <ChevronDown
          className={`hidden h-3.5 w-3.5 shrink-0 transition-transform sm:block ${
            open ? "rotate-180" : ""
          } text-slate-400`}
        />
      </button>

      {open && (
        <div className="animate-scale-in absolute right-0 z-50 mt-2.5 w-72 max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
          <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-orange-50/40 p-4">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-sm ring-2 ring-white ${avatarGradient}`}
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
                <Shield className="h-2.5 w-2.5" />{" "}
                {profile.role === "super_admin" ? "Super Admin" : "Restaurant Owner"}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 p-4 text-xs text-slate-600">
            {profile.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{profile.email}</span>
              </div>
            )}
            {restaurant && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Store className="h-3.5 w-3.5 shrink-0 text-orange-500" />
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

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={openEditModal}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" /> Edit Profile
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="animate-scale-in w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Edit My Profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Full Name
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  New Password (optional)
                </label>
                <PasswordInput
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
