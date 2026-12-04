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
  Copy,
  ChefHat,
  UserCog,
  MapPin,
  Phone,
  KeyRound,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import PasswordInput from "@/components/PasswordInput";
import Modal from "@/components/ui/Modal";
import StatCard from "@/components/ui/StatCard";
import ImageUploadDropzone from "@/components/ui/ImageUploadDropzone";
import {
  createBranchAction,
  createBranchStaffAction,
  deleteBranchStaffAction,
  toggleBranchActiveAction,
  updateBranchDetailsAction,
  updateBranchStaffAction,
  type BranchMenuInput,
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

  // Create Branch modal
  const [showCreateBranch, setShowCreateBranch] = useState(false);
  const [bName, setBName] = useState("");
  const [bPhone, setBPhone] = useState("");
  const [bAddress, setBAddress] = useState("");
  const [bLogoFile, setBLogoFile] = useState<File | null>(null);
  const [bTableCount, setBTableCount] = useState("5");
  const [menuSetupMode, setMenuSetupMode] = useState<"copy" | "custom">(
    branches.length > 0 ? "copy" : "custom"
  );
  const [copyFromId, setCopyFromId] = useState(branches[0]?.id || "");
  const [menuRows, setMenuRows] = useState<BranchMenuInput[]>([
    { category: "Main Course", name: "Chicken Karahi (Half)", price: 1450 },
    { category: "Drinks", name: "Mint Margarita", price: 250 },
  ]);
  const [addInitialStaff, setAddInitialStaff] = useState(false);
  const [initStaffRole, setInitStaffRole] = useState<
    "branch_manager" | "kitchen_staff"
  >("branch_manager");
  const [initStaffName, setInitStaffName] = useState("");
  const [initStaffEmail, setInitStaffEmail] = useState("");
  const [initStaffPass, setInitStaffPass] = useState("");
  const [creatingBranch, setCreatingBranch] = useState(false);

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

  function openCreateBranchModal() {
    setCopyFromId(branches[0]?.id || "");
    setMenuSetupMode(branches.length > 0 ? "copy" : "custom");
    setShowCreateBranch(true);
  }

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

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    setCreatingBranch(true);
    try {
      let logoUrl: string | null = null;
      if (bLogoFile) {
        try {
          logoUrl = await uploadLogoIfSelected(bLogoFile, "branch");
        } catch (err) {
          notify(err instanceof Error ? err.message : "Logo upload failed");
          return;
        }
      }

      const res = await createBranchAction({
        name: bName,
        phone: bPhone,
        address: bAddress,
        logoUrl,
        tableCount: Number(bTableCount) || 5,
        copyFromRestaurantId:
          branches.length > 0 && menuSetupMode === "copy" && copyFromId
            ? copyFromId
            : undefined,
        initialMenu:
          menuSetupMode === "custom" || branches.length === 0
            ? menuRows
            : undefined,
        initialStaff: addInitialStaff
          ? {
              role: initStaffRole,
              fullName: initStaffName,
              email: initStaffEmail,
              password: initStaffPass,
            }
          : null,
      });

      if (!res.ok || !res.branch) {
        notify(res.error || "Failed to create branch");
        return;
      }

      const created = res.branch as Restaurant;
      setBranches((prev) => [...prev, created]);
      if (res.staff) {
        setStaff((prev) => [...prev, res.staff as Profile]);
      }

      setShowCreateBranch(false);
      setBName("");
      setBPhone("");
      setBAddress("");
      setBLogoFile(null);
      setBTableCount("5");
      setAddInitialStaff(false);
      setInitStaffName("");
      setInitStaffEmail("");
      setInitStaffPass("");

      notify(
        res.staffWarning
          ? res.staffWarning
          : `Branch "${created.name}" created!`
      );
      router.push(`/owner?restaurantId=${created.id}`);
      router.refresh();
    } finally {
      setCreatingBranch(false);
    }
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
        className={`no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 ${
          currentBranchId ? "lg:hidden" : ""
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
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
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
          <button
            type="button"
            onClick={openCreateBranchModal}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-orange-500/25 transition hover:-translate-y-0.5 hover:brightness-105"
          >
            <Plus className="h-4 w-4" /> Add New Branch
          </button>
        </div>

        {branches.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-slate-900">
              Create your first restaurant branch
            </h3>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
              Set your branch name, logo, starter QR tables, initial menu items, and optional manager login in one quick step.
            </p>
            <button
              type="button"
              onClick={openCreateBranchModal}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition hover:-translate-y-0.5"
            >
              <Plus className="h-4 w-4" /> Create First Branch
            </button>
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
                  className={`flex flex-col justify-between rounded-2xl border border-t-4 p-4 transition duration-200 hover:shadow-md ${
                    isCurrent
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
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          b.is_active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            b.is_active ? "bg-emerald-500" : "bg-red-500"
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
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                        isCurrent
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
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        b.is_active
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
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                        isKitchen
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
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isKitchen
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
                className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-4 transition ${
                  c.is_read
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

      {/* Create New Branch Modal */}
      <Modal
        open={showCreateBranch}
        onClose={() => setShowCreateBranch(false)}
        title="Create New Branch"
        subtitle="Configure branch profile, starter QR tables, initial menu, and staff login"
        icon={<Store className="h-5 w-5" />}
        accent="orange"
        size="2xl"
      >
        <form onSubmit={handleCreateBranch} className="space-y-5">
          {/* Step 1: Branch Identity */}
          <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-xs font-extrabold text-white">
                1
              </span>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Branch Details &amp; Logo
              </h3>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Branch Name *
                </label>
                <input
                  required
                  value={bName}
                  onChange={(e) => setBName(e.target.value)}
                  placeholder="e.g. Lahori Tikka - Johar Town"
                  className="ui-input bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Branch Phone
                </label>
                <input
                  value={bPhone}
                  onChange={(e) => setBPhone(e.target.value)}
                  placeholder="e.g. +92 300 1234567"
                  className="ui-input bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Starter Tables (1–30 QR codes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={bTableCount}
                  onChange={(e) => setBTableCount(e.target.value)}
                  placeholder="5"
                  className="ui-input bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Branch Address
                </label>
                <input
                  value={bAddress}
                  onChange={(e) => setBAddress(e.target.value)}
                  placeholder="Street, sector, or landmark"
                  className="ui-input bg-white"
                />
              </div>
            </div>

            <ImageUploadDropzone
              label="Branch Logo (optional)"
              file={bLogoFile}
              onChange={setBLogoFile}
            />
          </div>

          {/* Step 2: Initial Menu Setup */}
          <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-xs font-extrabold text-white">
                  2
                </span>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Initial Menu Setup
                </h3>
              </div>

              {branches.length > 0 && (
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setMenuSetupMode("copy")}
                    className={`rounded-lg px-3 py-1 transition ${
                      menuSetupMode === "copy"
                        ? "bg-orange-500 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Copy Existing Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuSetupMode("custom")}
                    className={`rounded-lg px-3 py-1 transition ${
                      menuSetupMode === "custom"
                        ? "bg-orange-500 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Add Custom Items
                  </button>
                </div>
              )}
            </div>

            {branches.length > 0 && menuSetupMode === "copy" ? (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Copy className="h-3.5 w-3.5 text-orange-500" /> Source Branch
                </label>
                <select
                  value={copyFromId}
                  onChange={(e) => setCopyFromId(e.target.value)}
                  className="ui-input bg-white"
                >
                  <option value="">Start with empty menu</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      Copy categories &amp; dishes from: {b.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="hidden grid-cols-12 gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:grid">
                  <span className="col-span-4">Category</span>
                  <span className="col-span-5">Dish Name</span>
                  <span className="col-span-3">Price (PKR)</span>
                </div>

                {menuRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12 sm:border-0 sm:bg-transparent sm:p-0"
                  >
                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500 sm:hidden">
                        Category
                      </label>
                      <input
                        value={row.category}
                        onChange={(e) =>
                          setMenuRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, category: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Main Course"
                        className="ui-input bg-white sm:py-2"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500 sm:hidden">
                        Dish Name
                      </label>
                      <input
                        value={row.name}
                        onChange={(e) =>
                          setMenuRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, name: e.target.value } : r
                            )
                          )
                        }
                        placeholder="e.g. Chicken Karahi"
                        className="ui-input bg-white sm:py-2"
                      />
                    </div>
                    <div className="flex items-end gap-1.5 sm:col-span-3">
                      <div className="flex-1">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-500 sm:hidden">
                          Price (PKR)
                        </label>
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
                          placeholder="1450"
                          className="ui-input bg-white sm:py-2"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setMenuRows((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="flex h-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        title="Remove row"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setMenuRows((prev) => [
                      ...prev,
                      { category: "Main Course", name: "", price: 0 },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5 text-orange-500" /> Add Another Dish
                </button>
              </div>
            )}
          </div>

          {/* Step 3: Optional Initial Branch Login */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-800">
              <input
                type="checkbox"
                checked={addInitialStaff}
                onChange={(e) => setAddInitialStaff(e.target.checked)}
                className="h-4 w-4 rounded accent-orange-500"
              />
              <span>Create a Branch Manager or Kitchen login now (optional)</span>
            </label>

            {addInitialStaff && (
              <div className="grid gap-3.5 border-t border-slate-200/70 pt-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Staff Access Role
                  </label>
                  <select
                    value={initStaffRole}
                    onChange={(e) =>
                      setInitStaffRole(
                        e.target.value as "branch_manager" | "kitchen_staff"
                      )
                    }
                    className="ui-input bg-white"
                  >
                    <option value="branch_manager">
                      Branch Manager (Menu, QR, Sales &amp; Kitchen)
                    </option>
                    <option value="kitchen_staff">
                      Kitchen Staff (Kitchen display only)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    required={addInitialStaff}
                    value={initStaffName}
                    onChange={(e) => setInitStaffName(e.target.value)}
                    placeholder="e.g. Bilal Ahmed"
                    className="ui-input bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Login Email *
                  </label>
                  <input
                    required={addInitialStaff}
                    type="email"
                    value={initStaffEmail}
                    onChange={(e) => setInitStaffEmail(e.target.value)}
                    placeholder="staff@restaurant.pk"
                    className="ui-input bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Password (min 6 characters) *
                  </label>
                  <PasswordInput
                    required={addInitialStaff}
                    minLength={6}
                    value={initStaffPass}
                    onChange={(e) => setInitStaffPass(e.target.value)}
                    placeholder="Enter login password"
                    className="bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={creatingBranch}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-orange-500/20 transition hover:brightness-105 disabled:opacity-60"
            >
              {creatingBranch && <Loader2 className="h-4 w-4 animate-spin" />}
              {creatingBranch ? "Creating Branch..." : "Create Branch"}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateBranch(false)}
              className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>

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
              <input
                value={editBranch.phone}
                onChange={(e) =>
                  setEditBranch({ ...editBranch, phone: e.target.value })
                }
                placeholder="+92 300 ..."
                className="ui-input"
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
