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
  Upload,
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
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { updateOwnRestaurantAction } from "@/app/actions/profile";
import UserProfileMenu from "@/components/UserProfileMenu";
import BranchSwitcher from "@/components/BranchSwitcher";
import OrderReceiptModal, {
  type ReceiptOrderData,
} from "@/components/OrderReceiptModal";
import {
  formatKarachiDateTime,
  formatPKR,
  getKarachiDayStartIso,
  paymentLabel,
} from "@/lib/utils";
import type {
  Category,
  DiningTable,
  MenuItem,
  Order,
  Profile,
  Restaurant,
} from "@/types/database";

type TabId = "sales" | "menu" | "tables";

export default function OwnerDashboardClient({
  profile,
  restaurant: initialRestaurant,
  restaurants,
  initialCategories,
  initialItems,
  initialTables,
  initialOrders,
}: {
  profile: Profile;
  restaurant: Restaurant;
  restaurants: Restaurant[];
  initialCategories: Category[];
  initialItems: MenuItem[];
  initialTables: DiningTable[];
  initialOrders: Order[];
}) {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<Restaurant>(initialRestaurant);
  const [tab, setTab] = useState<TabId>("sales");
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [items, setItems] = useState<MenuItem[]>(initialItems);
  const [tables, setTables] = useState<DiningTable[]>(initialTables);
  const [orders, setOrders] = useState<Order[]>(initialOrders);

  const [origin, setOrigin] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<"all" | string>("all");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<ReceiptOrderData | null>(null);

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
  const [editRestName, setEditRestName] = useState(initialRestaurant.name);
  const [editRestAddress, setEditRestAddress] = useState(
    initialRestaurant.address || ""
  );
  const [editRestPhone, setEditRestPhone] = useState(
    initialRestaurant.phone || ""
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
  }, [restaurant.id]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  async function handleLogoUpload(file: File | null) {
    if (!file) return;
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

      setRestaurant((prev) => ({ ...prev, logo_url: publicUrl }));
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
    };
  }, [orders]);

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
    if (!catName.trim()) return;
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
    if (!itemName.trim() || !itemPrice) return;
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
        notify("Menu item updated (Super Admin notified).");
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
    if (!newTableLabel.trim()) return;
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

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100/70 text-slate-900">
      {/* Top Header */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <BranchSwitcher
            current={restaurant}
            restaurants={restaurants}
            subtitle="Owner Portal"
            onSelect={(id) => router.push(`/owner?restaurantId=${id}`)}
          />

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={`/kitchen?restaurantId=${restaurant.id}`}
              className="hidden h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 md:inline-flex"
            >
              <ChefHat className="h-4 w-4 text-slate-500" />
              <span>Kitchen Display</span>
            </Link>
            <UserProfileMenu
              profile={profile}
              restaurant={restaurant}
              onSignOut={handleLogout}
            />
          </div>
        </div>

        {/* Desktop Navigation Tabs (Mobile uses bottom thumb bar) */}
        <div className="no-scrollbar mx-auto hidden max-w-6xl gap-2 overflow-x-auto px-4 pb-3 md:flex">
          {[
            { id: "sales", label: "Today's Sales & Orders", icon: <TrendingUp className="h-4 w-4" /> },
            { id: "menu", label: "Menu & Categories", icon: <Utensils className="h-4 w-4" /> },
            { id: "tables", label: "Tables & QR Printing", icon: <QrCode className="h-4 w-4" /> },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as TabId)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/25"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {toast && (
        <div className="no-print animate-slide-up fixed bottom-20 left-4 right-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-xl md:bottom-5 md:left-auto md:right-5 md:text-left">
          {toast}
        </div>
      )}

      {/* Main Screen Content */}
      <main className="no-print mx-auto max-w-6xl space-y-6 px-4 py-5 pb-24 md:py-6 md:pb-8">
        {/* Restaurant Profile & Quick Actions Banner */}
        <section className="animate-fade-up flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex items-center gap-4">
            <label
              className="group relative cursor-pointer"
              title="Click to upload/change restaurant logo"
            >
              {restaurant.logo_url ? (
                <img
                  src={restaurant.logo_url}
                  alt={restaurant.name}
                  className="h-14 w-14 rounded-2xl border border-slate-200 object-cover transition group-hover:opacity-80"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-dashed border-orange-300 bg-orange-50 text-orange-600 transition group-hover:bg-orange-100">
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
              <span className="absolute -bottom-1 -right-1 rounded-full bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
                {uploadingLogo ? "..." : "Edit"}
              </span>
            </label>

            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {restaurant.name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {restaurant.address || "No address added"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {restaurant.phone || "No phone added"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditRestName(restaurant.name);
                setEditRestAddress(restaurant.address || "");
                setEditRestPhone(restaurant.phone || "");
                setEditRestOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" /> Edit Details
            </button>
            {sampleTable && (
              <Link
                href={`/r/${restaurant.slug}/t/${sampleTable.token}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-700 transition hover:bg-orange-100"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview Customer Menu
              </Link>
            )}
          </div>
        </section>

        {/* TAB 1: SALES & ORDERS */}
        {tab === "sales" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">
                    Today&apos;s Orders (PKT)
                  </p>
                  <ShoppingBag className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-2 text-2xl font-extrabold">{todayStats.count}</p>
              </div>

              <div className="animate-fade-up rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-orange-700">
                    Today&apos;s Sales
                  </p>
                  <Wallet className="h-4 w-4 text-orange-500" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-orange-600">
                  {formatPKR(todayStats.totalAmount)}
                </p>
              </div>

              <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">Cash</p>
                  <Banknote className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="mt-2 text-xl font-bold">
                  {formatPKR(todayStats.byPayment.cash)}
                </p>
              </div>

              <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">JazzCash</p>
                  <Smartphone className="h-4 w-4 text-rose-500" />
                </div>
                <p className="mt-2 text-xl font-bold">
                  {formatPKR(todayStats.byPayment.jazzcash)}
                </p>
              </div>

              <div className="animate-fade-up col-span-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md sm:col-span-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">Easypaisa</p>
                  <Smartphone className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-xl font-bold">
                  {formatPKR(todayStats.byPayment.easypaisa)}
                </p>
              </div>
            </div>

            <div className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <Receipt className="h-4 w-4 text-orange-500" /> Recent Orders
                </h2>
                <span className="text-xs text-slate-500">
                  Asia/Karachi day • Cancelled orders excluded from totals
                </span>
              </div>

              {/* Mobile Orders List */}
              <div className="space-y-3 md:hidden">
                {orders.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="font-semibold text-slate-700">
                      No orders received yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Open a table on Kitchen Display, then scan a Table QR from the Tables tab.
                    </p>
                  </div>
                ) : (
                  orders.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-extrabold">
                              {o.order_number}
                            </span>
                            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                              {o.table?.label || "-"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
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

                      <p className="mt-2 text-xs text-slate-700">
                        {(o.order_items || [])
                          .map((i) => `${i.quantity}× ${i.name_snapshot}`)
                          .join(", ")}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                        <span className="text-sm font-extrabold text-slate-900">
                          {formatPKR(o.total)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openOrderReceipt(o)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            <Receipt className="h-3.5 w-3.5" /> Receipt
                          </button>
                          {!["cancelled", "rejected", "completed"].includes(
                            o.status
                          ) && (
                            <button
                              onClick={() => handleCancelOrder(o.id)}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                            >
                              Cancel Order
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
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-3">Order</th>
                      <th className="py-2.5 pr-3">Table</th>
                      <th className="py-2.5 pr-3">Items</th>
                      <th className="py-2.5 pr-3">Payment</th>
                      <th className="py-2.5 pr-3">Total</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center">
                          <div className="mx-auto max-w-sm space-y-2">
                            <p className="font-semibold text-slate-700">
                              No orders received yet
                            </p>
                            <p className="text-xs text-slate-500">
                              Open a table on the Kitchen Display, then scan a Table QR from the Tables tab to place a live test order.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      orders.map((o) => (
                        <tr key={o.id} className="transition hover:bg-slate-50/70">
                          <td className="py-3 pr-3">
                            <div className="font-mono font-bold">{o.order_number}</div>
                            <div className="text-xs text-slate-400">
                              {formatKarachiDateTime(o.created_at)}
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-semibold">
                            {o.table?.label || "-"}
                          </td>
                          <td className="py-3 pr-3 text-xs text-slate-600">
                            {(o.order_items || [])
                              .map((i) => `${i.quantity}× ${i.name_snapshot}`)
                              .join(", ")}
                          </td>
                          <td className="py-3 pr-3 text-xs font-medium">
                            {paymentLabel(o.payment_method)}
                          </td>
                          <td className="py-3 pr-3 font-bold">
                            {formatPKR(o.total)}
                          </td>
                          <td className="py-3 pr-3">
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
                          <td className="py-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openOrderReceipt(o)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                              >
                                <Receipt className="h-3.5 w-3.5" /> Receipt
                              </button>
                              {!["cancelled", "rejected", "completed"].includes(
                                o.status
                              ) && (
                                <button
                                  onClick={() => handleCancelOrder(o.id)}
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100"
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
          <div className="animate-fade-up grid gap-6 lg:grid-cols-3">
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 text-base font-bold">Categories</h2>
                <form onSubmit={handleAddCategory} className="mb-4 flex gap-2">
                  <input
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Category name"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus:border-orange-500 sm:text-sm"
                    required
                  />
                  <input
                    type="number"
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    placeholder="#"
                    className="w-16 rounded-xl border border-slate-300 px-2.5 py-2 text-base outline-none focus:border-orange-500 sm:text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </form>

                <div className="space-y-2">
                  {categories.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-sm"
                    >
                      <span className="font-semibold">
                        {c.name}{" "}
                        <span className="text-xs text-slate-400">
                          (#{c.sort_order})
                        </span>
                      </span>
                      <button
                        onClick={() => handleDeleteCategory(c.id)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 text-base font-bold">
                  {editingItemId ? "Edit Menu Item" : "Add Menu Item"}
                </h2>
                <form onSubmit={handleSaveItem} className="space-y-3">
                  <input
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Dish name (e.g. Chicken Karahi)"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus:border-orange-500 sm:text-sm"
                    required
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={itemPrice}
                      onChange={(e) => setItemPrice(e.target.value)}
                      placeholder="Price (Rs.)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus:border-orange-500 sm:text-sm"
                      required
                    />
                    <select
                      value={itemCatId}
                      onChange={(e) => setItemCatId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base outline-none focus:border-orange-500 sm:text-sm"
                    >
                      <option value="">No category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                      <Upload className="h-3.5 w-3.5" /> Food Photo (optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        setItemPhotoFile(e.target.files?.[0] || null)
                      }
                      className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-1.5 file:font-semibold file:text-orange-700"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={itemAvailable}
                      onChange={(e) => setItemAvailable(e.target.checked)}
                      className="h-4 w-4 accent-orange-500"
                    />
                    Available on Menu
                  </label>

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={savingItem}
                      className="flex-1 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
                    >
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
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2">
              <h2 className="mb-4 text-base font-bold">
                Menu Items ({items.length})
              </h2>

              {/* Mobile Menu Item Cards */}
              <div className="space-y-3 md:hidden">
                {items.map((item) => {
                  const catName =
                    categories.find((c) => c.id === item.category_id)?.name ||
                    "Uncategorized";
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div className="flex items-center gap-3">
                        {item.photo_url ? (
                          <img
                            src={item.photo_url}
                            alt={item.name}
                            className="h-14 w-14 shrink-0 rounded-xl object-cover"
                          />
                        ) : (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-slate-400">
                            <Utensils className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{item.name}</p>
                          <p className="text-xs text-slate-500">{catName}</p>
                          <p className="mt-0.5 text-sm font-extrabold text-orange-600">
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700"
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
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2 pr-3">Dish</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Price</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const catName =
                        categories.find((c) => c.id === item.category_id)?.name ||
                        "-";
                      return (
                        <tr key={item.id} className="transition hover:bg-slate-50/70">
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2.5">
                              {item.photo_url ? (
                                <img
                                  src={item.photo_url}
                                  alt={item.name}
                                  className="h-10 w-10 rounded-lg object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                  <Utensils className="h-4 w-4" />
                                </div>
                              )}
                              <span className="font-bold">{item.name}</span>
                            </div>
                          </td>
                          <td className="py-3 pr-3 text-xs text-slate-600">
                            {catName}
                          </td>
                          <td className="py-3 pr-3 font-bold">
                            {formatPKR(item.price)}
                          </td>
                          <td className="py-3 pr-3">
                            <button
                              onClick={() => toggleAvailability(item)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                item.is_available
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {item.is_available ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" /> Yes
                                </>
                              ) : (
                                <>
                                  <XCircle className="h-3 w-3" /> No
                                </>
                              )}
                            </button>
                          </td>
                          <td className="py-3">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => startEditItem(item)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Edit"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteItem(item.id)}
                                className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <form
                onSubmit={handleAddTable}
                className="flex w-full flex-col gap-2 sm:flex-1 sm:flex-row sm:items-center"
              >
                <input
                  value={newTableLabel}
                  onChange={(e) => setNewTableLabel(e.target.value)}
                  placeholder="Table name/number (e.g. Table 6, VIP 1)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base outline-none focus:border-orange-500 sm:flex-1 sm:text-sm"
                  required
                />
                <button
                  type="submit"
                  disabled={addingTable}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 sm:w-auto sm:py-2"
                >
                  <Plus className="h-4 w-4" /> Add Table
                </button>
              </form>

              <button
                onClick={handlePrintAll}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 sm:w-auto sm:py-2"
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
                    className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                      {restaurant.name}
                    </p>
                    <h3 className="mt-0.5 text-xl font-extrabold">{t.label}</h3>

                    <div className="my-4 rounded-2xl border border-slate-200 bg-white p-3">
                      <QRCodeCanvas
                        id={`qr-canvas-${t.id}`}
                        value={tableUrl}
                        size={180}
                        level="M"
                        includeMargin
                      />
                    </div>

                    <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Scan to order
                    </p>

                    <div className="grid w-full grid-cols-2 gap-2">
                      <button
                        onClick={() => downloadTableQrPng(t)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" /> PNG
                      </button>
                      <button
                        onClick={() => handlePrintOne(t.id)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print
                      </button>
                      <Link
                        href={`/r/${restaurant.slug}/t/${t.token}`}
                        target="_blank"
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700 hover:bg-orange-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open
                      </Link>
                      <button
                        onClick={() => handleDeleteTable(t.id)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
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
      </main>

      {/* Mobile Bottom Thumb Navigation Bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden">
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
          <span>Tables/QR</span>
        </button>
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
      {editRestOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="animate-scale-in w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Edit Restaurant Details</h2>
              <button
                type="button"
                onClick={() => setEditRestOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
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
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Restaurant Name
                </label>
                <input
                  required
                  value={editRestName}
                  onChange={(e) => setEditRestName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Address
                </label>
                <input
                  value={editRestAddress}
                  onChange={(e) => setEditRestAddress(e.target.value)}
                  placeholder="Street, Area, City"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Phone Number
                </label>
                <input
                  value={editRestPhone}
                  onChange={(e) => setEditRestPhone(e.target.value)}
                  placeholder="+92 300 1234567"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>
              <div className="flex gap-2 pt-2">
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
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
