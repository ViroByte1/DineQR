"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GitBranch,
  Plus,
  Users,
  Bell,
  Power,
  Edit3,
  Trash2,
  CheckCheck,
  Store,
  Loader2,
  TrendingUp,
  Wallet,
  ChefHat,
  UserCog,
  MapPin,
  Phone,
  KeyRound,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import PasswordInput from "@/components/PasswordInput";
import Modal from "@/components/ui/Modal";
import StatCard from "@/components/ui/StatCard";
import ImageUploadDropzone from "@/components/ui/ImageUploadDropzone";
import PhoneInput from "@/components/ui/PhoneInput";
import {
  createBranchStaffAction,
  deleteBranchStaffAction,
  toggleBranchActiveAction,
  updateBranchDetailsAction,
  updateBranchStaffAction,
} from "@/app/owner/actions";
import {
  formatKarachiDateTime,
  formatPKR,
  getKarachiDayStartIso,
} from "@/lib/utils";
import type {
  MenuChange,
  Order,
  Profile,
  Restaurant,
} from "@/types/database";

function formatMenuSnapshot(val: Record<string, unknown> | null): string {
  if (!val) return "—";
  const name = typeof val.name === "string" ? val.name : "";
  const price =
    typeof val.price === "number" || typeof val.price === "string"
      ? formatPKR(Number(val.price))
      : "";
  const avail =
    typeof val.is_available === "boolean"
      ? val.is_available
        ? "Available"
        : "Sold Out"
      : "";
  const parts = [name, price, avail].filter(Boolean);
  return parts.length > 0 ? parts.join(" • ") : JSON.stringify(val);
}

export type ChainSection = "branches" | "staff" | "alerts";

