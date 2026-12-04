"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import {
  ChefHat,
  Plus,
  Trash2,
  Edit3,
  Download,
  Printer,
  CheckCircle2,
  XCircle,
  QrCode,
  TrendingUp,
  Utensils,
  Receipt,
  ExternalLink,
  Wallet,
  Smartphone,
  Banknote,
  ShoppingBag,
  MapPin,
  Phone,
  ImagePlus,
  Loader2,
  GitBranch,
  Search,
  Store,
  Sparkles,
  Users,
  Bell,
  ChevronDown,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { updateOwnRestaurantAction } from "@/app/actions/profile";
import UserProfileMenu from "@/components/UserProfileMenu";
import BranchSwitcher from "@/components/BranchSwitcher";
import OwnerChainTab, { type ChainSection } from "@/components/OwnerChainTab";
import OrderReceiptModal, {
  type ReceiptOrderData,
} from "@/components/OrderReceiptModal";
import Modal from "@/components/ui/Modal";
import StatCard from "@/components/ui/StatCard";
import ImageUploadDropzone from "@/components/ui/ImageUploadDropzone";
import {
  formatKarachiDateTime,
  formatPKR,
  getKarachiDayStartIso,
  paymentLabel,
} from "@/lib/utils";
import type {
  Category,
  DiningTable,
  MenuChange,
  MenuItem,
  Order,
  Profile,
  Restaurant,
} from "@/types/database";

type TabId = "sales" | "menu" | "tables" | "chain";

