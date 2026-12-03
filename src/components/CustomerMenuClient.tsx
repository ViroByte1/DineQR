"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  X,
  UtensilsCrossed,
  Clock,
  Store,
  Loader2,
  CheckCircle2,
  Search,
  MapPin,
  Phone,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatPKR } from "@/lib/utils";
import type { Category, MenuItem, PaymentMethod } from "@/types/database";

interface CustomerMenuData {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    address: string | null;
    phone: string | null;
    is_active: boolean;
  };
  table: {
    id: string;
    label: string;
    is_open: boolean;
  };
  categories: Category[];
  items: MenuItem[];
}

interface CartEntry {
  item: MenuItem;
  quantity: number;
  note: string;
}

export default function CustomerMenuClient({
  data,
  restaurantSlug,
  tableToken,
}: {
  data: CustomerMenuData;
  restaurantSlug: string;
  tableToken: string;
}) {
  const router = useRouter();
  const { restaurant, table, categories, items } = data;

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [submitting, setSubmitting] = useState(false);
  const [refreshingTable, setRefreshingTable] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canOrder = restaurant.is_active && table.is_open;

  const categoryCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((item) => {
      if (item.category_id) {
        counts.set(item.category_id, (counts.get(item.category_id) || 0) + 1);
      }
    });
    return counts;
  }, [items]);

  const groupedSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const matchCat =
        selectedCategory === "all" || item.category_id === selectedCategory;
      const matchSearch = !q || item.name.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    const catMap = new Map<
      string,
      { id: string; name: string; items: MenuItem[] }
    >();
    categories.forEach((c) => {
      catMap.set(c.id, { id: c.id, name: c.name, items: [] });
    });

    const uncategorized: MenuItem[] = [];
    filtered.forEach((item) => {
      if (item.category_id && catMap.has(item.category_id)) {
        catMap.get(item.category_id)!.items.push(item);
      } else {
        uncategorized.push(item);
      }
    });

    const result = Array.from(catMap.values()).filter((g) => g.items.length > 0);
    if (uncategorized.length > 0) {
      result.push({ id: "other", name: "Other Items", items: uncategorized });
    }
    return result;
  }, [categories, items, selectedCategory, search]);

  const cartEntries = Object.values(cart);
  const cartCount = cartEntries.reduce((sum, e) => sum + e.quantity, 0);
  const cartTotal = cartEntries.reduce(
    (sum, e) => sum + Number(e.item.price) * e.quantity,
    0
  );

  function addItem(item: MenuItem) {
    if (!canOrder) return;
    setCart((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: {
          item,
          quantity: existing ? existing.quantity + 1 : 1,
          note: existing?.note ?? "",
        },
      };
    });
  }

  function updateQty(itemId: string, delta: number) {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        const clone = { ...prev };
        delete clone[itemId];
        return clone;
      }
      return {
        ...prev,
        [itemId]: { ...existing, quantity: nextQty },
      };
    });
  }

  function updateNote(itemId: string, note: string) {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      return {
        ...prev,
        [itemId]: { ...existing, note },
      };
    });
  }

  function handleCheckTable() {
    setRefreshingTable(true);
    router.refresh();
    setTimeout(() => setRefreshingTable(false), 800);
  }

  async function submitOrder() {
    if (!canOrder || cartEntries.length === 0 || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const supabase = createClient();
      const payload = cartEntries.map((entry) => ({
        menu_item_id: entry.item.id,
        quantity: entry.quantity,
        note: entry.note.trim(),
      }));

      const { data: result, error } = await supabase.rpc("place_customer_order", {
        p_slug: restaurantSlug,
        p_table_token: tableToken,
        p_payment_method: paymentMethod,
        p_items: payload,
      });

      if (error) {
        setErrorMsg(error.message);
        setSubmitting(false);
        return;
      }

      if (!result || !result.order_id) {
        setErrorMsg("Unable to place order. Please try again.");
        setSubmitting(false);
        return;
      }

      router.push(
        `/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(
          tableToken
        )}/order/${result.order_id}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to place order");
      setSubmitting(false);
    }
  }

  // Restaurant closed screen
  if (!restaurant.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
        <div className="animate-scale-in max-w-md rounded-3xl border border-white/10 bg-slate-900 p-8 text-center shadow-2xl">
          {restaurant.logo_url ? (
            <img
              src={restaurant.logo_url}
              alt={restaurant.name}
              className="mx-auto mb-4 h-16 w-16 rounded-2xl border border-white/15 object-cover"
            />
          ) : (
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
              <Store className="h-8 w-8" />
            </div>
          )}
          <h1 className="text-2xl font-extrabold">{restaurant.name}</h1>
          <span className="mt-2.5 inline-block rounded-full bg-red-500/20 px-3.5 py-1 text-xs font-bold uppercase tracking-wide text-red-300">
            Closed
          </span>
          <p className="mt-3 text-sm text-slate-400">
            This restaurant is currently closed and not accepting QR orders right now.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-100 via-slate-50 to-slate-100 pb-28 text-slate-900">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {restaurant.logo_url ? (
              <img
                src={restaurant.logo_url}
                alt={restaurant.name}
                className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm">
                <UtensilsCrossed className="h-4 w-4" />
              </div>
            )}
            <span className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
              {restaurant.name}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white shadow-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  table.is_open ? "animate-pulse bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {table.label}
            </span>

            {canOrder && cartCount > 0 && (
              <button
                onClick={() => setCartOpen(true)}
                className="hidden items-center gap-1.5 rounded-full bg-orange-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600 sm:inline-flex"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>
                  {cartCount} • {formatPKR(cartTotal)}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4 sm:pt-6">
        {/* Restaurant Culinary Hero Card */}
        <section className="animate-fade-up relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950 p-5 text-white shadow-xl sm:p-7">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-orange-500/20 blur-2xl" />

          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {restaurant.logo_url ? (
                <img
                  src={restaurant.logo_url}
                  alt={restaurant.name}
                  className="h-16 w-16 shrink-0 rounded-2xl border-2 border-white/20 object-cover shadow-lg sm:h-20 sm:w-20"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg sm:h-20 sm:w-20">
                  <UtensilsCrossed className="h-8 w-8" />
                </div>
              )}

              <div className="min-w-0">
                <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-orange-200">
                  <Sparkles className="h-3 w-3 text-orange-400" />
                  Digital Table Menu
                </div>
                <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">
                  {restaurant.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  {restaurant.address && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-orange-400" />
                      {restaurant.address}
                    </span>
                  )}
                  {restaurant.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-orange-400" />
                      {restaurant.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 backdrop-blur sm:flex-col sm:items-end sm:text-right">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  Seated At
                </div>
                <div className="text-lg font-black leading-tight text-white">
                  {table.label}
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  table.is_open
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-200"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    table.is_open ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {table.is_open ? "Ordering Open" : "Waiting for Staff"}
              </span>
            </div>
          </div>
        </section>

        {/* Table closed banner */}
        {!table.is_open && (
          <div className="animate-fade-up mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-orange-50 p-4 text-amber-950 shadow-xs sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-200/70 text-amber-800">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold">
                  Please ask staff to start your table
                </p>
                <p className="mt-0.5 text-xs text-amber-900/80">
                  Browse the menu below—ordering unlocks as soon as staff opens {table.label}.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCheckTable}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingTable ? "animate-spin" : ""}`}
              />
              Check Table Status
            </button>
          </div>
        )}

        {/* Search & Category Filter Bar */}
        <div className="mb-6 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, karahi, drinks..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-base shadow-2xs outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 sm:text-sm"
            />
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedCategory("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                selectedCategory === "all"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              All ({items.length})
            </button>
            {categories.map((cat) => {
              const count = categoryCountMap.get(cat.id) || 0;
              if (count === 0) return null;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                    selectedCategory === cat.id
                      ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/25"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Menu Sections */}
        {groupedSections.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-2xs">
            <UtensilsCrossed className="mx-auto mb-3 h-8 w-8 text-slate-300" />
            <p className="font-bold text-slate-700">No dishes found</p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing your search or selecting another category.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedSections.map((section) => (
              <section key={section.id}>
                <div className="mb-3 flex items-center gap-2.5">
                  <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
                    {section.name}
                  </h2>
                  <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                    {section.items.length}
                  </span>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  {section.items.map((item) => {
                    const qty = cart[item.id]?.quantity || 0;
                    return (
                      <div
                        key={item.id}
                        className="animate-fade-up group flex items-center justify-between gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          {item.photo_url ? (
                            <img
                              src={item.photo_url}
                              alt={item.name}
                              className="h-24 w-24 shrink-0 rounded-2xl border border-slate-100 object-cover transition duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-100 via-amber-50 to-orange-50 text-orange-500">
                              <UtensilsCrossed className="h-7 w-7" />
                            </div>
                          )}

                          <div className="min-w-0">
                            <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              {section.name}
                            </span>
                            <h3 className="mt-1 line-clamp-2 text-sm font-extrabold text-slate-900 sm:text-base">
                              {item.name}
                            </h3>
                            <p className="mt-1 text-base font-black text-orange-600">
                              {formatPKR(item.price)}
                            </p>
                          </div>
                        </div>

                        {canOrder && (
                          <div className="shrink-0">
                            {qty === 0 ? (
                              <button
                                onClick={() => addItem(item)}
                                className="inline-flex h-10 items-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 text-xs font-bold text-white shadow-sm shadow-orange-500/20 transition hover:brightness-105 active:scale-95"
                              >
                                <Plus className="h-3.5 w-3.5" /> Add
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 p-1">
                                <button
                                  onClick={() => updateQty(item.id, -1)}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
                                  aria-label="Decrease quantity"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-[20px] text-center text-xs font-extrabold text-slate-900">
                                  {qty}
                                </span>
                                <button
                                  onClick={() => updateQty(item.id, 1)}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500 text-white shadow-2xs hover:bg-orange-600"
                                  aria-label="Increase quantity"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        <footer className="mt-12 text-center text-xs text-slate-400">
          Powered by <span className="font-bold text-slate-500">DineQR</span> • Table Ordering
        </footer>
      </main>

      {/* Floating Cart Bar */}
      {canOrder && cartCount > 0 && (
        <div className="animate-slide-up fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
          <div className="mx-auto max-w-4xl">
            <button
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3.5 text-white shadow-2xl shadow-slate-900/30 transition hover:brightness-110 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-orange-500 px-2 text-xs font-extrabold">
                  {cartCount}
                </span>
                <span className="text-sm font-bold">View Cart &amp; Checkout</span>
              </div>
              <span className="text-base font-extrabold text-orange-300">
                {formatPKR(cartTotal)}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Cart Drawer / Modal */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="animate-slide-up flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold">Your Order</h2>
                  <p className="text-xs text-slate-500">
                    {restaurant.name} • {table.label}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {cartEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Your cart is empty.
                </p>
              ) : (
                cartEntries.map(({ item, quantity, note }) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatPKR(item.price)} × {quantity} ={" "}
                          <span className="font-bold text-slate-800">
                            {formatPKR(Number(item.price) * quantity)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQty(item.id, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100"
                        >
                          {quantity === 1 ? (
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          ) : (
                            <Minus className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <span className="min-w-[20px] text-center text-xs font-bold">
                          {quantity}
                        </span>
                        <button
                          onClick={() => updateQty(item.id, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={note}
                      onChange={(e) => updateNote(item.id, e.target.value)}
                      placeholder="Optional note (e.g. less spicy, no onions)"
                      maxLength={200}
                      className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-orange-400 sm:py-1.5 sm:text-xs"
                    />
                  </div>
                ))
              )}

              {cartEntries.length > 0 && (
                <div className="pt-2">
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: "cash", title: "Cash", sub: "Pay staff" },
                        { id: "jazzcash", title: "JazzCash", sub: "Demo payment" },
                        { id: "easypaisa", title: "Easypaisa", sub: "Demo payment" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`rounded-xl border p-3 text-left transition ${
                          paymentMethod === opt.id
                            ? "border-orange-500 bg-orange-50 ring-2 ring-orange-500/20"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-900">
                            {opt.title}
                          </span>
                          {paymentMethod === opt.id && (
                            <CheckCircle2 className="h-4 w-4 text-orange-500" />
                          )}
                        </div>
                        <span
                          className={`mt-0.5 inline-block text-[11px] font-medium ${
                            opt.id === "cash" ? "text-slate-500" : "text-orange-700"
                          }`}
                        >
                          {opt.sub}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 px-5 py-4">
              <div className="mb-3 flex items-center justify-between text-base font-extrabold">
                <span>Total</span>
                <span className="text-lg text-orange-600">{formatPKR(cartTotal)}</span>
              </div>
              <button
                type="button"
                disabled={submitting || cartEntries.length === 0}
                onClick={submitOrder}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Sending to Kitchen..." : "Place Order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
