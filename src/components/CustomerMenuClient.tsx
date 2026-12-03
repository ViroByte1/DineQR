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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canOrder = restaurant.is_active && table.is_open;

  const groupedSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const matchCat =
        selectedCategory === "all" || item.category_id === selectedCategory;
      const matchSearch = !q || item.name.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    const catMap = new Map<string, { id: string; name: string; items: MenuItem[] }>();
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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{restaurant.name}</h1>
          <span className="mt-2 inline-block rounded-full bg-red-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-red-700">
            Closed
          </span>
          <p className="mt-3 text-sm text-slate-600">
            This restaurant is currently closed and not accepting QR orders right now.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-900">
      {/* Sticky Restaurant Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {restaurant.logo_url ? (
              <img
                src={restaurant.logo_url}
                alt={restaurant.name}
                className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white">
                <UtensilsCrossed className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                {restaurant.name}
              </h1>
              {restaurant.address && (
                <p className="truncate text-xs text-slate-500">{restaurant.address}</p>
              )}
            </div>
          </div>

          <div className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-center text-white">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-300">
              Your Table
            </div>
            <div className="text-sm font-bold leading-tight">{table.label}</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4">
        {/* Table closed banner */}
        {!table.is_open && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Please ask staff to start your table</p>
              <p className="mt-0.5 text-xs text-amber-800">
                You can browse the menu below. Ordering will unlock as soon as staff opens {table.label}.
              </p>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dishes..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-base outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 sm:text-sm"
          />
        </div>

        {/* Category Pills */}
        <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedCategory("all")}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              selectedCategory === "all"
                ? "bg-orange-500 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                selectedCategory === cat.id
                  ? "bg-orange-500 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Menu Sections */}
        {groupedSections.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No dishes match your search.
          </div>
        ) : (
          <div className="space-y-6">
            {groupedSections.map((section) => (
              <section key={section.id}>
                <h2 className="mb-3 text-base font-bold text-slate-900">
                  {section.name}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {section.items.map((item) => {
                    const qty = cart[item.id]?.quantity || 0;
                    return (
                      <div
                        key={item.id}
                        className="animate-fade-up flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {item.photo_url ? (
                            <img
                              src={item.photo_url}
                              alt={item.name}
                              className="h-20 w-20 shrink-0 rounded-xl border border-slate-100 object-cover"
                            />
                          ) : (
                            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-400">
                              <UtensilsCrossed className="h-6 w-6" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="line-clamp-2 text-sm font-bold text-slate-900">
                              {item.name}
                            </h3>
                            <p className="mt-1 text-sm font-extrabold text-orange-600">
                              {formatPKR(item.price)}
                            </p>
                          </div>
                        </div>

                        {canOrder && (
                          <div className="shrink-0">
                            {qty === 0 ? (
                              <button
                                onClick={() => addItem(item)}
                                className="inline-flex h-9 items-center gap-1 rounded-xl bg-orange-500 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-orange-600 active:scale-95"
                              >
                                <Plus className="h-3.5 w-3.5" /> Add
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 p-1">
                                <button
                                  onClick={() => updateQty(item.id, -1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
                                  aria-label="Decrease quantity"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-[18px] text-center text-xs font-bold text-slate-900">
                                  {qty}
                                </span>
                                <button
                                  onClick={() => updateQty(item.id, 1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500 text-white shadow-2xs hover:bg-orange-600"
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
      </main>

      {/* Floating Cart Bar */}
      {canOrder && cartCount > 0 && (
        <div className="animate-slide-up fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
          <div className="mx-auto max-w-3xl">
            <button
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-slate-900 px-5 py-3.5 text-white shadow-xl shadow-slate-900/25 transition hover:bg-slate-800 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-orange-500 px-2 text-xs font-extrabold">
                  {cartCount}
                </span>
                <span className="text-sm font-semibold">View Cart &amp; Checkout</span>
              </div>
              <span className="text-base font-extrabold">{formatPKR(cartTotal)}</span>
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
                <ShoppingBag className="h-5 w-5 text-orange-500" />
                <h2 className="text-lg font-bold">Your Order ({table.label})</h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {cartEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Your cart is empty.</p>
              ) : (
                cartEntries.map(({ item, quantity, note }) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatPKR(item.price)} × {quantity} ={" "}
                          <span className="font-semibold text-slate-800">
                            {formatPKR(Number(item.price) * quantity)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQty(item.id, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100"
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
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100"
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
                      className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-base outline-none focus:border-orange-400 focus:bg-white sm:py-1.5 sm:text-xs"
                    />
                  </div>
                ))
              )}

              {/* Payment Method */}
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
                <span>{formatPKR(cartTotal)}</span>
              </div>
              <button
                type="button"
                disabled={submitting || cartEntries.length === 0}
                onClick={submitOrder}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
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
