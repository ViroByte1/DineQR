"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Plus,
  KeyRound,
  Power,
  Store,
  Loader2,
  UserPlus,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Clock,
  Users,
  GitBranch,
  Wallet,
  Trash2,
  AlertTriangle,
  Search,
  Calendar,
  LayoutGrid,
  List,
  MapPin,
  Phone,
  TrendingUp,
  Copy,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import UserProfileMenu from "@/components/UserProfileMenu";
import PasswordInput from "@/components/PasswordInput";
import Modal from "@/components/ui/Modal";
import StatCard from "@/components/ui/StatCard";
import ImageUploadDropzone from "@/components/ui/ImageUploadDropzone";
import PhoneInput from "@/components/ui/PhoneInput";
import {
  addBranchToOrganizationAction,
  createOwnerOrganizationAction,
  createSuperAdminAction,
  deleteOwnerOrganizationAction,
  markOrganizationPaidAction,
  resetOwnerPasswordAction,
  toggleBranchActiveByAdminAction,
  toggleOrganizationActiveAction,
  updateOwnerAndRecoveryAction,
  type InitialBranchMenuInput,
} from "@/app/admin/actions";
import { formatPKR } from "@/lib/utils";
import type {
  Organization,
  Profile,
  RecoveryStatus,
  Restaurant,
} from "@/types/database";

interface AdminProps {
  profile: Profile;
  initialOrganizations: Organization[];
  initialOwners: Profile[];
  initialBranches: Restaurant[];
}

type AdminSection = "owners" | "branches";

function getOrgBilling(org: Organization) {
  const total = Math.max(0, Number(org.monthly_fee || 0));
  const paid =
    typeof org.paid_amount === "number"
      ? Math.min(total, Math.max(0, Number(org.paid_amount)))
      : org.payment_status === "paid"
      ? total
      : 0;
  const pending = Math.max(0, total - paid);
  return { total, paid, pending };
}