export default function OwnerChainTab({
  branches,
  setBranches,
  currentBranchId,
  allBranchOrders,
  staff,
  setStaff,
  menuChanges,
  setMenuChanges,
  notify,
  activeSection,
  onSectionChange,
}: {
  branches: Restaurant[];
  setBranches: React.Dispatch<React.SetStateAction<Restaurant[]>>;
  currentBranchId: string | null;
  allBranchOrders: Pick<
    Order,
    "id" | "restaurant_id" | "status" | "total" | "created_at"
  >[];
  staff: Profile[];
  setStaff: React.Dispatch<React.SetStateAction<Profile[]>>;
  menuChanges: MenuChange[];
  setMenuChanges: React.Dispatch<React.SetStateAction<MenuChange[]>>;
  notify: (msg: string) => void;
  activeSection?: ChainSection;
  onSectionChange?: (section: ChainSection) => void;
}) {
  const router = useRouter();
  const [internalSection, setInternalSection] =
    useState<ChainSection>("branches");
  const currentSection = activeSection ?? internalSection;
  const setSection = onSectionChange ?? setInternalSection;

  // Edit Branch modal
  const [editBranch, setEditBranch] = useState<{
    id: string;
    name: string;
    phone: string;
    address: string;
    currentLogoUrl: string | null;
    logoFile: File | null;
  } | null>(null);
  const [savingBranch, setSavingBranch] = useState(false);

  // Add Staff modal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [sBranchId, setSBranchId] = useState(
    currentBranchId || branches[0]?.id || ""
  );
  const [sRole, setSRole] = useState<"branch_manager" | "kitchen_staff">(
    "kitchen_staff"
  );
  const [sName, setSName] = useState("");
  const [sEmail, setSEmail] = useState("");
  const [sPassword, setSPassword] = useState("");
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Edit Staff modal
  const [editStaff, setEditStaff] = useState<{
    id: string;
    restaurantId: string;
    role: "branch_manager" | "kitchen_staff";
    fullName: string;
    email: string;
    newPassword: string;
  } | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  const chainSales = useMemo(() => {
    const dayStart = new Date(getKarachiDayStartIso()).getTime();
    const valid = allBranchOrders.filter(
      (o) => o.status !== "cancelled" && o.status !== "rejected"
    );
    const byBranch = new Map<string, { today: number; total: number }>();
    let combinedToday = 0;
    let combinedTotal = 0;

    for (const o of valid) {
      const amt = Number(o.total);
      const isToday = new Date(o.created_at).getTime() >= dayStart;
      const cur = byBranch.get(o.restaurant_id) || { today: 0, total: 0 };
      cur.total += amt;
      combinedTotal += amt;
      if (isToday) {
        cur.today += amt;
        combinedToday += amt;
      }
      byBranch.set(o.restaurant_id, cur);
    }

    return { byBranch, combinedToday, combinedTotal };
  }, [allBranchOrders]);

  const unreadAlerts = menuChanges.filter((c) => !c.is_read).length;
  const activeBranchesCount = branches.filter((b) => b.is_active).length;

  async function uploadLogoIfSelected(file: File | null, prefix: string) {
    if (!file) return null;
    const supabase = createClient();
    const ext = file.name.split(".").pop() || "png";
    const path = `logos/${prefix}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("food-photos")
      .upload(path, file, { upsert: true });
    if (error) {
      throw new Error(`Logo upload failed: ${error.message}`);
    }
    return supabase.storage.from("food-photos").getPublicUrl(path).data
      .publicUrl;
  }

  async function handleSaveBranchEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editBranch) return;
    setSavingBranch(true);
    try {
      let logoUrl: string | undefined = undefined;
      if (editBranch.logoFile) {
        try {
          logoUrl =
            (await uploadLogoIfSelected(editBranch.logoFile, editBranch.id)) ||
            undefined;
        } catch (err) {
          notify(err instanceof Error ? err.message : "Logo upload failed");
          return;
        }
      }

      const res = await updateBranchDetailsAction({
        restaurantId: editBranch.id,
        name: editBranch.name,
        phone: editBranch.phone,
        address: editBranch.address,
        logoUrl,
      });
      if (!res.ok || !res.branch) {
        notify(res.error || "Failed to update branch");
        return;
      }
      const updated = res.branch as Restaurant;
      setBranches((prev) =>
        prev.map((x) => (x.id === updated.id ? updated : x))
      );
      setEditBranch(null);
      notify("Branch details updated!");
      router.refresh();
    } finally {
      setSavingBranch(false);
    }
  }

  async function handleToggleBranch(b: Restaurant) {
    const res = await toggleBranchActiveAction(b.id, !b.is_active);
    if (!res.ok || !res.branch) {
      notify(res.error || "Failed to update branch");
      return;
    }
    const updated = res.branch as Restaurant;
    setBranches((prev) =>
      prev.map((x) => (x.id === updated.id ? updated : x))
    );
    notify(`${updated.name} is now ${updated.is_active ? "Active" : "Closed"}.`);
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setCreatingStaff(true);
    try {
      const res = await createBranchStaffAction({
        restaurantId: sBranchId,
        role: sRole,
        fullName: sName,
        email: sEmail,
        password: sPassword,
      });
      if (!res.ok || !res.staff) {
        notify(res.error || "Failed to create staff login");
        return;
      }
      setStaff((prev) => [...prev, res.staff as Profile]);
      setShowAddStaff(false);
      setSName("");
      setSEmail("");
      setSPassword("");
      notify("Staff login created!");
    } finally {
      setCreatingStaff(false);
    }
  }

  async function handleSaveStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!editStaff) return;
    setSavingStaff(true);
    try {
      const res = await updateBranchStaffAction({
        staffUserId: editStaff.id,
        restaurantId: editStaff.restaurantId,
        role: editStaff.role,
        fullName: editStaff.fullName,
        email: editStaff.email,
        newPassword: editStaff.newPassword || undefined,
      });
      if (!res.ok || !res.staff) {
        notify(res.error || "Failed to update staff");
        return;
      }
      const updated = res.staff as Profile;
      setStaff((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setEditStaff(null);
      notify("Staff details & credentials updated!");
    } finally {
      setSavingStaff(false);
    }
  }

  async function handleDeleteStaff(staffId: string) {
    const res = await deleteBranchStaffAction(staffId);
    if (!res.ok) {
      notify(res.error || "Failed to remove staff");
      return;
    }
    setStaff((prev) => prev.filter((s) => s.id !== staffId));
    notify("Staff account removed.");
  }

  async function markRead(id: string) {
    const supabase = createClient();
    await supabase.from("menu_changes").update({ is_read: true }).eq("id", id);
    setMenuChanges((prev) =>
      prev.map((c) => (c.id === id ? { ...c, is_read: true } : c))
    );
  }

  async function markAllRead() {
    const ids = menuChanges.filter((c) => !c.is_read).map((c) => c.id);
    if (!ids.length) return;
    const supabase = createClient();
    await supabase
      .from("menu_changes")
      .update({ is_read: true })
      .in("id", ids);
    setMenuChanges((prev) => prev.map((c) => ({ ...c, is_read: true })));
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar for mobile/tablet or onboarding state */}
      <div
        className={`no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 ${currentBranchId ? "lg:hidden" : ""
          }`}
      >
        {(
          [
            {
              id: "branches" as ChainSection,
              label: `Branches (${branches.length})`,
              icon: Store,
              badge: 0,
            },
            {
              id: "staff" as ChainSection,
              label: `Staff Logins (${staff.length})`,
              icon: Users,
              badge: 0,
            },
            {
              id: "alerts" as ChainSection,
              label: "Menu Alerts",
              icon: Bell,
              badge: unreadAlerts,
            },
          ] as const
        ).map((sub) => {
          const Icon = sub.icon;
          const active = currentSection === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSection(sub.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${active
                  ? "bg-slate-900 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{sub.label}</span>
              {sub.badge > 0 && (
                <span className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {sub.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: BRANCHES & CHAIN OVERVIEW */}
      {currentSection === "branches" && (
        <div className="space-y-5">
          {/* Combined Chain Summary */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <StatCard
              label="Total Branches"
              value={branches.length}
              subtext={`${activeBranchesCount} accepting orders`}
              icon={<GitBranch className="h-5 w-5" />}
              tone="slate"
            />
            <StatCard
              label="Chain Today (PKT)"
              value={formatPKR(chainSales.combinedToday)}
              subtext="Combined daily sales"
              icon={<TrendingUp className="h-5 w-5" />}
              tone="orange"
            />
            <StatCard
              label="Chain Lifetime"
              value={formatPKR(chainSales.combinedTotal)}
              subtext="All active & closed branches"
              icon={<Wallet className="h-5 w-5" />}
              tone="emerald"
            />
            <StatCard
              label="Staff Logins"
              value={staff.length}
              subtext="Managers & kitchen displays"
              icon={<Users className="h-5 w-5" />}
              tone="blue"
            />
          </div>

          {/* Branches Section */}
          <section className="ui-card animate-fade-up p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  <Store className="h-5 w-5 text-orange-500" />
                  Restaurant Branches
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Each branch maintains its own logo, menu, QR tables, kitchen screen, and sales reports.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-600">
                <ShieldCheck className="h-4 w-4 text-orange-500" />
                New branches will be added by Platform Admin
              </span>
            </div>

            {branches.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                  <Store className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-slate-900">
                  No Branches Provisioned Yet
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  Your restaurant branches are created by the DineQR Platform Administrator. Please contact support to activate your first branch.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {branches.map((b) => {
                  const stat = chainSales.byBranch.get(b.id) || {
                    today: 0,
                    total: 0,
                  };
                  const isCurrent = b.id === currentBranchId;
                  return (
                    <div
                      key={b.id}
                      className={`flex flex-col justify-between rounded-2xl border border-t-4 p-4 transition duration-200 hover:shadow-md ${isCurrent
                          ? "border-orange-300 border-t-orange-500 bg-gradient-to-b from-orange-50/60 to-white ring-2 ring-orange-500/15"
                          : "border-slate-200 border-t-slate-700 bg-slate-50/40 hover:bg-white"
                        }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-3">
                            {b.logo_url ? (
                              <img
                                src={b.logo_url}
                                alt={b.name}
                                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-cover shadow-2xs"
                              />
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm">
                                <Store className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-extrabold text-slate-900">
                                {b.name}
                              </h3>
                              <div className="mt-0.5 space-y-0.5 text-[11px] text-slate-500">
                                {b.address && (
                                  <p className="flex items-center gap-1 truncate">
                                    <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                    <span className="truncate">{b.address}</span>
                                  </p>
                                )}
                                {b.phone && (
                                  <p className="flex items-center gap-1 truncate">
                                    <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                                    <span className="truncate">{b.phone}</span>
                                  </p>
                                )}
                                {!b.address && !b.phone && (
                                  <p className="text-slate-400">No contact added</p>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${b.is_active
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-red-100 text-red-700"
                              }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${b.is_active ? "bg-emerald-500" : "bg-red-500"
                                }`}
                            />
                            {b.is_active ? "Active" : "Closed"}
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-white p-3">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Today
                            </span>
                            <p className="mt-0.5 text-sm font-extrabold tabular-nums text-orange-600">
                              {formatPKR(stat.today)}
                            </p>
                          </div>
                          <div className="border-l border-slate-100 pl-2.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Total
                            </span>
                            <p className="mt-0.5 text-sm font-extrabold tabular-nums text-slate-900">
                              {formatPKR(stat.total)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() => router.push(`/owner?restaurantId=${b.id}`)}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${isCurrent
                              ? "bg-orange-600 text-white shadow-xs"
                              : "bg-slate-900 text-white hover:bg-slate-800"
                            }`}
                        >
                          <span>{isCurrent ? "Currently Viewing" : "Open Branch"}</span>
                          {!isCurrent && <ArrowRight className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditBranch({
                              id: b.id,
                              name: b.name,
                              phone: b.phone || "",
                              address: b.address || "",
                              currentLogoUrl: b.logo_url || null,
                              logoFile: null,
                            })
                          }
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          title="Edit Branch Details"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBranch(b)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${b.is_active
                              ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          title={b.is_active ? "Close Branch" : "Activate Branch"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: BRANCH STAFF LOGINS */}
      {currentSection === "staff" && (
        <section className="ui-card animate-fade-up p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                <Users className="h-5 w-5 text-orange-500" />
                Branch Staff Logins
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Manage <strong>Branch Managers</strong> (menu, QR &amp; branch sales) and <strong>Kitchen Staff</strong> (kitchen tickets only).
              </p>
            </div>
            {branches.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSBranchId(currentBranchId || branches[0]?.id || "");
                  setShowAddStaff(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" /> Add Staff Login
              </button>
            )}
          </div>

          {staff.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
              <p className="text-sm font-bold text-slate-700">
                No branch managers or kitchen logins yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create separate logins so branch managers or kitchen cooks only see their assigned branch.
              </p>
              {branches.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSBranchId(currentBranchId || branches[0]?.id || "");
                    setShowAddStaff(true);
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" /> Add First Staff Login
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {staff.map((s) => {
                const branchName =
                  branches.find((b) => b.id === s.restaurant_id)?.name ||
                  "Unassigned";
                const isKitchen = s.role === "kitchen_staff";
                const initials = (s.full_name || s.email || "ST")
                  .split(/\s+/)
                  .map((p) => p[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();

                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 transition hover:bg-white hover:shadow-xs"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${isKitchen
                            ? "bg-amber-100 text-amber-800"
                            : "bg-blue-100 text-blue-700"
                          }`}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {s.full_name || "Staff"}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${isKitchen
                                ? "bg-amber-100 text-amber-800"
                                : "bg-blue-100 text-blue-700"
                              }`}
                          >
                            {isKitchen ? (
                              <ChefHat className="h-3 w-3" />
                            ) : (
                              <UserCog className="h-3 w-3" />
                            )}
                            {isKitchen ? "Kitchen Only" : "Branch Manager"}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {s.email} •{" "}
                          <span className="font-semibold text-slate-700">
                            {branchName}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditStaff({
                            id: s.id,
                            restaurantId:
                              s.restaurant_id || branches[0]?.id || "",
                            role:
                              s.role === "branch_manager"
                                ? "branch_manager"
                                : "kitchen_staff",
                            fullName: s.full_name || "",
                            email: s.email || "",
                            newPassword: "",
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-slate-500" /> Edit &amp; Password
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(s.id)}
                        className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 transition hover:bg-red-100"
                        title="Delete Staff Login"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: OWNER MENU CHANGE ALERTS */}
      {currentSection === "alerts" && (
        <section className="ui-card animate-fade-up p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                <Bell className="h-5 w-5 text-orange-500" />
                Menu Change Alerts
                {unreadAlerts > 0 && (
                  <span className="rounded-full bg-orange-500 px-2.5 py-0.5 text-xs font-bold text-white">
                    {unreadAlerts} new
                  </span>
                )}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Audit feed whenever a branch manager adds, updates, or removes a dish.
              </p>
            </div>
            {unreadAlerts > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <CheckCheck className="h-4 w-4 text-emerald-600" /> Mark All Read
              </button>
            )}
          </div>

          {menuChanges.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-8 text-center">
              <p className="text-sm font-bold text-slate-700">
                All quiet — no menu changes logged yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Changes made by branch managers will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {menuChanges.map((c) => (
                <div
                  key={c.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-4 transition ${c.is_read
                      ? "border-slate-200 bg-white"
                      : "border-orange-300 bg-orange-50/50"
                    }`}
                >
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-bold text-slate-800">
                        {c.restaurant?.name || "Branch"}
                      </span>
                      <span className="text-slate-500">
                        {formatKarachiDateTime(c.created_at)}
                      </span>
                      {!c.is_read && (
                        <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          Unread
                        </span>
                      )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-red-100 bg-red-50/60 px-3 py-2 text-slate-700">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                          Previous
                        </span>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {c.old_value
                            ? formatMenuSnapshot(
                              c.old_value as Record<string, unknown>
                            )
                            : "New dish added"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-slate-700">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          Updated
                        </span>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {c.new_value
                            ? formatMenuSnapshot(
                              c.new_value as Record<string, unknown>
                            )
                            : "Dish deleted"}
                        </p>
                      </div>
                    </div>
                  </div>
                  {!c.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead(c.id)}
                      className="rounded-xl border border-orange-200 bg-white px-3 py-1.5 text-xs font-bold text-orange-700 transition hover:bg-orange-50"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Edit Branch Details Modal */}
      <Modal
        open={Boolean(editBranch)}
        onClose={() => setEditBranch(null)}
        title="Edit Branch Details"
        subtitle="Update public branch name, contact info, or brand logo"
        icon={<Store className="h-5 w-5" />}
        accent="orange"
      >
        {editBranch && (
          <form onSubmit={handleSaveBranchEdit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Branch Name *
              </label>
              <input
                required
                value={editBranch.name}
                onChange={(e) =>
                  setEditBranch({ ...editBranch, name: e.target.value })
                }
                placeholder="Branch Name"
                className="ui-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Branch Phone
              </label>
              <PhoneInput
                value={editBranch.phone}
                onChange={(next) =>
                  setEditBranch({ ...editBranch, phone: next })
                }
                placeholder="+92 300 1234567"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Branch Address
              </label>
              <input
                value={editBranch.address}
                onChange={(e) =>
                  setEditBranch({ ...editBranch, address: e.target.value })
                }
                placeholder="Street, area, or city"
                className="ui-input"
              />
            </div>

            <ImageUploadDropzone
              label="Branch Logo (optional)"
              file={editBranch.logoFile}
              existingUrl={editBranch.currentLogoUrl}
              onChange={(file) =>
                setEditBranch({ ...editBranch, logoFile: file })
              }
            />

            <div className="flex gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={savingBranch}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
              >
                {savingBranch && <Loader2 className="h-4 w-4 animate-spin" />}
                {savingBranch ? "Saving..." : "Save Branch"}
              </button>
              <button
                type="button"
                onClick={() => setEditBranch(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Create Staff Login Modal */}
      <Modal
        open={showAddStaff}
        onClose={() => setShowAddStaff(false)}
        title="Add Branch Staff Login"
        subtitle="Create isolated access for a branch manager or kitchen cook"
        icon={<Users className="h-5 w-5" />}
        accent="orange"
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Assign to Branch *
            </label>
            <select
              value={sBranchId}
              onChange={(e) => setSBranchId(e.target.value)}
              className="ui-input"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Staff Role *
            </label>
            <select
              value={sRole}
              onChange={(e) =>
                setSRole(e.target.value as "branch_manager" | "kitchen_staff")
              }
              className="ui-input"
            >
              <option value="kitchen_staff">
                Kitchen Staff (Kitchen screen only, no sales)
              </option>
              <option value="branch_manager">
                Branch Manager (Branch sales, menu, QR &amp; kitchen)
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Staff Full Name *
            </label>
            <input
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="e.g. Usman Tariq"
              className="ui-input"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Login Email *
            </label>
            <input
              required
              type="email"
              value={sEmail}
              onChange={(e) => setSEmail(e.target.value)}
              placeholder="staff@restaurant.pk"
              className="ui-input"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Password (min 6 characters) *
            </label>
            <PasswordInput
              required
              minLength={6}
              value={sPassword}
              onChange={(e) => setSPassword(e.target.value)}
              placeholder="Enter password"
            />
          </div>

          <div className="flex gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={creatingStaff}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {creatingStaff && <Loader2 className="h-4 w-4 animate-spin" />}
              {creatingStaff ? "Creating..." : "Create Staff Account"}
            </button>
            <button
              type="button"
              onClick={() => setShowAddStaff(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Staff Modal */}
      <Modal
        open={Boolean(editStaff)}
        onClose={() => setEditStaff(null)}
        title="Edit Staff & Reset Password"
        subtitle="Reassign branch, change role, or update sign-in credentials"
        icon={<KeyRound className="h-5 w-5" />}
        accent="orange"
      >
        {editStaff && (
          <form onSubmit={handleSaveStaff} className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Assigned Branch
                </label>
                <select
                  value={editStaff.restaurantId}
                  onChange={(e) =>
                    setEditStaff({ ...editStaff, restaurantId: e.target.value })
                  }
                  className="ui-input"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Staff Role
                </label>
                <select
                  value={editStaff.role}
                  onChange={(e) =>
                    setEditStaff({
                      ...editStaff,
                      role: e.target.value as
                        | "branch_manager"
                        | "kitchen_staff",
                    })
                  }
                  className="ui-input"
                >
                  <option value="kitchen_staff">Kitchen Staff</option>
                  <option value="branch_manager">Branch Manager</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                required
                value={editStaff.fullName}
                onChange={(e) =>
                  setEditStaff({ ...editStaff, fullName: e.target.value })
                }
                placeholder="Full Name"
                className="ui-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Login Email *
              </label>
              <input
                required
                type="email"
                value={editStaff.email}
                onChange={(e) =>
                  setEditStaff({ ...editStaff, email: e.target.value })
                }
                placeholder="Email"
                className="ui-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                New Password (leave blank to keep current)
              </label>
              <PasswordInput
                minLength={6}
                value={editStaff.newPassword}
                onChange={(e) =>
                  setEditStaff({ ...editStaff, newPassword: e.target.value })
                }
                placeholder="Enter new password (min 6 chars)"
              />
            </div>

            <div className="flex gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={savingStaff}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
              >
                {savingStaff && <Loader2 className="h-4 w-4 animate-spin" />}
                {savingStaff ? "Saving..." : "Save Staff Details"}
              </button>
              <button
                type="button"
                onClick={() => setEditStaff(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
