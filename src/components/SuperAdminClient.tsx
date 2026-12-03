"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Plus,
  Trash2,
  Bell,
  KeyRound,
  Power,
  Store,
  CheckCheck,
  Upload,
  Loader2,
  X,
  UserPlus,
  Wallet,
  TrendingUp,
  Edit3,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import UserProfileMenu from "@/components/UserProfileMenu";
import PasswordInput from "@/components/PasswordInput";
import {
  createRestaurantWithOwnerAction,
  createSuperAdminAction,
  resetOwnerPasswordAction,
  updateRestaurantAndOwnerAction,
  type InitialMenuInput,
} from "@/app/admin/actions";
import {
  formatKarachiDateTime,
  formatPKR,
  getKarachiDayStartIso,
} from "@/lib/utils";
import type {
  MenuChange,
  Order,
  OwnerRestaurant,
  Profile,
  Restaurant,
} from "@/types/database";

interface AdminProps {
  profile: Profile;
  initialRestaurants: Restaurant[];
  initialOwners: Profile[];
  initialOwnerLinks: OwnerRestaurant[];
  initialOrders: Pick<Order, "id" | "restaurant_id" | "status" | "total" | "created_at">[];
  initialChanges: MenuChange[];
}

export default function SuperAdminClient({
  profile,
  initialRestaurants,
  initialOwners,
  initialOwnerLinks,
  initialOrders,
  initialChanges,
}: AdminProps) {
  const router = useRouter();
  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants);
  const [owners, setOwners] = useState<Profile[]>(initialOwners);
  const [ownerLinks, setOwnerLinks] = useState<OwnerRestaurant[]>(initialOwnerLinks);
  const [orders] = useState(initialOrders);
  const [changes, setChanges] = useState<MenuChange[]>(initialChanges);
  const [toast, setToast] = useState<string | null>(null);

  // Create restaurant + owner modal
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [rName, setRName] = useState("");
  const [rAddress, setRAddress] = useState("");
  const [rPhone, setRPhone] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [ownerMode, setOwnerMode] = useState<"new" | "existing">("new");
  const [existingOwnerId, setExistingOwnerId] = useState(
    initialOwners[0]?.id || ""
  );
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [menuRows, setMenuRows] = useState<InitialMenuInput[]>([
    { category: "Main Course", name: "Chicken Karahi (Half)", price: 1450 },
    { category: "Drinks", name: "Mint Margarita", price: 250 },
  ]);

  // Create Super Admin modal
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPass, setAdminPass] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<{
    userId: string;
    email: string;
    restaurantName: string;
  } | null>(null);
  const [newPass, setNewPass] = useState("");
  const [resetting, setResetting] = useState(false);

  // Edit restaurant & owner details modal
  const [editTarget, setEditTarget] = useState<{
    restaurantId: string;
    name: string;
    address: string;
    phone: string;
    logoFile: File | null;
    ownerUserId: string;
    ownerName: string;
    ownerEmail: string;
    newPassword: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("admin-menu-alerts")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "menu_changes" },
        async () => {
          const { data } = await supabase
            .from("menu_changes")
            .select("*, restaurant:restaurants(name)")
            .order("created_at", { ascending: false })
            .limit(40);
          if (data) setChanges(data as MenuChange[]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  function findOwnerForRestaurant(restaurantId: string): Profile | undefined {
    const link = ownerLinks.find((l) => l.restaurant_id === restaurantId);
    if (link) {
      const matched = owners.find((o) => o.id === link.user_id);
      if (matched) return matched;
    }
    return owners.find((o) => o.restaurant_id === restaurantId);
  }

  function countOwnerBranches(userId: string): number {
    const ids = new Set(
      ownerLinks.filter((l) => l.user_id === userId).map((l) => l.restaurant_id)
    );
    const prof = owners.find((o) => o.id === userId);
    if (prof?.restaurant_id) ids.add(prof.restaurant_id);
    return ids.size;
  }

  const salesStats = useMemo(() => {
    const dayStart = new Date(getKarachiDayStartIso()).getTime();
    const validOrders = orders.filter(
      (o) => o.status !== "cancelled" && o.status !== "rejected"
    );

    const byRest = new Map<string, { today: number; total: number }>();
    let combinedToday = 0;
    let combinedTotal = 0;

    for (const o of validOrders) {
      const amount = Number(o.total);
      const isToday = new Date(o.created_at).getTime() >= dayStart;
      const cur = byRest.get(o.restaurant_id) || { today: 0, total: 0 };
      cur.total += amount;
      combinedTotal += amount;
      if (isToday) {
        cur.today += amount;
        combinedToday += amount;
      }
      byRest.set(o.restaurant_id, cur);
    }

    return { byRest, combinedToday, combinedTotal };
  }, [orders]);

  const unreadCount = changes.filter((c) => !c.is_read).length;

  async function toggleRestaurantActive(r: Restaurant) {
    const supabase = createClient();
    const nextActive = !r.is_active;
    const { error } = await supabase
      .from("restaurants")
      .update({ is_active: nextActive })
      .eq("id", r.id);

    if (error) {
      notify(error.message);
      return;
    }
    setRestaurants((prev) =>
      prev.map((item) =>
        item.id === r.id ? { ...item, is_active: nextActive } : item
      )
    );
    notify(`${r.name} is now ${nextActive ? "Active" : "Deactivated (Closed)"}.`);
  }

  async function markChangeRead(id: string) {
    const supabase = createClient();
    await supabase.from("menu_changes").update({ is_read: true }).eq("id", id);
    setChanges((prev) =>
      prev.map((c) => (c.id === id ? { ...c, is_read: true } : c))
    );
  }

  async function markAllRead() {
    const supabase = createClient();
    const unreadIds = changes.filter((c) => !c.is_read).map((c) => c.id);
    if (!unreadIds.length) return;
    await supabase
      .from("menu_changes")
      .update({ is_read: true })
      .in("id", unreadIds);
    setChanges((prev) => prev.map((c) => ({ ...c, is_read: true })));
  }

  async function handleCreateRestaurant(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      let logoUrl: string | null = null;
      if (logoFile) {
        const supabase = createClient();
        const ext = logoFile.name.split(".").pop() || "png";
        const path = `logos/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("food-photos")
          .upload(path, logoFile, { upsert: true });
        if (upErr) {
          notify(`Logo upload error: ${upErr.message}`);
          setCreating(false);
          return;
        }
        logoUrl = supabase.storage.from("food-photos").getPublicUrl(path).data
          .publicUrl;
      }

      const res = await createRestaurantWithOwnerAction({
        name: rName,
        address: rAddress,
        phone: rPhone,
        logoUrl,
        existingOwnerId:
          ownerMode === "existing" ? existingOwnerId : undefined,
        ownerName,
        ownerEmail,
        tempPassword,
        initialMenu: menuRows,
      });

      if (!res.ok) {
        notify(res.error || "Failed to create restaurant");
        setCreating(false);
        return;
      }

      setShowCreate(false);
      setRName("");
      setRAddress("");
      setRPhone("");
      setLogoFile(null);
      setOwnerName("");
      setOwnerEmail("");
      setTempPassword("");
      notify(
        ownerMode === "existing"
          ? "Branch added to existing food chain owner!"
          : "Restaurant & isolated Owner account created!"
      );

      if (res.restaurant) {
        const newRest = res.restaurant as Restaurant;
        setRestaurants((prev) => [newRest, ...prev]);
        if (res.linkedOwnerId) {
          setOwnerLinks((prev) => [
            ...prev,
            { user_id: res.linkedOwnerId, restaurant_id: newRest.id },
          ]);
        }
      }
      if (res.ownerProfile) {
        const prof = res.ownerProfile as Profile;
        setOwners((prev) => [...prev, prof]);
        setExistingOwnerId(prof.id);
      }
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateSuperAdmin(e: React.FormEvent) {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      const res = await createSuperAdminAction({
        fullName: adminName,
        email: adminEmail,
        password: adminPass,
      });
      if (!res.ok) {
        notify(res.error || "Failed to create Super Admin");
        return;
      }
      setShowAddAdmin(false);
      setAdminName("");
      setAdminEmail("");
      setAdminPass("");
      notify("New Super Admin account created!");
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await resetOwnerPasswordAction(resetTarget.userId, newPass);
      if (!res.ok) {
        notify(res.error || "Password reset failed");
        return;
      }
      notify(`Password updated for ${resetTarget.email}`);
      setResetTarget(null);
      setNewPass("");
    } finally {
      setResetting(false);
    }
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100/70 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-500/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
                Super Admin
              </h1>
              <p className="text-xs text-slate-500">
                Multi-Restaurant &amp; Food Chain Control
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowAddAdmin(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <UserPlus className="h-4 w-4 text-purple-600" />
              <span className="hidden sm:inline">Add Super Admin</span>
              <span className="sm:hidden">Admin</span>
            </button>
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm shadow-purple-500/25 transition hover:-translate-y-0.5"
            >
              <Plus className="h-4 w-4" /> Create Restaurant
            </button>
            <UserProfileMenu profile={profile} onSignOut={handleLogout} />
          </div>
        </div>
      </header>

      {toast && (
        <div className="animate-slide-up fixed bottom-5 left-4 right-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-xl md:left-auto md:right-5 md:text-left">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Restaurants</p>
              <Store className="h-4 w-4 text-purple-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold">{restaurants.length}</p>
          </div>
          <div className="animate-fade-up rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-orange-700">
                Combined Today (PKT)
              </p>
              <TrendingUp className="h-4 w-4 text-orange-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-orange-600">
              {formatPKR(salesStats.combinedToday)}
            </p>
          </div>
          <div className="animate-fade-up rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-emerald-700">
                Combined Total
              </p>
              <Wallet className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-emerald-600">
              {formatPKR(salesStats.combinedTotal)}
            </p>
          </div>
          <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Unread Alerts</p>
              <Bell className="h-4 w-4 text-purple-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-purple-600">
              {unreadCount}
            </p>
          </div>
        </div>

        <section className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Store className="h-4 w-4 text-purple-600" /> All Restaurants
            </h2>
            <span className="text-xs text-slate-500">
              Assign multiple branches to one owner for a food chain—each owner sees only their own restaurants.
            </span>
          </div>
          {/* Mobile Restaurant Cards */}
          <div className="space-y-3 md:hidden">
            {restaurants.map((r) => {
              const owner = findOwnerForRestaurant(r.id);
              const branchCount = owner ? countOwnerBranches(owner.id) : 0;
              const stat = salesStats.byRest.get(r.id) || {
                today: 0,
                total: 0,
              };
              return (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {r.logo_url ? (
                        <img
                          src={r.logo_url}
                          alt={r.name}
                          className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                          <Store className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-bold">{r.name}</p>
                        {(r.address || r.phone) && (
                          <p className="truncate text-[11px] text-slate-400">
                            {[r.address, r.phone].filter(Boolean).join(" • ")}
                          </p>
                        )}
                        <p className="truncate text-xs text-slate-500">
                          {owner ? `${owner.full_name || "Owner"} • ${owner.email}` : "Unassigned"}
                        </p>
                        {branchCount > 1 && (
                          <span className="mt-0.5 inline-block rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                            Chain ({branchCount} branches)
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        r.is_active
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {r.is_active ? "Active" : "Closed"}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-white p-2.5 text-xs">
                    <div>
                      <span className="text-slate-400">Today</span>
                      <p className="font-bold text-slate-900">
                        {formatPKR(stat.today)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Total</span>
                      <p className="font-bold text-slate-900">
                        {formatPKR(stat.total)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => toggleRestaurantActive(r)}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        r.is_active
                          ? "border-red-200 bg-red-50 text-red-700"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {r.is_active ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      onClick={() =>
                        setEditTarget({
                          restaurantId: r.id,
                          name: r.name,
                          address: r.address || "",
                          phone: r.phone || "",
                          logoFile: null,
                          ownerUserId: owner?.id || "",
                          ownerName: owner?.full_name || "",
                          ownerEmail: owner?.email || "",
                          newPassword: "",
                        })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    {owner && (
                      <button
                        onClick={() =>
                          setResetTarget({
                            userId: owner.id,
                            email: owner.email || "",
                            restaurantName: r.name,
                          })
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Reset Pass
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Restaurants Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-3">Restaurant</th>
                  <th className="py-2.5 pr-3">Owner / Chain</th>
                  <th className="py-2.5 pr-3">Today Sales</th>
                  <th className="py-2.5 pr-3">Total Sales</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {restaurants.map((r) => {
                  const owner = findOwnerForRestaurant(r.id);
                  const branchCount = owner ? countOwnerBranches(owner.id) : 0;
                  const stat = salesStats.byRest.get(r.id) || {
                    today: 0,
                    total: 0,
                  };
                  return (
                    <tr key={r.id} className="transition hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          {r.logo_url ? (
                            <img
                              src={r.logo_url}
                              alt={r.name}
                              className="h-10 w-10 rounded-xl border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                              <Store className="h-4 w-4" />
                            </div>
                          )}
                          <div>
                            <div className="font-bold">{r.name}</div>
                            <div className="text-xs text-slate-400">
                              {[r.address, r.phone].filter(Boolean).join(" • ") || "No address or phone"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-xs">
                        {owner ? (
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                              <span>{owner.full_name || "Owner"}</span>
                              {branchCount > 1 && (
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                  {branchCount} branches
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500">{owner.email}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 font-semibold">
                        {formatPKR(stat.today)}
                      </td>
                      <td className="py-3 pr-3 font-bold text-slate-800">
                        {formatPKR(stat.total)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            r.is_active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {r.is_active ? "Active" : "Closed"}
                        </span>
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={() => toggleRestaurantActive(r)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                              r.is_active
                                ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {r.is_active ? "Deactivate" : "Activate"}
                          </button>

                          <button
                            onClick={() =>
                              setEditTarget({
                                restaurantId: r.id,
                                name: r.name,
                                address: r.address || "",
                                phone: r.phone || "",
                                logoFile: null,
                                ownerUserId: owner?.id || "",
                                ownerName: owner?.full_name || "",
                                ownerEmail: owner?.email || "",
                                newPassword: "",
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </button>

                          {owner && (
                            <button
                              onClick={() =>
                                setResetTarget({
                                  userId: owner.id,
                                  email: owner.email || "",
                                  restaurantName: r.name,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              <KeyRound className="h-3.5 w-3.5" /> Reset Password
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Bell className="h-4 w-4 text-purple-600" /> Owner Menu Change Alerts
              {unreadCount > 0 && (
                <span className="rounded-full bg-purple-600 px-2 py-0.5 text-xs text-white">
                  {unreadCount} new
                </span>
              )}
            </h2>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
              </button>
            )}
          </div>

          {changes.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No menu changes recorded yet. When an owner adds, edits, or deletes a dish, an alert appears here automatically.
            </p>
          ) : (
            <div className="space-y-2.5">
              {changes.map((c) => (
                <div
                  key={c.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 transition ${
                    c.is_read
                      ? "border-slate-200 bg-white"
                      : "border-purple-300 bg-purple-50/60"
                  }`}
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {c.restaurant?.name || "Restaurant"}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-500">
                        {formatKarachiDateTime(c.created_at)}
                      </span>
                      {!c.is_read && (
                        <span className="rounded-full bg-purple-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          UNREAD
                        </span>
                      )}
                    </div>
                    <div className="grid gap-1 text-slate-700 sm:grid-cols-2 sm:gap-4">
                      <div>
                        <span className="font-semibold text-red-600">Old: </span>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">
                          {c.old_value ? JSON.stringify(c.old_value) : "New item"}
                        </code>
                      </div>
                      <div>
                        <span className="font-semibold text-emerald-700">New: </span>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">
                          {c.new_value ? JSON.stringify(c.new_value) : "Deleted"}
                        </code>
                      </div>
                    </div>
                  </div>
                  {!c.is_read && (
                    <button
                      onClick={() => markChangeRead(c.id)}
                      className="rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-50"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Create Restaurant + New/Existing Owner Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="animate-scale-in max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold">
                  Create Restaurant / Food Chain Branch
                </h2>
                <p className="text-xs text-slate-500">
                  Each owner only sees restaurants assigned to their account.
                </p>
              </div>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRestaurant} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={rName}
                  onChange={(e) => setRName(e.target.value)}
                  placeholder="Restaurant / Branch Name *"
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:py-2 sm:text-sm"
                />
                <input
                  value={rPhone}
                  onChange={(e) => setRPhone(e.target.value)}
                  placeholder="Phone (e.g. +92 300 ...)"
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:py-2 sm:text-sm"
                />
                <input
                  value={rAddress}
                  onChange={(e) => setRAddress(e.target.value)}
                  placeholder="Address"
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:col-span-2 sm:py-2 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Upload className="h-3.5 w-3.5" /> Restaurant Logo (optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-purple-50 file:px-3 file:py-1.5 file:font-semibold file:text-purple-700"
                />
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Owner Assignment
                  </p>
                  {owners.length > 0 && (
                    <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setOwnerMode("new")}
                        className={`rounded-lg px-3 py-1 transition ${
                          ownerMode === "new"
                            ? "bg-white text-purple-700 shadow-2xs"
                            : "text-slate-600"
                        }`}
                      >
                        New Owner
                      </button>
                      <button
                        type="button"
                        onClick={() => setOwnerMode("existing")}
                        className={`rounded-lg px-3 py-1 transition ${
                          ownerMode === "existing"
                            ? "bg-white text-purple-700 shadow-2xs"
                            : "text-slate-600"
                        }`}
                      >
                        Existing Chain Owner
                      </button>
                    </div>
                  )}
                </div>

                {ownerMode === "existing" && owners.length > 0 ? (
                  <select
                    value={existingOwnerId}
                    onChange={(e) => setExistingOwnerId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm"
                  >
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.full_name || "Owner"} ({o.email})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      required={ownerMode === "new"}
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Owner Name *"
                      className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:py-2 sm:text-sm"
                    />
                    <input
                      required={ownerMode === "new"}
                      type="email"
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="Owner Email *"
                      className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:py-2 sm:text-sm"
                    />
                    <PasswordInput
                      required={ownerMode === "new"}
                      minLength={6}
                      value={tempPassword}
                      onChange={(e) => setTempPassword(e.target.value)}
                      placeholder="Temp Password (6+ chars) *"
                      className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:py-2 sm:text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Initial Menu Items
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setMenuRows((prev) => [
                        ...prev,
                        { category: "Main Course", name: "", price: 0 },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Row
                  </button>
                </div>

                <div className="space-y-2.5">
                  {menuRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-12 sm:border-0 sm:bg-transparent sm:p-0"
                    >
                      <input
                        value={row.category}
                        onChange={(e) =>
                          setMenuRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, category: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Category"
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-base sm:col-span-4 sm:py-1.5 sm:text-xs"
                      />
                      <input
                        value={row.name}
                        onChange={(e) =>
                          setMenuRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, name: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Dish Name"
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-base sm:col-span-5 sm:py-1.5 sm:text-xs"
                      />
                      <div className="flex gap-2 sm:col-span-3">
                        <input
                          type="number"
                          min={0}
                          value={row.price}
                          onChange={(e) =>
                            setMenuRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, price: Number(e.target.value) }
                                  : r
                              )
                            )
                          }
                          placeholder="Price"
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setMenuRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="flex items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 text-red-600 sm:border-0 sm:bg-transparent sm:px-1 sm:text-slate-400 sm:hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-60"
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                {creating ? "Creating..." : "Create Restaurant & Seed Menu"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Super Admin Modal */}
      {showAddAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="animate-scale-in w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Add Super Admin</h2>
              <button
                onClick={() => setShowAddAdmin(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-slate-500">
              Super Admins manage all restaurants. To add restaurants for a specific food chain owner only, use &quot;Create Restaurant&quot; and select &quot;Existing Chain Owner&quot;.
            </p>
            <form onSubmit={handleCreateSuperAdmin} className="space-y-3">
              <input
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
              />
              <input
                required
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
              />
              <PasswordInput
                required
                minLength={6}
                value={adminPass}
                onChange={(e) => setAdminPass(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
              />
              <button
                type="submit"
                disabled={creatingAdmin}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-60"
              >
                {creatingAdmin && <Loader2 className="h-4 w-4 animate-spin" />}
                {creatingAdmin ? "Creating..." : "Create Super Admin"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Restaurant & Owner Details Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="animate-scale-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">
                Edit Restaurant &amp; Owner Details
              </h2>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingEdit(true);
                try {
                  let uploadedLogoUrl: string | undefined = undefined;
                  if (editTarget.logoFile) {
                    const supabase = createClient();
                    const ext =
                      editTarget.logoFile.name.split(".").pop() || "png";
                    const path = `logos/${editTarget.restaurantId}-${Date.now()}.${ext}`;
                    const { error: upErr } = await supabase.storage
                      .from("food-photos")
                      .upload(path, editTarget.logoFile, { upsert: true });
                    if (upErr) {
                      notify(`Logo upload error: ${upErr.message}`);
                      return;
                    }
                    uploadedLogoUrl = supabase.storage
                      .from("food-photos")
                      .getPublicUrl(path).data.publicUrl;
                  }

                  const res = await updateRestaurantAndOwnerAction({
                    restaurantId: editTarget.restaurantId,
                    name: editTarget.name,
                    address: editTarget.address,
                    phone: editTarget.phone,
                    logoUrl: uploadedLogoUrl,
                    ownerUserId: editTarget.ownerUserId || undefined,
                    ownerName: editTarget.ownerName,
                    ownerEmail: editTarget.ownerEmail,
                    newPassword: editTarget.newPassword || undefined,
                  });

                  if (!res.ok) {
                    notify(res.error || "Failed to save changes");
                    return;
                  }

                  if (res.restaurant) {
                    const updatedR = res.restaurant as Restaurant;
                    setRestaurants((prev) =>
                      prev.map((x) => (x.id === updatedR.id ? updatedR : x))
                    );
                  }
                  if (res.ownerProfile) {
                    const updatedP = res.ownerProfile as Profile;
                    setOwners((prev) =>
                      prev.map((x) => (x.id === updatedP.id ? updatedP : x))
                    );
                  }

                  setEditTarget(null);
                  notify("Restaurant & owner details updated!");
                  router.refresh();
                } finally {
                  setSavingEdit(false);
                }
              }}
              className="space-y-4"
            >
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Restaurant Details
                </p>
                <input
                  required
                  value={editTarget.name}
                  onChange={(e) =>
                    setEditTarget({ ...editTarget, name: e.target.value })
                  }
                  placeholder="Restaurant Name *"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    value={editTarget.phone}
                    onChange={(e) =>
                      setEditTarget({ ...editTarget, phone: e.target.value })
                    }
                    placeholder="Phone"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                  />
                  <input
                    value={editTarget.address}
                    onChange={(e) =>
                      setEditTarget({ ...editTarget, address: e.target.value })
                    }
                    placeholder="Address"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Upload className="h-3.5 w-3.5" /> Update Logo (optional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setEditTarget({
                        ...editTarget,
                        logoFile: e.target.files?.[0] || null,
                      })
                    }
                    className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-purple-50 file:px-3 file:py-1.5 file:font-semibold file:text-purple-700"
                  />
                </div>
              </div>

              {editTarget.ownerUserId && (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Owner Account Details
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      value={editTarget.ownerName}
                      onChange={(e) =>
                        setEditTarget({
                          ...editTarget,
                          ownerName: e.target.value,
                        })
                      }
                      placeholder="Owner Name *"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                    <input
                      required
                      type="email"
                      value={editTarget.ownerEmail}
                      onChange={(e) =>
                        setEditTarget({
                          ...editTarget,
                          ownerEmail: e.target.value,
                        })
                      }
                      placeholder="Owner Email *"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                    />
                  </div>
                  <PasswordInput
                    minLength={6}
                    value={editTarget.newPassword}
                    onChange={(e) =>
                      setEditTarget({
                        ...editTarget,
                        newPassword: e.target.value,
                      })
                    }
                    placeholder="New Password (optional, min 6 chars)"
                    className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                  />
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-60"
                >
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Owner Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="animate-scale-in w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">Reset Owner Password</h2>
            <p className="mt-1 text-xs text-slate-500">
              {resetTarget.restaurantName} ({resetTarget.email})
            </p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-3">
              <PasswordInput
                required
                minLength={6}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={resetting}
                  className="flex-1 rounded-xl bg-purple-600 px-4 py-2 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-60"
                >
                  {resetting ? "Updating..." : "Update Password"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(null);
                    setNewPass("");
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold"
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