export default function OwnerDashboardClient({
  profile,
  restaurant: initialRestaurant,
  restaurants: initialRestaurants,
  initialCategories,
  initialItems,
  initialTables,
  initialOrders,
  initialAllBranchOrders,
  initialStaff,
  initialMenuChanges,
  isOwner,
}: {
  profile: Profile;
  restaurant: Restaurant | null;
  restaurants: Restaurant[];
  initialCategories: Category[];
  initialItems: MenuItem[];
  initialTables: DiningTable[];
  initialOrders: Order[];
  initialAllBranchOrders: Pick<
    Order,
    "id" | "restaurant_id" | "status" | "total" | "created_at"
  >[];
  initialStaff: Profile[];
  initialMenuChanges: MenuChange[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(
    initialRestaurant
  );
  const [tab, setTab] = useState<TabId>(initialRestaurant ? "sales" : "chain");
  const [chainSection, setChainSection] = useState<ChainSection>("branches");
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [items, setItems] = useState<MenuItem[]>(initialItems);
  const [tables, setTables] = useState<DiningTable[]>(initialTables);
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [staff, setStaff] = useState<Profile[]>(initialStaff);
  const [menuChanges, setMenuChanges] = useState<MenuChange[]>(initialMenuChanges);

  const [origin, setOrigin] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<"all" | string>("all");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<ReceiptOrderData | null>(null);

  // Filters
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    "all" | "active" | "completed" | "cancelled"
  >("all");
  const [menuSearch, setMenuSearch] = useState("");
  const [menuCatFilter, setMenuCatFilter] = useState<string>("all");

  function openOrderReceipt(o: Order) {
    setReceiptOrder({
      id: o.id,
      order_number: o.order_number,
      status: o.status,
      payment_method: o.payment_method,
      payment_status: o.payment_status,
      total: Number(o.total),
      created_at: o.created_at,
      table_label: o.table?.label || "Table",
      items: (o.order_items || []).map((i) => ({
        name: i.name_snapshot,
        price: Number(i.price_snapshot),
        quantity: i.quantity,
        note: i.note,
      })),
    });
  }

  // Edit restaurant details modal
  const [editRestOpen, setEditRestOpen] = useState(false);
  const [editRestName, setEditRestName] = useState(initialRestaurant?.name || "");
  const [editRestAddress, setEditRestAddress] = useState(
    initialRestaurant?.address || ""
  );
  const [editRestPhone, setEditRestPhone] = useState(
    initialRestaurant?.phone || ""
  );
  const [savingRest, setSavingRest] = useState(false);

  // Category form
  const [catName, setCatName] = useState("");
  const [catOrder, setCatOrder] = useState("1");

  // Menu item form
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemCatId, setItemCatId] = useState<string>(initialCategories[0]?.id || "");
  const [itemAvailable, setItemAvailable] = useState(true);
  const [itemPhotoFile, setItemPhotoFile] = useState<File | null>(null);
  const [itemPhotoUrl, setItemPhotoUrl] = useState<string>("");
  const [savingItem, setSavingItem] = useState(false);

  // Table form
  const [newTableLabel, setNewTableLabel] = useState("");
  const [addingTable, setAddingTable] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!restaurant) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`owner-orders-${restaurant.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        async () => {
          const { data } = await supabase
            .from("orders")
            .select("*, table:tables(label), order_items(*)")
            .eq("restaurant_id", restaurant.id)
            .order("created_at", { ascending: false })
            .limit(100);
          if (data) setOrders(data as Order[]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  async function handleLogoUpload(file: File | null) {
    if (!file || !restaurant) return;
    setUploadingLogo(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const path = `logos/${restaurant.id}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("food-photos")
        .upload(path, file, { upsert: true });

      if (upErr) {
        notify(`Logo upload error: ${upErr.message}`);
        return;
      }

      const publicUrl = supabase.storage
        .from("food-photos")
        .getPublicUrl(path).data.publicUrl;

      const { error: dbErr } = await supabase
        .from("restaurants")
        .update({ logo_url: publicUrl })
        .eq("id", restaurant.id);

      if (dbErr) {
        notify(dbErr.message);
        return;
      }

      setRestaurant((prev) => (prev ? { ...prev, logo_url: publicUrl } : prev));
      notify("Restaurant logo updated!");
    } finally {
      setUploadingLogo(false);
    }
  }

  // Today's sales (Asia/Karachi, exclude cancelled & rejected)
  const todayStats = useMemo(() => {
    const dayStart = new Date(getKarachiDayStartIso()).getTime();
    const validToday = orders.filter((o) => {
      const t = new Date(o.created_at).getTime();
      return t >= dayStart && o.status !== "cancelled" && o.status !== "rejected";
    });

    const totalAmount = validToday.reduce((s, o) => s + Number(o.total), 0);
    const byPayment = {
      cash: validToday
        .filter((o) => o.payment_method === "cash")
        .reduce((s, o) => s + Number(o.total), 0),
      jazzcash: validToday
        .filter((o) => o.payment_method === "jazzcash")
        .reduce((s, o) => s + Number(o.total), 0),
      easypaisa: validToday
        .filter((o) => o.payment_method === "easypaisa")
        .reduce((s, o) => s + Number(o.total), 0),
    };

    return {
      count: validToday.length,
      totalAmount,
      byPayment,
      activeOrders: orders.filter((o) =>
        ["new", "preparing", "ready"].includes(o.status)
      ).length,
      openTables: tables.filter((t) => t.is_open).length,
    };
  }, [orders, tables]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter === "active") {
        if (!["new", "preparing", "ready"].includes(o.status)) return false;
      } else if (orderStatusFilter === "completed") {
        if (o.status !== "completed") return false;
      } else if (orderStatusFilter === "cancelled") {
        if (o.status !== "cancelled" && o.status !== "rejected") return false;
      }
      if (!q) return true;
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.table?.label || "").toLowerCase().includes(q) ||
        (o.order_items || []).some((i) =>
          i.name_snapshot.toLowerCase().includes(q)
        )
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (menuCatFilter !== "all" && it.category_id !== menuCatFilter) {
        return false;
      }
      if (!q) return true;
      return it.name.toLowerCase().includes(q);
    });
  }, [items, menuSearch, menuCatFilter]);

  async function handleCancelOrder(orderId: string) {
    const supabase = createClient();
    const { error } = await supabase
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", orderId);

    if (error) {
      notify(error.message);
      return;
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: "cancelled" } : o))
    );
    notify("Order cancelled.");
  }

  // Categories CRUD
  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim() || !restaurant) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("categories")
      .insert({
        restaurant_id: restaurant.id,
        name: catName.trim(),
        sort_order: Number(catOrder) || 0,
      })
      .select()
      .single();

    if (error || !data) {
      notify(error?.message || "Failed to add category");
      return;
    }
    setCategories((prev) => [...prev, data as Category]);
    if (!itemCatId) setItemCatId(data.id);
    setCatName("");
    notify("Category added.");
  }

  async function handleDeleteCategory(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) {
      notify(error.message);
      return;
    }
    setCategories((prev) => prev.filter((c) => c.id !== id));
    notify("Category deleted.");
  }

  // Menu Items CRUD
  function startEditItem(item: MenuItem) {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemPrice(String(item.price));
    setItemCatId(item.category_id || "");
    setItemAvailable(item.is_available);
    setItemPhotoUrl(item.photo_url || "");
    setItemPhotoFile(null);
  }

  function resetItemForm() {
    setEditingItemId(null);
    setItemName("");
    setItemPrice("");
    setItemCatId(categories[0]?.id || "");
    setItemAvailable(true);
    setItemPhotoUrl("");
    setItemPhotoFile(null);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemName.trim() || !itemPrice || !restaurant) return;
    setSavingItem(true);

    try {
      const supabase = createClient();
      let uploadedUrl = itemPhotoUrl || null;

      if (itemPhotoFile) {
        const ext = itemPhotoFile.name.split(".").pop() || "jpg";
        const filePath = `${restaurant.id}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("food-photos")
          .upload(filePath, itemPhotoFile, { upsert: true });

        if (uploadError) {
          notify(`Photo upload failed: ${uploadError.message}`);
          setSavingItem(false);
          return;
        }
        const { data: pub } = supabase.storage
          .from("food-photos")
          .getPublicUrl(filePath);
        uploadedUrl = pub.publicUrl;
      }

      if (editingItemId) {
        const { data, error } = await supabase
          .from("menu_items")
          .update({
            name: itemName.trim(),
            price: Number(itemPrice),
            category_id: itemCatId || null,
            photo_url: uploadedUrl,
            is_available: itemAvailable,
          })
          .eq("id", editingItemId)
          .select()
          .single();

        if (error || !data) {
          notify(error?.message || "Failed to update item");
          setSavingItem(false);
          return;
        }
        setItems((prev) =>
          prev.map((i) => (i.id === editingItemId ? (data as MenuItem) : i))
        );
        notify("Menu item updated (Owner notified).");
      } else {
        const { data, error } = await supabase
          .from("menu_items")
          .insert({
            restaurant_id: restaurant.id,
            name: itemName.trim(),
            price: Number(itemPrice),
            category_id: itemCatId || null,
            photo_url: uploadedUrl,
            is_available: itemAvailable,
          })
          .select()
          .single();

        if (error || !data) {
          notify(error?.message || "Failed to create item");
          setSavingItem(false);
          return;
        }
        setItems((prev) => [...prev, data as MenuItem]);
        notify("Menu item added.");
      }
      resetItemForm();
    } finally {
      setSavingItem(false);
    }
  }

  async function toggleAvailability(item: MenuItem) {
    const supabase = createClient();
    const { error } = await supabase
      .from("menu_items")
      .update({ is_available: !item.is_available })
      .eq("id", item.id);

    if (error) {
      notify(error.message);
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id ? { ...i, is_available: !i.is_available } : i
      )
    );
  }

  async function handleDeleteItem(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("menu_items").delete().eq("id", id);
    if (error) {
      notify(error.message);
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
    notify("Menu item deleted.");
  }

  // Tables & QR
  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    if (!newTableLabel.trim() || !restaurant) return;
    setAddingTable(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("tables")
        .insert({
          restaurant_id: restaurant.id,
          label: newTableLabel.trim(),
          is_active: true,
          is_open: false,
        })
        .select()
        .single();

      if (error || !data) {
        notify(error?.message || "Failed to add table");
        return;
      }
      setTables((prev) => [...prev, data as DiningTable]);
      setNewTableLabel("");
      notify("Table & QR created.");
    } finally {
      setAddingTable(false);
    }
  }

  async function handleDeleteTable(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("tables").delete().eq("id", id);
    if (error) {
      notify("Cannot delete table with existing orders.");
      return;
    }
    setTables((prev) => prev.filter((t) => t.id !== id));
    notify("Table deleted.");
  }

  function downloadTableQrPng(table: DiningTable) {
    if (!restaurant) return;
    const canvas = document.getElementById(
      `qr-canvas-${table.id}`
    ) as HTMLCanvasElement | null;
    if (!canvas) return;
    const pngUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = `${restaurant.slug}-${table.label.toLowerCase().replace(/\s+/g, "-")}-qr.png`;
    link.click();
  }

  function handlePrintOne(tableId: string) {
    setPrintMode(tableId);
    setTimeout(() => {
      window.print();
      setPrintMode("all");
    }, 100);
  }

  function handlePrintAll() {
    setPrintMode("all");
    setTimeout(() => window.print(), 100);
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const tablesToPrint =
    printMode === "all" ? tables : tables.filter((t) => t.id === printMode);

  const sampleTable = tables[0];
  const unreadAlerts = menuChanges.filter((c) => !c.is_read).length;

  const navItems = [
    {
      id: "sales" as TabId,
      label: "Sales & Orders",
      subtitle: "Live revenue & receipts",
      icon: TrendingUp,
      badge: 0,
    },
    {
      id: "menu" as TabId,
      label: "Menu & Categories",
      subtitle: `${items.length} items configured`,
      icon: Utensils,
      badge: 0,
    },
    {
      id: "tables" as TabId,
      label: "Tables & QR Codes",
      subtitle: `${tables.length} tables active`,
      icon: QrCode,
      badge: 0,
    },
    ...(isOwner
      ? [
          {
            id: "chain" as TabId,
            label: "Branches & Staff",
            subtitle: `${restaurants.length} branch(es)`,
            icon: GitBranch,
            badge: unreadAlerts,
          },
        ]
      : []),
  ];

  const activeNavMeta =
    tab === "chain"
      ? chainSection === "staff"
        ? {
            label: "Branch Staff Logins",
            subtitle: `${staff.length} staff account(s) across branches`,
          }
        : chainSection === "alerts"
        ? {
            label: "Menu Change Alerts",
            subtitle: `${unreadAlerts} unread manager change(s)`,
          }
        : {
            label: "Branches Overview",
            subtitle: `${restaurants.length} branch(es) configured`,
          }
      : navItems.find((n) => n.id === tab) || navItems[0];

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] text-slate-900">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-extrabold tracking-tight">
                  Owner Portal
                </h1>
                <p className="text-xs text-slate-500">
                  Contact your platform administrator to provision your first branch
                </p>
              </div>
            </div>
            <UserProfileMenu profile={profile} onSignOut={handleLogout} />
          </div>
        </header>

        {toast && (
          <div className="animate-slide-up fixed bottom-5 right-5 z-[110] rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xl">
            {toast}
          </div>
        )}

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          <OwnerChainTab
            branches={restaurants}
            setBranches={setRestaurants}
            currentBranchId={null}
            allBranchOrders={initialAllBranchOrders}
            staff={staff}
            setStaff={setStaff}
            menuChanges={menuChanges}
            setMenuChanges={setMenuChanges}
            notify={notify}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900">
      {/* Desktop Left Hospitality Dark Sidebar */}
      <aside className="no-print hidden w-72 flex-col bg-slate-950 text-slate-100 lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-orange-500/20 blur-3xl" />
          <div className="absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-amber-500/10 blur-3xl" />
        </div>

        {/* Brand Header */}
        <div className="relative flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/25">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white">
              DineQR
            </p>
            <p className="text-[11px] font-medium text-slate-400">
              {isOwner ? "Owner Workspace" : "Branch Manager"}
            </p>
          </div>
        </div>

        {/* Active Branch Selector */}
        <div className="relative border-b border-white/10 p-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-1.5">
            <BranchSwitcher
              current={restaurant}
              restaurants={isOwner ? restaurants : [restaurant]}
              subtitle={isOwner ? "Switch branch" : "Assigned branch"}
              dark
              fullWidth
              onSelect={(id) => router.push(`/owner?restaurantId=${id}`)}
            />
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="relative flex-1 space-y-1.5 overflow-y-auto p-4">
          <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Management
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const isChain = item.id === "chain";
            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (isChain && tab !== "chain") {
                      setChainSection("branches");
                    }
                  }}
                  className={`group flex w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition ${
                    active
                      ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active
                          ? "text-white"
                          : "text-slate-400 group-hover:text-white"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{item.label}</p>
                      <p
                        className={`truncate text-[10px] ${
                          active ? "text-orange-100" : "text-slate-400"
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.badge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                          active
                            ? "bg-white text-orange-600"
                            : "bg-red-500 text-white"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {isChain && (
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          active ? "rotate-180 text-white" : "text-slate-400"
                        }`}
                      />
                    )}
                  </div>
                </button>

                {isChain && active && (
                  <div className="ml-4 space-y-1 border-l border-white/10 pl-3 pt-0.5">
                    {(
                      [
                        {
                          id: "branches" as ChainSection,
                          label: "Branches Overview",
                          icon: Store,
                          count: restaurants.length,
                          alert: false,
                        },
                        {
                          id: "staff" as ChainSection,
                          label: "Staff Logins",
                          icon: Users,
                          count: staff.length,
                          alert: false,
                        },
                        {
                          id: "alerts" as ChainSection,
                          label: "Menu Change Alerts",
                          icon: Bell,
                          count: unreadAlerts,
                          alert: unreadAlerts > 0,
                        },
                      ] as const
                    ).map((sub) => {
                      const SubIcon = sub.icon;
                      const subActive = chainSection === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setTab("chain");
                            setChainSection(sub.id);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            subActive
                              ? "bg-white/10 font-bold text-orange-300"
                              : "font-medium text-slate-400 hover:bg-white/5 hover:text-slate-200"
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <SubIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{sub.label}</span>
                          </span>
                          {sub.count > 0 && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                sub.alert
                                  ? "bg-orange-500 text-white"
                                  : "bg-white/10 text-slate-300"
                              }`}
                            >
                              {sub.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Quick Operations Footer */}
        <div className="relative space-y-2 border-t border-white/10 p-4">
          <Link
            href={`/kitchen?restaurantId=${restaurant.id}`}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-slate-200 transition hover:border-orange-400/40 hover:bg-orange-500/15 hover:text-white"
          >
            <span className="flex items-center gap-2">
              <ChefHat className="h-4 w-4 text-orange-400" />
              Kitchen Display
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </Link>

          {sampleTable && (
            <Link
              href={`/r/${restaurant.slug}/t/${sampleTable.token}`}
              target="_blank"
              className="flex items-center justify-between rounded-xl border border-orange-400/30 bg-orange-500/15 px-3.5 py-2.5 text-xs font-bold text-orange-200 transition hover:bg-orange-500/25 hover:text-white"
            >
              <span className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-orange-300" />
                Live Customer Menu
              </span>
              <ExternalLink className="h-3.5 w-3.5 text-orange-300" />
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="no-print flex min-h-screen min-w-0 flex-1 flex-col lg:pl-72">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            {/* Mobile shows Branch Switcher; Desktop shows current workspace section */}
            <div className="min-w-0 flex-1 lg:hidden">
              <BranchSwitcher
                current={restaurant}
                restaurants={isOwner ? restaurants : [restaurant]}
                subtitle={isOwner ? "Owner Portal" : "Branch Manager"}
                onSelect={(id) => router.push(`/owner?restaurantId=${id}`)}
              />
            </div>

            <div className="hidden min-w-0 lg:block">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900">
                {activeNavMeta.label}
              </h1>
              <p className="truncate text-xs text-slate-500">
                {restaurant.name} • {activeNavMeta.subtitle}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={`/kitchen?restaurantId=${restaurant.id}`}
                className="hidden h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 md:inline-flex lg:hidden"
              >
                <ChefHat className="h-4 w-4 text-orange-500" />
                <span>Kitchen Display</span>
              </Link>
              <UserProfileMenu
                profile={profile}
                restaurant={restaurant}
                onSignOut={handleLogout}
              />
            </div>
          </div>

          {/* Tablet horizontal nav (hidden on mobile bottom-bar & desktop sidebar) */}
          <div className="no-scrollbar mx-auto hidden max-w-[1440px] gap-2 overflow-x-auto px-4 pb-3 md:flex lg:hidden">
            {navItems.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    tab === t.id
                      ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/25"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t.label}</span>
                  {t.badge > 0 && (
                    <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {toast && (
          <div className="animate-slide-up fixed bottom-20 left-4 right-4 z-[110] rounded-xl bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-xl md:bottom-5 md:left-auto md:right-5 md:text-left">
            {toast}
          </div>
        )}

        {/* Main Screen Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 pb-24 sm:px-6 md:py-6 md:pb-10 lg:px-8">
          {/* Atmospheric Branch Venue Hero Card */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-orange-950 p-5 text-white shadow-xl sm:p-6">
            <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-orange-500/20 blur-3xl" />

            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <label
                  className="group relative cursor-pointer"
                  title="Click to upload/change restaurant logo"
                >
                  {restaurant.logo_url ? (
                    <div className="relative h-14 w-14 overflow-hidden rounded-2xl border border-white/20 bg-white shadow-md sm:h-16 sm:w-16">
                      <img
                        src={restaurant.logo_url}
                        alt={restaurant.name}
                        className="h-full w-full object-cover transition group-hover:opacity-75"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-slate-950/50 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100">
                        {uploadingLogo ? "..." : "Change"}
                      </span>
                    </div>
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-dashed border-orange-400/50 bg-orange-500/15 text-orange-300 transition group-hover:bg-orange-500/25 sm:h-16 sm:w-16">
                      <ImagePlus className="h-6 w-6" />
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingLogo}
                    onChange={(e) => handleLogoUpload(e.target.files?.[0] || null)}
                  />
                </label>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-black tracking-tight text-white sm:text-xl">
                      {restaurant.name}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        restaurant.is_active
                          ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30"
                          : "bg-red-500/20 text-red-300 ring-1 ring-red-400/30"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          restaurant.is_active ? "bg-emerald-400" : "bg-red-400"
                        }`}
                      />
                      {restaurant.is_active ? "Accepting Orders" : "Closed"}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-orange-400" />
                      {restaurant.address || "No address added"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-orange-400" />
                      {restaurant.phone || "No phone added"}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                      {todayStats.openTables}/{tables.length} Tables Open •{" "}
                      {todayStats.activeOrders} Live Order(s)
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => {
                    setEditRestName(restaurant.name);
                    setEditRestAddress(restaurant.address || "");
                    setEditRestPhone(restaurant.phone || "");
                    setEditRestOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 sm:py-2"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit Branch Info
                </button>
                {sampleTable && (
                  <Link
                    href={`/r/${restaurant.slug}/t/${sampleTable.token}`}
                    target="_blank"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm shadow-orange-500/25 transition hover:brightness-105 sm:py-2"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Preview Customer Menu
                  </Link>
                )}
              </div>
            </div>
          </section>

          {/* TAB 1: SALES & ORDERS */}
          {tab === "sales" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
                <StatCard
                  label="Today's Orders"
                  value={todayStats.count}
                  subtext="PKT • Excludes cancelled"
                  icon={<ShoppingBag className="h-5 w-5" />}
                  tone="slate"
                />
                <StatCard
                  label="Today's Sales"
                  value={formatPKR(todayStats.totalAmount)}
                  subtext="Gross branch revenue"
                  icon={<Wallet className="h-5 w-5" />}
                  tone="orange"
                />
                <StatCard
                  label="Cash"
                  value={formatPKR(todayStats.byPayment.cash)}
                  subtext="Pay at table / counter"
                  icon={<Banknote className="h-5 w-5" />}
                  tone="emerald"
                />
                <StatCard
                  label="JazzCash"
                  value={formatPKR(todayStats.byPayment.jazzcash)}
                  subtext="Mobile wallet"
                  icon={<Smartphone className="h-5 w-5" />}
                  tone="amber"
                />
                <StatCard
                  label="Easypaisa"
                  value={formatPKR(todayStats.byPayment.easypaisa)}
                  subtext="Mobile wallet"
                  icon={<Smartphone className="h-5 w-5" />}
                  tone="blue"
                  className="col-span-2 sm:col-span-1"
                />
              </div>

              <div className="ui-card animate-fade-up overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900">
                      <Receipt className="h-5 w-5 text-orange-500" />
                      Recent Orders
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Asia/Karachi business day • Live synced from customer tables
                    </p>
                  </div>

                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                    <div className="relative w-full sm:w-56">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Search order #, table, dish..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium outline-none transition focus:border-orange-500 focus:bg-white sm:py-1.5"
                      />
                    </div>
                    <div className="no-scrollbar flex w-full overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold sm:inline-flex sm:w-auto">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "active", label: "Active" },
                          { id: "completed", label: "Done" },
                          { id: "cancelled", label: "Cancelled" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setOrderStatusFilter(f.id)}
                          className={`rounded-lg px-2.5 py-1 transition ${
                            orderStatusFilter === f.id
                              ? "bg-white text-orange-600 shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Mobile Orders List */}
                <div className="space-y-3 p-4 md:hidden">
                  {filteredOrders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                      <p className="text-sm font-bold text-slate-700">
                        No matching orders found
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Open a table on Kitchen Display, then scan a Table QR from the Tables tab.
                      </p>
                    </div>
                  ) : (
                    filteredOrders.map((o) => (
                      <div
                        key={o.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-extrabold text-slate-900">
                                {o.order_number}
                              </span>
                              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                                {o.table?.label || "-"}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">
                              {formatKarachiDateTime(o.created_at)} •{" "}
                              {paymentLabel(o.payment_method)}
                            </p>
                          </div>
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              o.status === "completed"
                                ? "bg-emerald-100 text-emerald-700"
                                : o.status === "cancelled" || o.status === "rejected"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {o.status}
                          </span>
                        </div>

                        <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                          {(o.order_items || [])
                            .map((i) => `${i.quantity}× ${i.name_snapshot}`)
                            .join(", ")}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3">
                          <span className="text-base font-extrabold tabular-nums text-slate-900">
                            {formatPKR(o.total)}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openOrderReceipt(o)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                            >
                              <Receipt className="h-3.5 w-3.5" /> Receipt
                            </button>
                            {!["cancelled", "rejected", "completed"].includes(
                              o.status
                            ) && (
                              <button
                                onClick={() => handleCancelOrder(o.id)}
                                className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Orders Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-5 py-3">Order</th>
                        <th className="px-4 py-3">Table</th>
                        <th className="px-4 py-3">Items</th>
                        <th className="px-4 py-3">Payment</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-6 py-12 text-center">
                            <p className="text-sm font-bold text-slate-700">
                              No orders match this view
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Open a table on the Kitchen Display, then scan a Table QR from the Tables tab to place a test order.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((o) => (
                          <tr
                            key={o.id}
                            className="transition hover:bg-orange-50/30"
                          >
                            <td className="px-5 py-3.5">
                              <div className="font-mono text-sm font-bold text-slate-900">
                                {o.order_number}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatKarachiDateTime(o.created_at)}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                                {o.table?.label || "-"}
                              </span>
                            </td>
                            <td className="max-w-xs px-4 py-3.5 text-xs text-slate-600">
                              <p className="line-clamp-2">
                                {(o.order_items || [])
                                  .map((i) => `${i.quantity}× ${i.name_snapshot}`)
                                  .join(", ")}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                              {paymentLabel(o.payment_method)}
                            </td>
                            <td className="px-4 py-3.5 font-extrabold tabular-nums text-slate-900">
                              {formatPKR(o.total)}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                  o.status === "completed"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : o.status === "cancelled" || o.status === "rejected"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {o.status}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openOrderReceipt(o)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                                >
                                  <Receipt className="h-3.5 w-3.5" /> Receipt
                                </button>
                                {!["cancelled", "rejected", "completed"].includes(
                                  o.status
                                ) && (
                                  <button
                                    onClick={() => handleCancelOrder(o.id)}
                                    className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MENU & CATEGORIES */}
          {tab === "menu" && (
            <div className="animate-fade-up grid gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-4">
                <div className="ui-card p-5">
                  <h2 className="mb-1 text-base font-extrabold text-slate-900">
                    Categories
                  </h2>
                  <p className="mb-4 text-xs text-slate-500">
                    Group dishes by course and control display order.
                  </p>
                  <form onSubmit={handleAddCategory} className="mb-4 space-y-2.5">
                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-8">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Category Name
                        </label>
                        <input
                          value={catName}
                          onChange={(e) => setCatName(e.target.value)}
                          placeholder="e.g. BBQ, Karahi"
                          className="ui-input"
                          required
                        />
                      </div>
                      <div className="col-span-4">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Order #
                        </label>
                        <input
                          type="number"
                          value={catOrder}
                          onChange={(e) => setCatOrder(e.target.value)}
                          placeholder="1"
                          className="ui-input"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
                    >
                      <Plus className="h-4 w-4" /> Add Category
                    </button>
                  </form>

                  <div className="space-y-2">
                    {categories.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-sm"
                      >
                        <span className="font-bold text-slate-800">
                          {c.name}{" "}
                          <span className="ml-1 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200/80">
                            #{c.sort_order}
                          </span>
                        </span>
                        <button
                          onClick={() => handleDeleteCategory(c.id)}
                          className="rounded-lg p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                          title="Delete Category"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ui-card p-5">
                  <h2 className="mb-1 text-base font-extrabold text-slate-900">
                    {editingItemId ? "Edit Menu Item" : "Add Menu Item"}
                  </h2>
                  <p className="mb-4 text-xs text-slate-500">
                    {editingItemId
                      ? "Update pricing, photo, or category."
                      : "Add a new dish to this branch's digital menu."}
                  </p>
                  <form onSubmit={handleSaveItem} className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Dish Name *
                      </label>
                      <input
                        value={itemName}
                        onChange={(e) => setItemName(e.target.value)}
                        placeholder="e.g. Chicken Karahi (Full)"
                        className="ui-input"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Price (PKR) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={itemPrice}
                          onChange={(e) => setItemPrice(e.target.value)}
                          placeholder="1450"
                          className="ui-input"
                          required
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Category
                        </label>
                        <select
                          value={itemCatId}
                          onChange={(e) => setItemCatId(e.target.value)}
                          className="ui-input"
                        >
                          <option value="">No category</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <ImageUploadDropzone
                      label="Food Photo (optional)"
                      file={itemPhotoFile}
                      existingUrl={itemPhotoUrl || null}
                      onChange={setItemPhotoFile}
                    />

                    <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={itemAvailable}
                        onChange={(e) => setItemAvailable(e.target.checked)}
                        className="h-4 w-4 accent-orange-500"
                      />
                      Available for customer ordering
                    </label>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={savingItem}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
                      >
                        {savingItem && <Loader2 className="h-4 w-4 animate-spin" />}
                        {savingItem
                          ? "Saving..."
                          : editingItemId
                          ? "Update Dish"
                          : "Add Dish"}
                      </button>
                      {editingItemId && (
                        <button
                          type="button"
                          onClick={resetItemForm}
                          className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </div>

              <div className="ui-card overflow-hidden lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Menu Items ({items.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Toggle availability anytime during rush hours.
                    </p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                    <div className="relative w-full sm:w-48">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder="Search dish..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium outline-none transition focus:border-orange-500 focus:bg-white sm:py-1.5"
                      />
                    </div>
                    <select
                      value={menuCatFilter}
                      onChange={(e) => setMenuCatFilter(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-orange-500 focus:bg-white sm:w-auto sm:py-1.5"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Mobile Menu Item Cards */}
                <div className="space-y-3 p-4 md:hidden">
                  {filteredItems.map((item) => {
                    const catName =
                      categories.find((c) => c.id === item.category_id)?.name ||
                      "Uncategorized";
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          {item.photo_url ? (
                            <img
                              src={item.photo_url}
                              alt={item.name}
                              className="h-14 w-14 shrink-0 rounded-xl object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-slate-400 ring-1 ring-slate-200/80">
                              <Utensils className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-extrabold text-slate-900">
                              {item.name}
                            </p>
                            <p className="text-xs text-slate-500">{catName}</p>
                            <p className="mt-0.5 text-sm font-extrabold tabular-nums text-orange-600">
                              {formatPKR(item.price)}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                          <button
                            onClick={() => toggleAvailability(item)}
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                              item.is_available
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {item.is_available ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Available
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3.5 w-3.5" /> Sold Out
                              </>
                            )}
                          </button>
                          <div className="flex gap-2">
                            <button
                              onClick={() => startEditItem(item)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              onClick={() => handleDeleteItem(item.id)}
                              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Menu Items Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-5 py-3">Dish</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Price</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredItems.map((item) => {
                        const catName =
                          categories.find((c) => c.id === item.category_id)
                            ?.name || "-";
                        return (
                          <tr
                            key={item.id}
                            className="transition hover:bg-orange-50/30"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                {item.photo_url ? (
                                  <img
                                    src={item.photo_url}
                                    alt={item.name}
                                    className="h-11 w-11 rounded-xl border border-slate-200 object-cover"
                                  />
                                ) : (
                                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                                    <Utensils className="h-4 w-4" />
                                  </div>
                                )}
                                <span className="font-bold text-slate-900">
                                  {item.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                                {catName}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 font-extrabold tabular-nums text-slate-900">
                              {formatPKR(item.price)}
                            </td>
                            <td className="px-4 py-3.5">
                              <button
                                onClick={() => toggleAvailability(item)}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition ${
                                  item.is_available
                                    ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                                    : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                                }`}
                              >
                                {item.is_available ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Available
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="h-3.5 w-3.5" /> Sold Out
                                  </>
                                )}
                              </button>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => startEditItem(item)}
                                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
                                  title="Edit"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteItem(item.id)}
                                  className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 transition hover:bg-red-100"
                                  title="Delete"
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
              </div>
            </div>
          )}

          {/* TAB 3: TABLES & QR PRINTING */}
          {tab === "tables" && (
            <div className="animate-fade-up space-y-5">
              <div className="ui-card flex flex-wrap items-end justify-between gap-3 p-5">
                <form
                  onSubmit={handleAddTable}
                  className="flex w-full flex-col gap-2 sm:flex-1 sm:flex-row sm:items-end"
                >
                  <div className="flex-1">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Create New Table &amp; QR Code
                    </label>
                    <input
                      value={newTableLabel}
                      onChange={(e) => setNewTableLabel(e.target.value)}
                      placeholder="Table label (e.g. Table 6, VIP Booth 1)"
                      className="ui-input"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={addingTable}
                    className="inline-flex h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 text-sm font-bold text-white shadow-sm transition hover:brightness-105 sm:w-auto"
                  >
                    <Plus className="h-4 w-4" /> Add Table
                  </button>
                </form>

                <button
                  onClick={handlePrintAll}
                  className="inline-flex h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white shadow-xs transition hover:bg-slate-800 sm:w-auto"
                >
                  <Printer className="h-4 w-4" /> Print All QR Cards
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {tables.map((t) => {
                  const tableUrl = `${origin}/r/${restaurant.slug}/t/${t.token}`;
                  return (
                    <div
                      key={t.id}
                      className="ui-card flex flex-col items-center p-5 text-center transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600">
                        {restaurant.name}
                      </p>
                      <h3 className="mt-0.5 text-xl font-black tracking-tight text-slate-900">
                        {t.label}
                      </h3>

                      <div className="my-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
                        <QRCodeCanvas
                          id={`qr-canvas-${t.id}`}
                          value={tableUrl}
                          size={180}
                          level="M"
                          includeMargin
                        />
                      </div>

                      <p className="mb-4 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                        Scan to order
                      </p>

                      <div className="grid w-full grid-cols-2 gap-2">
                        <button
                          onClick={() => downloadTableQrPng(t)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" /> PNG
                        </button>
                        <button
                          onClick={() => handlePrintOne(t.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Printer className="h-3.5 w-3.5" /> Print
                        </button>
                        <Link
                          href={`/r/${restaurant.slug}/t/${t.token}`}
                          target="_blank"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700 transition hover:bg-orange-100"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> Open
                        </Link>
                        <button
                          onClick={() => handleDeleteTable(t.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: BRANCHES, STAFF & MENU ALERTS (OWNER ONLY) */}
          {tab === "chain" && isOwner && (
            <OwnerChainTab
              branches={restaurants}
              setBranches={setRestaurants}
              currentBranchId={restaurant.id}
              allBranchOrders={initialAllBranchOrders}
              staff={staff}
              setStaff={setStaff}
              menuChanges={menuChanges}
              setMenuChanges={setMenuChanges}
              notify={notify}
              activeSection={chainSection}
              onSectionChange={setChainSection}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb Navigation Bar */}
      <nav
        className={`no-print fixed inset-x-0 bottom-0 z-40 grid border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden ${
          isOwner ? "grid-cols-5" : "grid-cols-4"
        }`}
      >
        <button
          onClick={() => setTab("sales")}
          className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2.5 text-[11px] font-bold transition ${
            tab === "sales"
              ? "border-orange-500 bg-orange-50/50 text-orange-600"
              : "border-transparent text-slate-500"
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          <span>Sales</span>
        </button>
        <button
          onClick={() => setTab("menu")}
          className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2.5 text-[11px] font-bold transition ${
            tab === "menu"
              ? "border-orange-500 bg-orange-50/50 text-orange-600"
              : "border-transparent text-slate-500"
          }`}
        >
          <Utensils className="h-4 w-4" />
          <span>Menu</span>
        </button>
        <button
          onClick={() => setTab("tables")}
          className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2.5 text-[11px] font-bold transition ${
            tab === "tables"
              ? "border-orange-500 bg-orange-50/50 text-orange-600"
              : "border-transparent text-slate-500"
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>Tables</span>
        </button>
        {isOwner && (
          <button
            onClick={() => setTab("chain")}
            className={`relative flex flex-col items-center justify-center gap-1 border-t-2 py-2.5 text-[11px] font-bold transition ${
              tab === "chain"
                ? "border-orange-500 bg-orange-50/50 text-orange-600"
                : "border-transparent text-slate-500"
            }`}
          >
            <GitBranch className="h-4 w-4" />
            <span>Branches</span>
            {unreadAlerts > 0 && (
              <span className="absolute right-2.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
            )}
          </button>
        )}
        <Link
          href={`/kitchen?restaurantId=${restaurant.id}`}
          className="flex flex-col items-center justify-center gap-1 border-t-2 border-transparent py-2.5 text-[11px] font-bold text-slate-500 transition hover:text-slate-800"
        >
          <ChefHat className="h-4 w-4" />
          <span>Kitchen</span>
        </Link>
      </nav>

      {/* Dedicated Print-Only View */}
      <section className="print-only hidden p-6">
        <div className="print-grid">
          {tablesToPrint.map((t) => {
            const tableUrl = `${origin}/r/${restaurant.slug}/t/${t.token}`;
            return (
              <div
                key={t.id}
                className="print-card flex flex-col items-center rounded-2xl border-2 border-slate-900 bg-white p-6 text-center"
              >
                {restaurant.logo_url && (
                  <img
                    src={restaurant.logo_url}
                    alt={restaurant.name}
                    className="mb-2 h-12 w-12 rounded-xl object-cover"
                  />
                )}
                <p className="text-sm font-bold uppercase tracking-wider text-slate-700">
                  {restaurant.name}
                </p>
                <h2 className="mt-1 text-2xl font-black text-slate-950">
                  {t.label}
                </h2>
                <div className="my-4">
                  <QRCodeSVG value={tableUrl} size={200} level="M" includeMargin />
                </div>
                <p className="text-sm font-extrabold uppercase tracking-widest text-slate-900">
                  Scan to order
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Edit Restaurant Details Modal */}
      <Modal
        open={editRestOpen}
        onClose={() => setEditRestOpen(false)}
        title="Edit Restaurant Details"
        subtitle="Update branch name, contact number, and street address"
        icon={<Store className="h-5 w-5" />}
        accent="orange"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingRest(true);
            try {
              const res = await updateOwnRestaurantAction({
                restaurantId: restaurant.id,
                name: editRestName,
                address: editRestAddress,
                phone: editRestPhone,
              });
              if (!res.ok) {
                notify(res.error || "Failed to update restaurant details");
                return;
              }
              if (res.restaurant) {
                setRestaurant(res.restaurant as Restaurant);
              }
              setEditRestOpen(false);
              notify("Restaurant details updated!");
              router.refresh();
            } finally {
              setSavingRest(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Restaurant Name *
            </label>
            <input
              required
              value={editRestName}
              onChange={(e) => setEditRestName(e.target.value)}
              className="ui-input"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Address
            </label>
            <input
              value={editRestAddress}
              onChange={(e) => setEditRestAddress(e.target.value)}
              placeholder="Street, Area, City"
              className="ui-input"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Phone Number
            </label>
            <input
              value={editRestPhone}
              onChange={(e) => setEditRestPhone(e.target.value)}
              placeholder="+92 300 1234567"
              className="ui-input"
            />
          </div>
          <div className="flex gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={savingRest}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              {savingRest && <Loader2 className="h-4 w-4 animate-spin" />}
              {savingRest ? "Saving..." : "Save Details"}
            </button>
            <button
              type="button"
              onClick={() => setEditRestOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      {receiptOrder && (
        <OrderReceiptModal
          order={receiptOrder}
          restaurant={restaurant}
          ownerName={profile.full_name}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  );
}