export default function SuperAdminClient({
  profile,
  initialOrganizations,
  initialOwners,
  initialBranches,
}: AdminProps) {
  const router = useRouter();
  const [organizations, setOrganizations] =
    useState<Organization[]>(initialOrganizations);
  const [owners, setOwners] = useState<Profile[]>(initialOwners);
  const [branches, setBranches] = useState<Restaurant[]>(initialBranches);
  const [toast, setToast] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<AdminSection>("owners");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [filterRecovery, setFilterRecovery] = useState<
    "all" | RecoveryStatus
  >("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Create Owner Modal
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerSecondaryPhone, setOwnerSecondaryPhone] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [monthlyFee, setMonthlyFee] = useState("5000");
  const [paymentStatus, setPaymentStatus] = useState<RecoveryStatus>("paid");
  const [nextDueDate, setNextDueDate] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [createFirstBranch, setCreateFirstBranch] = useState(true);
  const [branchName, setBranchName] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchTableCount, setBranchTableCount] = useState("5");
  const [branchLogoFile, setBranchLogoFile] = useState<File | null>(null);
  const [branchMenuRows, setBranchMenuRows] = useState<
    InitialBranchMenuInput[]
  >([
    { category: "Main Course", name: "Chicken Karahi (Half)", price: 1450 },
    { category: "Drinks", name: "Mint Margarita", price: 250 },
  ]);

  // Add Sub-Branch Modal (Super Admin controlled + extra fee tracking)
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const [nbOrgId, setNbOrgId] = useState("");
  const [nbName, setNbName] = useState("");
  const [nbPhone, setNbPhone] = useState("");
  const [nbAddress, setNbAddress] = useState("");
  const [nbTableCount, setNbTableCount] = useState("5");
  const [nbCopyFromId, setNbCopyFromId] = useState("");
  const [nbLogoFile, setNbLogoFile] = useState<File | null>(null);
  const [nbExtraFee, setNbExtraFee] = useState("");
  const [nbPaymentStatus, setNbPaymentStatus] =
    useState<RecoveryStatus>("pending");
  const [nbNextDueDate, setNbNextDueDate] = useState("");
  const [nbPaymentNote, setNbPaymentNote] = useState("");
  const [addingBranch, setAddingBranch] = useState(false);

  // Edit Owner & Recovery Modal
  const [editTarget, setEditTarget] = useState<{
    organizationId: string;
    businessName: string;
    monthlyFee: string;
    paidAmount: string;
    paymentStatus: RecoveryStatus;
    nextDueDate: string;
    paymentNote: string;
    ownerUserId: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    ownerSecondaryPhone: string;
    newPassword: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Add Super Admin Modal
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPass, setAdminPass] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<{
    userId: string;
    email: string;
    businessName: string;
  } | null>(null);
  const [newPass, setNewPass] = useState("");
  const [resetting, setResetting] = useState(false);

  // Delete Owner & All Branches Modal
  const [deleteTarget, setDeleteTarget] = useState<{
    organizationId: string;
    businessName: string;
    ownerEmail: string;
    branchCount: number;
  } | null>(null);
  const [deleteAdminPass, setDeleteAdminPass] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingOrg, setDeletingOrg] = useState(false);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  const recoveryStats = useMemo(() => {
    const activeOwners = organizations.filter((o) => o.is_active).length;
    const paidOrgs = organizations.filter((o) => {
      const b = getOrgBilling(o);
      return b.pending === 0 && o.payment_status === "paid";
    });
    const pendingOrgs = organizations.filter(
      (o) => o.payment_status === "pending" || (o.payment_status === "paid" && getOrgBilling(o).pending > 0)
    );
    const overdueOrgs = organizations.filter(
      (o) => o.payment_status === "overdue"
    );
    const unpaidOrgs = organizations.filter(
      (o) => getOrgBilling(o).pending > 0 || o.payment_status !== "paid"
    );
    const paidTotal = organizations.reduce(
      (s, o) => s + getOrgBilling(o).paid,
      0
    );
    const receivableTotal = organizations.reduce(
      (s, o) => s + getOrgBilling(o).pending,
      0
    );
    const totalMrr = paidTotal + receivableTotal;
    const collectionRate =
      totalMrr > 0
        ? Math.round((paidTotal / totalMrr) * 100)
        : organizations.length > 0 && unpaidOrgs.length === 0
        ? 100
        : 0;

    return {
      totalOwners: organizations.length,
      activeOwners,
      totalBranches: branches.length,
      activeBranches: branches.filter((b) => b.is_active).length,
      paidCount: paidOrgs.length,
      pendingCount: pendingOrgs.length,
      overdueCount: overdueOrgs.length,
      paidTotal,
      unpaidCount: unpaidOrgs.length,
      receivableTotal,
      totalMrr,
      collectionRate,
    };
  }, [organizations, branches]);

  const visibleOrgs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return organizations.filter((o) => {
      if (filterRecovery !== "all" && o.payment_status !== filterRecovery) {
        return false;
      }
      if (!q) return true;
      const owner = owners.find(
        (ow) => ow.id === o.owner_user_id || ow.organization_id === o.id
      );
      const orgBranches = branches.filter((b) => b.organization_id === o.id);
      return (
        o.business_name.toLowerCase().includes(q) ||
        (owner?.full_name || "").toLowerCase().includes(q) ||
        (owner?.email || "").toLowerCase().includes(q) ||
        (o.owner_phone || "").toLowerCase().includes(q) ||
        (o.owner_secondary_phone || "").toLowerCase().includes(q) ||
        orgBranches.some((b) => b.name.toLowerCase().includes(q))
      );
    });
  }, [organizations, owners, branches, filterRecovery, searchQuery]);

  const visibleBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) => {
      const org = organizations.find((o) => o.id === b.organization_id);
      return (
        b.name.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q) ||
        (org?.business_name || "").toLowerCase().includes(q)
      );
    });
  }, [branches, organizations, searchQuery]);

  async function handleCreateOwner(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      let branchLogoUrl: string | null = null;
      if (createFirstBranch && branchLogoFile) {
        const supabase = createClient();
        const ext = branchLogoFile.name.split(".").pop() || "png";
        const path = `logos/owner-init-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("food-photos")
          .upload(path, branchLogoFile, { upsert: true });
        if (upErr) {
          notify(`Logo upload failed: ${upErr.message}`);
          return;
        }
        branchLogoUrl = supabase.storage.from("food-photos").getPublicUrl(path)
          .data.publicUrl;
      }

      const res = await createOwnerOrganizationAction({
        businessName,
        ownerName,
        ownerEmail,
        ownerPhone,
        ownerSecondaryPhone,
        tempPassword,
        monthlyFee: Number(monthlyFee) || 0,
        paymentStatus,
        nextDueDate,
        paymentNote,
        createFirstBranch,
        branchName: branchName || businessName,
        branchPhone,
        branchAddress,
        branchLogoUrl,
        tableCount: Number(branchTableCount) || 5,
        initialMenu: createFirstBranch ? branchMenuRows : undefined,
      });

      if (!res.ok) {
        notify(res.error || "Failed to create owner");
        return;
      }

      if (res.organization) {
        setOrganizations((prev) => [res.organization as Organization, ...prev]);
      }
      if (res.ownerProfile) {
        setOwners((prev) => [...prev, res.ownerProfile as Profile]);
      }
      if (res.branch) {
        setBranches((prev) => [...prev, res.branch as Restaurant]);
      }

      setShowCreate(false);
      setBusinessName("");
      setOwnerName("");
      setOwnerEmail("");
      setOwnerPhone("");
      setOwnerSecondaryPhone("");
      setTempPassword("");
      setMonthlyFee("5000");
      setPaymentStatus("paid");
      setNextDueDate("");
      setPaymentNote("");
      setBranchName("");
      setBranchPhone("");
      setBranchAddress("");
      setBranchTableCount("5");
      setBranchLogoFile(null);
      notify("Owner account created!");
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  function openAddBranchModal(orgId?: string) {
    const targetOrg =
      organizations.find((o) => o.id === orgId) || organizations[0];
    if (!targetOrg) {
      notify("Create a restaurant owner first.");
      return;
    }
    const orgExistingBranches = branches.filter(
      (b) => b.organization_id === targetOrg.id
    );
    setNbOrgId(targetOrg.id);
    setNbName("");
    setNbPhone("");
    setNbAddress("");
    setNbTableCount("5");
    setNbCopyFromId(orgExistingBranches[0]?.id || "");
    setNbLogoFile(null);
    setNbExtraFee("");
    setNbPaymentStatus("pending");
    setNbNextDueDate(targetOrg.next_due_date || "");
    setNbPaymentNote("");
    setAddBranchOpen(true);
  }

  async function handleAddBranchToOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!nbOrgId || !nbName.trim()) return;
    setAddingBranch(true);
    try {
      let logoUrl: string | null = null;
      if (nbLogoFile) {
        const supabase = createClient();
        const ext = nbLogoFile.name.split(".").pop() || "png";
        const path = `logos/admin-${nbOrgId}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("food-photos")
          .upload(path, nbLogoFile, { upsert: true });
        if (upErr) {
          notify(`Logo upload failed: ${upErr.message}`);
          return;
        }
        logoUrl = supabase.storage.from("food-photos").getPublicUrl(path).data
          .publicUrl;
      }

      const res = await addBranchToOrganizationAction({
        organizationId: nbOrgId,
        branchName: nbName,
        branchPhone: nbPhone,
        branchAddress: nbAddress,
        logoUrl,
        tableCount: Number(nbTableCount) || 5,
        copyFromRestaurantId: nbCopyFromId || undefined,
        extraMonthlyFee: Number(nbExtraFee) || 0,
        paymentStatus: nbPaymentStatus,
        nextDueDate: nbNextDueDate || undefined,
        paymentNote: nbPaymentNote,
      });

      if (!res.ok || !res.branch) {
        notify(res.error || "Failed to add sub-branch");
        return;
      }

      setBranches((prev) => [...prev, res.branch as Restaurant]);
      if (res.organization) {
        const updatedOrg = res.organization as Organization;
        setOrganizations((prev) =>
          prev.map((o) => (o.id === updatedOrg.id ? updatedOrg : o))
        );
      }

      setAddBranchOpen(false);
      notify(`Sub-branch "${(res.branch as Restaurant).name}" added & billing updated!`);
      router.refresh();
    } finally {
      setAddingBranch(false);
    }
  }

  async function handleToggleBranchActive(branch: Restaurant) {
    const res = await toggleBranchActiveByAdminAction(
      branch.id,
      !branch.is_active
    );
    if (!res.ok || !res.branch) {
      notify(res.error || "Failed to update branch");
      return;
    }
    const updated = res.branch as Restaurant;
    setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    notify(`${updated.name} is now ${updated.is_active ? "Active" : "Closed"}.`);
  }

  async function handleMarkPaid(org: Organization) {
    const res = await markOrganizationPaidAction(org.id);
    if (!res.ok) {
      notify(res.error || "Failed to update payment");
      return;
    }
    if (res.organization) {
      const updated = res.organization as Organization;
      setOrganizations((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o))
      );
    }
    notify(`${org.business_name} marked as Paid!`);
  }

  async function handleToggleActive(org: Organization) {
    const res = await toggleOrganizationActiveAction(org.id, !org.is_active);
    if (!res.ok) {
      notify(res.error || "Failed to update status");
      return;
    }
    if (res.organization) {
      const updated = res.organization as Organization;
      setOrganizations((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o))
      );
    }
    notify(
      `${org.business_name} is now ${!org.is_active ? "Active" : "Suspended"}.`
    );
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
      notify("New Super Admin created!");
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

  function renderRecoveryBadge(status: RecoveryStatus) {
    if (status === "paid") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emerald-700">
          <CheckCircle2 className="h-3 w-3" /> Paid
        </span>
      );
    }
    if (status === "overdue") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-red-700">
          <AlertCircle className="h-3 w-3" /> Overdue
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-800">
        <Clock className="h-3 w-3" /> Pending
      </span>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900">
      {/* Desktop Dark Architectural Sidebar */}
      <aside className="relative hidden w-72 flex-col bg-slate-950 text-slate-100 lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex">
        {/* Brand */}
        <div className="relative flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-950/50">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-extrabold tracking-tight text-white">
                DineQR Admin
              </p>
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-300 ring-1 ring-white/10">
                Console
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">
              Platform Control &amp; Billing
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="relative flex-1 space-y-1.5 overflow-y-auto p-4">
          <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Platform Workspace
          </p>

          <button
            type="button"
            onClick={() => {
              setActiveSection("owners");
              setFilterRecovery("all");
            }}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition ${
              activeSection === "owners"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5 text-xs font-bold">
              <Users className="h-4 w-4" />
              Client Owners
            </span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold">
              {recoveryStats.totalOwners}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("branches")}
            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition ${
              activeSection === "branches"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5 text-xs font-bold">
              <GitBranch className="h-4 w-4" />
              All Branches Directory
            </span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold">
              {recoveryStats.totalBranches}
            </span>
          </button>

          <div className="pt-4">
            <p className="px-2.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Quick Actions
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/10 hover:text-white"
              >
                <Plus className="h-4 w-4 text-indigo-400" />
                Create Restaurant Owner
              </button>
              <button
                type="button"
                onClick={() => setShowAddAdmin(true)}
                className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <UserPlus className="h-4 w-4 text-slate-400" />
                Add Co-Admin
              </button>
            </div>
          </div>
        </nav>

        {/* Bottom Recovery Meter */}
        <div className="relative border-t border-white/10 p-4">
          <div className="rounded-2xl border border-white/10 bg-slate-900 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300">Fee Recovery</span>
              <span className="font-extrabold text-emerald-400">
                {recoveryStats.collectionRate}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${recoveryStats.collectionRate}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              {formatPKR(recoveryStats.paidTotal)} collected of{" "}
              {formatPKR(recoveryStats.totalMrr)}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-72">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm sm:h-10 sm:w-10 lg:hidden">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  <span className="sm:hidden">
                    {activeSection === "owners" ? "Super Admin" : "All Branches"}
                  </span>
                  <span className="hidden sm:inline">
                    {activeSection === "owners"
                      ? "Client Owners & Subscription Recovery"
                      : "All Branches Directory"}
                  </span>
                </h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  Manage restaurant brands, branches, access controls &amp; monthly fees
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setShowAddAdmin(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 sm:h-10 sm:px-3.5 lg:hidden"
                title="Add Super Admin"
              >
                <UserPlus className="h-4 w-4 text-slate-600" />
                <span className="hidden sm:inline">Add Admin</span>
              </button>
              <button
                onClick={() => setShowCreate(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 sm:h-10 sm:px-4"
              >
                <Plus className="h-4 w-4" />
                <span className="sm:hidden">Owner</span>
                <span className="hidden sm:inline">Create Owner</span>
              </button>
              <UserProfileMenu profile={profile} onSignOut={handleLogout} />
            </div>
          </div>

          {/* Mobile/Tablet Section Tabs */}
          <div className="flex gap-2 border-t border-slate-100 px-4 py-2 lg:hidden">
            <button
              type="button"
              onClick={() => setActiveSection("owners")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                activeSection === "owners"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              Owners ({recoveryStats.totalOwners})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection("branches")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                activeSection === "branches"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              Branches ({recoveryStats.totalBranches})
            </button>
          </div>
        </header>

        {toast && (
          <div className="animate-slide-up fixed bottom-5 left-4 right-4 z-[110] rounded-xl bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-xl md:left-auto md:right-5 md:text-left">
            {toast}
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:px-8">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <StatCard
              label="Total Owners"
              value={recoveryStats.totalOwners}
              subtext={`${recoveryStats.activeOwners} active account(s)`}
              icon={<Users className="h-5 w-5" />}
              tone="slate"
            />
            <StatCard
              label="Total Branches"
              value={recoveryStats.totalBranches}
              subtext={`${recoveryStats.activeBranches} currently online`}
              icon={<GitBranch className="h-5 w-5" />}
              tone="blue"
            />
            <StatCard
              label="Collected / Paid"
              value={formatPKR(recoveryStats.paidTotal)}
              subtext={`${recoveryStats.paidCount} owner(s) settled`}
              icon={<CheckCircle2 className="h-5 w-5" />}
              tone="emerald"
            />
            <StatCard
              label="Pending Recovery"
              value={formatPKR(recoveryStats.receivableTotal)}
              subtext={`${recoveryStats.unpaidCount} owner(s) due`}
              icon={<Wallet className="h-5 w-5" />}
              tone="amber"
            />
          </div>

          {activeSection === "owners" ? (
            <section className="ui-card animate-fade-up overflow-hidden">
              {/* Filter & View Controls Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900">
                    <Store className="h-5 w-5 text-indigo-600" />
                    Client Portfolio
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Click Edit to manage fees, recovery notes, or reset an owner&apos;s login credentials.
                  </p>
                </div>

                <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search owner, email, branch..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium outline-none transition focus:border-indigo-600 focus:bg-white"
                    />
                  </div>

                  <div className="no-scrollbar flex w-full overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold sm:inline-flex sm:w-auto">
                    {(
                      [
                        { id: "all", label: `All (${organizations.length})` },
                        { id: "paid", label: `Paid (${recoveryStats.paidCount})` },
                        {
                          id: "pending",
                          label: `Pending (${recoveryStats.pendingCount})`,
                        },
                        {
                          id: "overdue",
                          label: `Overdue (${recoveryStats.overdueCount})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setFilterRecovery(f.id)}
                        className={`shrink-0 rounded-lg px-3 py-1.5 transition ${
                          filterRecovery === f.id
                            ? "bg-white text-indigo-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 md:inline-flex">
                    <button
                      type="button"
                      onClick={() => setViewMode("cards")}
                      title="Card Grid View"
                      className={`rounded-lg p-1.5 transition ${
                        viewMode === "cards"
                          ? "bg-white text-indigo-700 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("table")}
                      title="Compact Table View"
                      className={`rounded-lg p-1.5 transition ${
                        viewMode === "table"
                          ? "bg-white text-indigo-700 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <List className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {visibleOrgs.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                    <Store className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-bold text-slate-800">
                    No client owners match this filter
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Clear your search or filter, or onboard a new restaurant owner.
                  </p>
                </div>
              ) : viewMode === "cards" ? (
                /* Rich Client Portfolio Cards (Mobile + Desktop Default) */
                <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleOrgs.map((org) => {
                    const owner = owners.find(
                      (o) =>
                        o.id === org.owner_user_id ||
                        o.organization_id === org.id
                    );
                    const orgBranches = branches.filter(
                      (b) => b.organization_id === org.id
                    );
                    const bizInitials = org.business_name
                      .split(/\s+/)
                      .map((w) => w[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();
                    const topStrip = !org.is_active
                      ? "border-t-red-500"
                      : org.payment_status === "paid"
                      ? "border-t-emerald-500"
                      : org.payment_status === "overdue"
                      ? "border-t-red-500"
                      : "border-t-amber-500";

                    return (
                      <div
                        key={org.id}
                        className={`flex flex-col justify-between rounded-2xl border border-slate-200/90 border-t-4 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${topStrip}`}
                      >
                        <div>
                          {/* Header */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-sm font-extrabold text-white shadow-xs">
                                {bizInitials || "OR"}
                              </div>
                              <div className="min-w-0">
                                <h3 className="truncate text-base font-extrabold text-slate-900">
                                  {org.business_name}
                                </h3>
                                <p className="truncate text-xs text-slate-500">
                                  {owner
                                    ? `${owner.full_name || "Owner"} • ${owner.email}`
                                    : "No owner assigned"}
                                </p>
                                {(org.owner_phone || org.owner_secondary_phone) && (
                                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                                    {org.owner_phone && (
                                      <span className="inline-flex items-center gap-1">
                                        <Phone className="h-3 w-3 text-slate-400" />
                                        {org.owner_phone}
                                      </span>
                                    )}
                                    {org.owner_secondary_phone && (
                                      <span className="inline-flex items-center gap-1">
                                        <Phone className="h-3 w-3 text-slate-400" />
                                        {org.owner_secondary_phone}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                org.is_active
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  org.is_active
                                    ? "bg-emerald-500"
                                    : "bg-red-500"
                                }`}
                              />
                              {org.is_active ? "Active" : "Suspended"}
                            </span>
                          </div>

                          {/* Sub-Branches */}
                          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Sub-Branches ({orgBranches.length})
                            </p>
                            {orgBranches.length === 0 ? (
                              <p className="text-xs text-slate-400">
                                No branches created yet
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {orgBranches.map((b) => (
                                  <span
                                    key={b.id}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs"
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        b.is_active
                                          ? "bg-emerald-500"
                                          : "bg-red-500"
                                      }`}
                                    />
                                    {b.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Billing & Recovery Box */}
                          {(() => {
                            const billing = getOrgBilling(org);
                            return (
                              <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      Platform Fee
                                    </span>
                                    <p className="text-base font-black tabular-nums text-slate-900">
                                      {formatPKR(billing.total)}
                                      <span className="text-xs font-semibold text-slate-400">
                                        /mo
                                      </span>
                                    </p>
                                  </div>
                                  {renderRecoveryBadge(org.payment_status)}
                                </div>

                                {(billing.paid > 0 || billing.pending > 0) && (
                                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                                    {billing.paid > 0 && (
                                      <span className="rounded-lg bg-emerald-100 px-2 py-0.5 tabular-nums text-emerald-800">
                                        Paid: {formatPKR(billing.paid)}
                                      </span>
                                    )}
                                    {billing.pending > 0 && (
                                      <span className="rounded-lg bg-amber-100 px-2 py-0.5 tabular-nums text-amber-800">
                                        Pending: {formatPKR(billing.pending)}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {org.next_due_date && (
                                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
                                    <Calendar className="h-3 w-3 text-slate-400" />
                                    Due: {org.next_due_date}
                                  </p>
                                )}
                                {org.payment_note && (
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    {org.payment_note}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        {/* Actions Bar */}
                        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => openAddBranchModal(org.id)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Branch
                            </button>
                            {(org.payment_status !== "paid" ||
                              getOrgBilling(org).pending > 0) && (
                              <button
                                onClick={() => handleMarkPaid(org)}
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                                {getOrgBilling(org).pending > 0
                                  ? `Mark ${formatPKR(getOrgBilling(org).pending)} Paid`
                                  : "Mark Paid"}
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              onClick={() =>
                                setEditTarget({
                                  organizationId: org.id,
                                  businessName: org.business_name,
                                  monthlyFee: String(org.monthly_fee ?? 0),
                                  paidAmount: String(getOrgBilling(org).paid),
                                  paymentStatus: org.payment_status,
                                  nextDueDate: org.next_due_date || "",
                                  paymentNote: org.payment_note || "",
                                  ownerUserId: owner?.id || "",
                                  ownerName: owner?.full_name || "",
                                  ownerEmail: owner?.email || "",
                                  ownerPhone: org.owner_phone || "",
                                  ownerSecondaryPhone:
                                    org.owner_secondary_phone || "",
                                  newPassword: "",
                                })
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>

                            <button
                              onClick={() => handleToggleActive(org)}
                              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                org.is_active
                                  ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {org.is_active ? "Suspend" : "Activate"}
                            </button>

                            {owner && (
                              <button
                                onClick={() =>
                                  setResetTarget({
                                    userId: owner.id,
                                    email: owner.email || "",
                                    businessName: org.business_name,
                                  })
                                }
                                title="Reset Owner Password"
                                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteAdminPass("");
                                setDeleteTarget({
                                  organizationId: org.id,
                                  businessName: org.business_name,
                                  ownerEmail: owner?.email || "",
                                  branchCount: orgBranches.length,
                                });
                              }}
                              title="Delete Owner & All Branches"
                              className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 transition hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Desktop Table View */
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-5 py-3">Owner / Business</th>
                        <th className="px-4 py-3">Sub-Branches</th>
                        <th className="px-4 py-3">Fee &amp; Recovery</th>
                        <th className="px-4 py-3">Account</th>
                        <th className="px-5 py-3 text-right">Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleOrgs.map((org) => {
                        const owner = owners.find(
                          (o) =>
                            o.id === org.owner_user_id ||
                            o.organization_id === org.id
                        );
                        const orgBranches = branches.filter(
                          (b) => b.organization_id === org.id
                        );
                        const bizInitials = org.business_name
                          .split(/\s+/)
                          .map((w) => w[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase();

                        return (
                          <tr
                            key={org.id}
                            className="align-middle transition hover:bg-slate-50/80"
                          >
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-extrabold text-white">
                                  {bizInitials || "OR"}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-extrabold text-slate-900">
                                    {org.business_name}
                                  </div>
                                  {owner ? (
                                    <div className="mt-0.5 text-xs text-slate-500">
                                      <span className="font-semibold text-slate-700">
                                        {owner.full_name || "Owner"}
                                      </span>{" "}
                                      • {owner.email}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      No owner assigned
                                    </span>
                                  )}
                                  {(org.owner_phone ||
                                    org.owner_secondary_phone) && (
                                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                      {org.owner_phone && (
                                        <span>{org.owner_phone}</span>
                                      )}
                                      {org.owner_secondary_phone && (
                                        <span>• {org.owner_secondary_phone}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-4">
                              {orgBranches.length === 0 ? (
                                <span className="text-xs text-slate-400">
                                  0 branches
                                </span>
                              ) : (
                                <div className="flex max-w-xs flex-wrap gap-1.5">
                                  {orgBranches.map((b) => (
                                    <span
                                      key={b.id}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          b.is_active
                                            ? "bg-emerald-500"
                                            : "bg-red-500"
                                        }`}
                                      />
                                      {b.name}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-4 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-black tabular-nums text-slate-900">
                                  {formatPKR(org.monthly_fee)}
                                </span>
                                {renderRecoveryBadge(org.payment_status)}
                              </div>
                              {(() => {
                                const billing = getOrgBilling(org);
                                if (billing.paid > 0 && billing.pending > 0) {
                                  return (
                                    <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-bold">
                                      <span className="text-emerald-700">
                                        Paid: {formatPKR(billing.paid)}
                                      </span>
                                      <span className="text-slate-300">•</span>
                                      <span className="text-amber-700">
                                        Pending: {formatPKR(billing.pending)}
                                      </span>
                                    </div>
                                  );
                                }
                                return null;
                              })()}
                              {org.next_due_date && (
                                <div className="mt-1 flex items-center gap-1 text-slate-500">
                                  <Calendar className="h-3 w-3 text-slate-400" />
                                  Due: {org.next_due_date}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                                  org.is_active
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-red-100 text-red-700"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    org.is_active
                                      ? "bg-emerald-500"
                                      : "bg-red-500"
                                  }`}
                                />
                                {org.is_active ? "Active" : "Suspended"}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openAddBranchModal(org.id)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                                >
                                  <Plus className="h-3.5 w-3.5" /> Branch
                                </button>
                                {(org.payment_status !== "paid" ||
                                  getOrgBilling(org).pending > 0) && (
                                  <button
                                    onClick={() => handleMarkPaid(org)}
                                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark
                                    Paid
                                  </button>
                                )}
                                <button
                                  onClick={() =>
                                    setEditTarget({
                                      organizationId: org.id,
                                      businessName: org.business_name,
                                      monthlyFee: String(org.monthly_fee ?? 0),
                                      paidAmount: String(getOrgBilling(org).paid),
                                      paymentStatus: org.payment_status,
                                      nextDueDate: org.next_due_date || "",
                                      paymentNote: org.payment_note || "",
                                      ownerUserId: owner?.id || "",
                                      ownerName: owner?.full_name || "",
                                      ownerEmail: owner?.email || "",
                                      ownerPhone: org.owner_phone || "",
                                      ownerSecondaryPhone:
                                        org.owner_secondary_phone || "",
                                      newPassword: "",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                >
                                  <Edit3 className="h-3.5 w-3.5" /> Edit
                                </button>
                                <button
                                  onClick={() => handleToggleActive(org)}
                                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                                    org.is_active
                                      ? "border-red-200 bg-red-50 text-red-700"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  <Power className="h-3.5 w-3.5" />
                                  {org.is_active ? "Suspend" : "Activate"}
                                </button>
                                {owner && (
                                  <button
                                    onClick={() =>
                                      setResetTarget({
                                        userId: owner.id,
                                        email: owner.email || "",
                                        businessName: org.business_name,
                                      })
                                    }
                                    className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                                  >
                                    <KeyRound className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeleteAdminPass("");
                                    setDeleteTarget({
                                      organizationId: org.id,
                                      businessName: org.business_name,
                                      ownerEmail: owner?.email || "",
                                      branchCount: orgBranches.length,
                                    });
                                  }}
                                  className="rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : (
            /* All Branches Directory View */
            <section className="ui-card animate-fade-up overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                    <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900">
                      <GitBranch className="h-5 w-5 text-indigo-600" />
                      All Restaurant Branches ({visibleBranches.length})
                    </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Directory of every branch across all onboarded client owners.
                  </p>
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter branches..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium outline-none transition focus:border-indigo-600 focus:bg-white"
                    />
                  </div>
                  {organizations.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openAddBranchModal()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Sub-Branch
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleBranches.map((b) => {
                  const org = organizations.find(
                    (o) => o.id === b.organization_id
                  );
                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 transition hover:bg-white hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          {b.logo_url ? (
                            <img
                              src={b.logo_url}
                              alt={b.name}
                              className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                              <Store className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-extrabold text-slate-900">
                              {b.name}
                            </h3>
                            <p className="truncate text-xs font-medium text-indigo-600">
                              {org?.business_name || "Independent"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            b.is_active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {b.is_active ? "Active" : "Closed"}
                        </span>
                      </div>
                      <div className="mt-3 space-y-1 border-t border-slate-200/70 pt-2.5 text-xs text-slate-500">
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {b.address || "No address added"}
                        </p>
                        <p className="flex items-center gap-1.5 truncate">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {b.phone || "No phone added"}
                        </p>
                        <p className="flex items-center gap-1.5 truncate font-mono text-[11px] text-slate-400">
                          <TrendingUp className="h-3.5 w-3.5 shrink-0" />/
                          {b.slug}
                        </p>
                      </div>
                      <div className="mt-3 flex gap-2 border-t border-slate-200/60 pt-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleBranchActive(b)}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            b.is_active
                              ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {b.is_active ? "Suspend Branch" : "Activate Branch"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Create Owner Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Restaurant Owner"
        subtitle="Set up owner account, monthly recovery plan, and optional first branch"
        icon={<Store className="h-5 w-5" />}
        accent="purple"
        size="2xl"
      >
        <form onSubmit={handleCreateOwner} className="space-y-5">
          <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                1
              </span>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Owner &amp; Brand Account
              </h3>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Business / Brand Name *
                </label>
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Lahori Tikka"
                  className="ui-input ui-input-purple bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Owner Full Name *
                </label>
                <input
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Ali Raza"
                  className="ui-input ui-input-purple bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Owner Login Email *
                </label>
                <input
                  required
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@restaurant.pk"
                  className="ui-input ui-input-purple bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Owner Phone 1 (Primary) *
                </label>
                <PhoneInput
                  required
                  accent="indigo"
                  value={ownerPhone}
                  onChange={setOwnerPhone}
                  placeholder="+92 300 1234567"
                  className="bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Owner Phone 2 (Optional / WhatsApp)
                </label>
                <PhoneInput
                  accent="indigo"
                  value={ownerSecondaryPhone}
                  onChange={setOwnerSecondaryPhone}
                  placeholder="+92 321 7654321"
                  className="bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Temporary Password (min 6 characters) *
                </label>
                <PasswordInput
                  required
                  minLength={6}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Create initial login password"
                  className="ui-input-purple bg-white"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                2
              </span>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Payment &amp; Recovery Plan
              </h3>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Monthly Fee (PKR)
                </label>
                <input
                  type="number"
                  min="0"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  placeholder="5000"
                  className="ui-input ui-input-purple bg-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Recovery Status
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) =>
                    setPaymentStatus(e.target.value as RecoveryStatus)
                  }
                  className="ui-input ui-input-purple bg-white"
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending Recovery</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Next Due Date
                </label>
                <input
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  className="ui-input ui-input-purple bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Payment Note
              </label>
              <input
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder="e.g. Paid via JazzCash, monthly billing cycle"
                className="ui-input ui-input-purple bg-white"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-800">
              <input
                type="checkbox"
                checked={createFirstBranch}
                onChange={(e) => setCreateFirstBranch(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              Also create first restaurant branch
            </label>

            {createFirstBranch && (
              <div className="space-y-4 border-t border-slate-200/70 pt-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Branch Name
                    </label>
                    <input
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="Defaults to Brand"
                      className="ui-input ui-input-indigo bg-white"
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
                      value={branchTableCount}
                      onChange={(e) => setBranchTableCount(e.target.value)}
                      placeholder="5"
                      className="ui-input ui-input-indigo bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Branch Phone
                    </label>
                    <PhoneInput
                      accent="indigo"
                      value={branchPhone}
                      onChange={setBranchPhone}
                      placeholder="+92 300 1234567"
                      className="bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Branch Address
                    </label>
                    <input
                      value={branchAddress}
                      onChange={(e) => setBranchAddress(e.target.value)}
                      placeholder="Area / Sector"
                      className="ui-input ui-input-indigo bg-white"
                    />
                  </div>
                </div>

                <ImageUploadDropzone
                  label="Branch Logo (optional)"
                  file={branchLogoFile}
                  onChange={setBranchLogoFile}
                  accent="purple"
                />

                <div className="space-y-2.5 border-t border-slate-200/70 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Initial Menu Items (optional)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBranchMenuRows((prev) => [
                          ...prev,
                          { category: "Main Course", name: "", price: 0 },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5 text-indigo-600" /> Add Dish
                    </button>
                  </div>

                  <div className="hidden grid-cols-12 gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:grid">
                    <span className="col-span-4">Category</span>
                    <span className="col-span-5">Dish Name</span>
                    <span className="col-span-3">Price (PKR)</span>
                  </div>

                  {branchMenuRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-12 sm:border-0 sm:bg-transparent sm:p-0"
                    >
                      <input
                        value={row.category}
                        onChange={(e) =>
                          setBranchMenuRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, category: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Category"
                        className="ui-input ui-input-indigo bg-white sm:col-span-4 sm:py-1.5"
                      />
                      <input
                        value={row.name}
                        onChange={(e) =>
                          setBranchMenuRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, name: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Dish Name"
                        className="ui-input ui-input-indigo bg-white sm:col-span-5 sm:py-1.5"
                      />
                      <div className="flex gap-1.5 sm:col-span-3">
                        <input
                          type="number"
                          min={0}
                          value={row.price}
                          onChange={(e) =>
                            setBranchMenuRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, price: Number(e.target.value) }
                                  : r
                              )
                            )
                          }
                          placeholder="Price"
                          className="ui-input ui-input-indigo bg-white sm:py-1.5"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setBranchMenuRows((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="flex items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          title="Remove dish"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={creating}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              {creating ? "Creating..." : "Create Owner Account"}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Owner & Recovery Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Owner & Payment Recovery"
        subtitle="Update billing cycle, recovery status, or owner login credentials"
        icon={<Wallet className="h-5 w-5" />}
        accent="purple"
        size="lg"
      >
        {editTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingEdit(true);
              try {
                const res = await updateOwnerAndRecoveryAction({
                  organizationId: editTarget.organizationId,
                  businessName: editTarget.businessName,
                  monthlyFee: Number(editTarget.monthlyFee) || 0,
                  paidAmount: Number(editTarget.paidAmount) || 0,
                  paymentStatus: editTarget.paymentStatus,
                  nextDueDate: editTarget.nextDueDate,
                  paymentNote: editTarget.paymentNote,
                  ownerUserId: editTarget.ownerUserId || undefined,
                  ownerName: editTarget.ownerName,
                  ownerEmail: editTarget.ownerEmail,
                  ownerPhone: editTarget.ownerPhone,
                  ownerSecondaryPhone: editTarget.ownerSecondaryPhone,
                  newPassword: editTarget.newPassword || undefined,
                });
                if (!res.ok) {
                  notify(res.error || "Failed to update");
                  return;
                }
                if (res.organization) {
                  const updatedOrg = res.organization as Organization;
                  setOrganizations((prev) =>
                    prev.map((x) => (x.id === updatedOrg.id ? updatedOrg : x))
                  );
                }
                if (res.ownerProfile) {
                  const updatedP = res.ownerProfile as Profile;
                  setOwners((prev) =>
                    prev.map((x) => (x.id === updatedP.id ? updatedP : x))
                  );
                }
                setEditTarget(null);
                notify("Owner & payment details updated!");
                router.refresh();
              } finally {
                setSavingEdit(false);
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Business &amp; Payment Recovery
              </p>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Business / Brand Name *
                </label>
                <input
                  required
                  value={editTarget.businessName}
                  onChange={(e) =>
                    setEditTarget({
                      ...editTarget,
                      businessName: e.target.value,
                    })
                  }
                  className="ui-input ui-input-purple bg-white"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Total Monthly Fee (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editTarget.monthlyFee}
                    onChange={(e) =>
                      setEditTarget({
                        ...editTarget,
                        monthlyFee: e.target.value,
                      })
                    }
                    className="ui-input ui-input-indigo bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Paid Amount (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editTarget.paidAmount}
                    onChange={(e) =>
                      setEditTarget({
                        ...editTarget,
                        paidAmount: e.target.value,
                      })
                    }
                    className="ui-input ui-input-indigo bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Status
                  </label>
                  <select
                    value={editTarget.paymentStatus}
                    onChange={(e) => {
                      const nextStatus = e.target.value as RecoveryStatus;
                      setEditTarget({
                        ...editTarget,
                        paymentStatus: nextStatus,
                        paidAmount:
                          nextStatus === "paid"
                            ? editTarget.monthlyFee
                            : editTarget.paidAmount,
                      });
                    }}
                    className="ui-input ui-input-indigo bg-white"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="overdue">Overdue</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Next Due Date
                  </label>
                  <input
                    type="date"
                    value={editTarget.nextDueDate}
                    onChange={(e) =>
                      setEditTarget({
                        ...editTarget,
                        nextDueDate: e.target.value,
                      })
                    }
                    className="ui-input ui-input-indigo bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Payment Note
                </label>
                <input
                  value={editTarget.paymentNote}
                  onChange={(e) =>
                    setEditTarget({
                      ...editTarget,
                      paymentNote: e.target.value,
                    })
                  }
                  placeholder="Receipt ref or billing note"
                  className="ui-input ui-input-purple bg-white"
                />
              </div>
            </div>

            {editTarget.ownerUserId && (
              <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Owner Account Credentials
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Owner Full Name *
                    </label>
                    <input
                      required
                      value={editTarget.ownerName}
                      onChange={(e) =>
                        setEditTarget({
                          ...editTarget,
                          ownerName: e.target.value,
                        })
                      }
                      className="ui-input ui-input-purple bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Owner Email *
                    </label>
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
                      className="ui-input ui-input-purple bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Owner Phone 1 (Primary) *
                    </label>
                    <PhoneInput
                      required
                      accent="indigo"
                      value={editTarget.ownerPhone}
                      onChange={(next) =>
                        setEditTarget({ ...editTarget, ownerPhone: next })
                      }
                      placeholder="+92 300 1234567"
                      className="bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Owner Phone 2 (Optional / WhatsApp)
                    </label>
                    <PhoneInput
                      accent="indigo"
                      value={editTarget.ownerSecondaryPhone}
                      onChange={(next) =>
                        setEditTarget({
                          ...editTarget,
                          ownerSecondaryPhone: next,
                        })
                      }
                      placeholder="+92 321 7654321"
                      className="bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    New Password (leave blank to keep current)
                  </label>
                  <PasswordInput
                    minLength={6}
                    value={editTarget.newPassword}
                    onChange={(e) =>
                      setEditTarget({
                        ...editTarget,
                        newPassword: e.target.value,
                      })
                    }
                    placeholder="Optional new password (min 6 chars)"
                    className="ui-input-purple bg-white"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={savingEdit}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Super Admin Modal */}
      <Modal
        open={showAddAdmin}
        onClose={() => setShowAddAdmin(false)}
        title="Add Super Admin"
        subtitle="Grant full platform access to a co-administrator"
        icon={<UserPlus className="h-5 w-5" />}
        accent="purple"
      >
        <form onSubmit={handleCreateSuperAdmin} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Full Name *
            </label>
            <input
              required
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="e.g. Saad Khan"
              className="ui-input ui-input-purple"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Email Address *
            </label>
            <input
              required
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="admin@dineqr.pk"
              className="ui-input ui-input-purple"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Password (min 6 characters) *
            </label>
            <PasswordInput
              required
              minLength={6}
              value={adminPass}
              onChange={(e) => setAdminPass(e.target.value)}
              placeholder="Create admin password"
              className="ui-input-purple"
            />
          </div>
          <div className="flex gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={creatingAdmin}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {creatingAdmin && <Loader2 className="h-4 w-4 animate-spin" />}
              {creatingAdmin ? "Creating..." : "Create Super Admin"}
            </button>
            <button
              type="button"
              onClick={() => setShowAddAdmin(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Owner Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null);
          setNewPass("");
        }}
        title="Reset Owner Password"
        subtitle={
          resetTarget
            ? `${resetTarget.businessName} (${resetTarget.email})`
            : undefined
        }
        icon={<KeyRound className="h-5 w-5" />}
        accent="purple"
      >
        {resetTarget && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                New Password (min 6 characters) *
              </label>
              <PasswordInput
                required
                minLength={6}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Enter new password"
                className="ui-input-purple"
              />
            </div>
            <div className="flex gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={resetting}
                className="flex-1 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {resetting ? "Updating..." : "Update Password"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setNewPass("");
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Owner & All Records Modal (Requires Super Admin Password) */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Owner & All Records"
        subtitle={
          deleteTarget
            ? `${deleteTarget.businessName}${
                deleteTarget.ownerEmail ? ` (${deleteTarget.ownerEmail})` : ""
              }`
            : undefined
        }
        icon={<AlertTriangle className="h-5 w-5" />}
        accent="red"
      >
        {deleteTarget && (
          <>
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-800">
              This will <strong>permanently delete</strong> this owner account, all{" "}
              <strong>{deleteTarget.branchCount}</strong> branch(es), menus, QR tables, orders, receipts, and branch staff logins. This cannot be undone.
            </div>

            {deleteError && (
              <div className="mb-3 rounded-xl border border-red-300 bg-red-100 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                {deleteError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setDeleteError(null);
                setDeletingOrg(true);
                try {
                  const res = await deleteOwnerOrganizationAction({
                    organizationId: deleteTarget.organizationId,
                    adminPassword: deleteAdminPass,
                  });
                  if (!res.ok) {
                    setDeleteError(res.error || "Deletion failed.");
                    return;
                  }
                  const deletedOrgId = deleteTarget.organizationId;
                  setOrganizations((prev) =>
                    prev.filter((o) => o.id !== deletedOrgId)
                  );
                  setBranches((prev) =>
                    prev.filter((b) => b.organization_id !== deletedOrgId)
                  );
                  setOwners((prev) =>
                    prev.filter((o) => o.organization_id !== deletedOrgId)
                  );
                  setDeleteTarget(null);
                  setDeleteAdminPass("");
                  notify("Owner and all branch records permanently deleted.");
                  router.refresh();
                } finally {
                  setDeletingOrg(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Enter Your Super Admin Password ({profile.email}) *
                </label>
                <PasswordInput
                  required
                  value={deleteAdminPass}
                  onChange={(e) => setDeleteAdminPass(e.target.value)}
                  placeholder="Enter your Super Admin password"
                />
              </div>

              <div className="flex gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={deletingOrg}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {deletingOrg && <Loader2 className="h-4 w-4 animate-spin" />}
                  {deletingOrg ? "Deleting..." : "Confirm Permanent Delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        )}
      </Modal>

      {/* Add Sub-Branch & Extra Billing Modal (Super Admin Only) */}
      <Modal
        open={addBranchOpen}
        onClose={() => setAddBranchOpen(false)}
        title="Add Sub-Branch to Owner"
        subtitle="Provision an extra branch and track the additional monthly charge"
        icon={<GitBranch className="h-5 w-5" />}
        accent="purple"
        size="2xl"
      >
        {(() => {
          const selectedOrg = organizations.find((o) => o.id === nbOrgId);
          const orgExistingBranches = branches.filter(
            (b) => b.organization_id === nbOrgId
          );
          const curFee = Number(selectedOrg?.monthly_fee || 0);
          const extraFee = Math.max(0, Number(nbExtraFee) || 0);
          const newTotalFee = curFee + extraFee;

          return (
            <form onSubmit={handleAddBranchToOrg} className="space-y-5">
              {/* Section 1: Owner & Branch Details */}
              <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                    1
                  </span>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Sub-Branch Details
                  </h3>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Client Owner / Brand *
                    </label>
                    <select
                      value={nbOrgId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setNbOrgId(nextId);
                        const nextBranches = branches.filter(
                          (b) => b.organization_id === nextId
                        );
                        setNbCopyFromId(nextBranches[0]?.id || "");
                      }}
                      className="ui-input ui-input-indigo bg-white"
                    >
                      {organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.business_name} (Current: {formatPKR(o.monthly_fee)}/mo)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      New Branch Name *
                    </label>
                    <input
                      required
                      value={nbName}
                      onChange={(e) => setNbName(e.target.value)}
                      placeholder="e.g. Lahori Tikka - Gulberg"
                      className="ui-input ui-input-indigo bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Branch Phone
                    </label>
                    <PhoneInput
                      accent="indigo"
                      value={nbPhone}
                      onChange={setNbPhone}
                      placeholder="+92 300 1234567"
                      className="bg-white"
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
                      value={nbTableCount}
                      onChange={(e) => setNbTableCount(e.target.value)}
                      className="ui-input ui-input-indigo bg-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Branch Address
                    </label>
                    <input
                      value={nbAddress}
                      onChange={(e) => setNbAddress(e.target.value)}
                      placeholder="Street, sector, or landmark"
                      className="ui-input ui-input-indigo bg-white"
                    />
                  </div>

                  {orgExistingBranches.length > 0 && (
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Copy className="h-3.5 w-3.5 text-indigo-600" />
                        Copy Menu From Existing Branch (optional)
                      </label>
                      <select
                        value={nbCopyFromId}
                        onChange={(e) => setNbCopyFromId(e.target.value)}
                        className="ui-input ui-input-indigo bg-white"
                      >
                        <option value="">Start with empty menu</option>
                        {orgExistingBranches.map((b) => (
                          <option key={b.id} value={b.id}>
                            Clone categories &amp; items from: {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <ImageUploadDropzone
                  label="Branch Logo (optional)"
                  file={nbLogoFile}
                  onChange={setNbLogoFile}
                  accent="purple"
                />
              </div>

              {/* Section 2: Extra Branch Fee & Recovery Update */}
              <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                      2
                    </span>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Extra Charge &amp; Recovery Tracking
                    </h3>
                  </div>

                  <span className="rounded-xl bg-emerald-100 px-3 py-1 text-xs font-extrabold tabular-nums text-emerald-800">
                    New Monthly Total: {formatPKR(newTotalFee)}/mo
                  </span>
                </div>

                <div className="grid gap-3 rounded-xl border border-slate-200/80 bg-white p-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-slate-400">Current Plan</span>
                    <p className="font-extrabold tabular-nums text-slate-900">
                      {formatPKR(curFee)}/mo
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Extra Branch Fee</span>
                    <p className="font-extrabold tabular-nums text-indigo-600">
                      + {formatPKR(extraFee)}/mo
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Updated Total</span>
                    <p className="font-extrabold tabular-nums text-emerald-700">
                      {formatPKR(newTotalFee)}/mo
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Extra Monthly Fee (PKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={nbExtraFee}
                      onChange={(e) => setNbExtraFee(e.target.value)}
                      placeholder="3000"
                      className="ui-input ui-input-indigo bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Recovery Status
                    </label>
                    <select
                      value={nbPaymentStatus}
                      onChange={(e) =>
                        setNbPaymentStatus(e.target.value as RecoveryStatus)
                      }
                      className="ui-input ui-input-indigo bg-white"
                    >
                      <option value="pending">Pending Recovery</option>
                      <option value="paid">Paid</option>
                      <option value="overdue">Overdue</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Next Due Date
                    </label>
                    <input
                      type="date"
                      value={nbNextDueDate}
                      onChange={(e) => setNbNextDueDate(e.target.value)}
                      className="ui-input ui-input-indigo bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Billing / Recovery Note (optional)
                  </label>
                  <input
                    value={nbPaymentNote}
                    onChange={(e) => setNbPaymentNote(e.target.value)}
                    placeholder={
                      nbName.trim()
                        ? `Auto: Added ${nbName.trim()} (+${formatPKR(extraFee)}/mo)`
                        : "e.g. Charged Rs. 3,000 extra for new branch"
                    }
                    className="ui-input ui-input-indigo bg-white"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={addingBranch}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {addingBranch && <Loader2 className="h-4 w-4 animate-spin" />}
                  {addingBranch
                    ? "Provisioning Branch..."
                    : "Create Branch & Update Billing"}
                </button>
                <button
                  type="button"
                  onClick={() => setAddBranchOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>
    </div>
  );
}
