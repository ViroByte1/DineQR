"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChefHat,
  Volume2,
  VolumeX,
  Store,
  CheckCircle2,
  XCircle,
  Clock,
  Flame,
  BellRing,
  Unlock,
  Lock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import UserProfileMenu from "@/components/UserProfileMenu";
import { formatKarachiTime, formatPKR, paymentLabel, timeAgo } from "@/lib/utils";
import type {
  DiningTable,
  Order,
  OrderStatus,
  Profile,
  Restaurant,
} from "@/types/database";

function playBeep(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    const now = ctx.currentTime;
    const tones = [880, 1174.66];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.25, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.26);
    });
  } catch {
    // Ignore audio errors
  }
}

export default function KitchenDisplayClient({
  profile,
  restaurant,
  restaurants,
  initialOrders,
  initialTables,
}: {
  profile: Profile;
  restaurant: Restaurant;
  restaurants: Restaurant[];
  initialOrders: Order[];
  initialTables: DiningTable[];
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [tables, setTables] = useState<DiningTable[]>(initialTables);
  const [filter, setFilter] = useState<"active" | "completed" | "all">("active");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [togglingTableId, setTogglingTableId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(false);

  const refreshOrders = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("orders")
      .select("*, table:tables(label), order_items(*)")
      .eq("restaurant_id", restaurant.id)
      .order("created_at", { ascending: false })
      .limit(80);
    if (data) setOrders(data as Order[]);
  }, [restaurant.id]);

  const refreshTables = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("tables")
      .select("*")
      .eq("restaurant_id", restaurant.id)
      .eq("is_active", true)
      .order("label");
    if (data) setTables(data as DiningTable[]);
  }, [restaurant.id]);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`kitchen-${restaurant.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" && soundEnabledRef.current) {
            playBeep(audioCtxRef.current);
          }
          setTimeout(() => {
            refreshOrders();
          }, 250);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tables",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        () => {
          refreshTables();
        }
      )
      .subscribe();

    const clockInterval = setInterval(() => setTick((t) => t + 1), 30000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(clockInterval);
    };
  }, [restaurant.id, refreshOrders, refreshTables]);

  function enableSound() {
    if (!audioCtxRef.current && typeof window !== "undefined") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume();
    }
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEnabledRef.current = next;
    if (next) {
      playBeep(audioCtxRef.current);
    }
  }

  async function updateOrderStatus(orderId: string, status: OrderStatus) {
    setUpdatingOrderId(orderId);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update({ status })
        .eq("id", orderId);

      if (!error) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status } : o))
        );
      }
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function toggleTableOpen(table: DiningTable) {
    setTogglingTableId(table.id);
    try {
      const supabase = createClient();
      const nextOpen = !table.is_open;
      const { error } = await supabase
        .from("tables")
        .update({ is_open: nextOpen })
        .eq("id", table.id);

      if (!error) {
        setTables((prev) =>
          prev.map((t) => (t.id === table.id ? { ...t, is_open: nextOpen } : t))
        );
      }
    } finally {
      setTogglingTableId(null);
    }
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const visibleOrders = orders.filter((o) => {
    if (filter === "active") {
      return ["new", "preparing", "ready"].includes(o.status);
    }
    if (filter === "completed") {
      return ["completed", "rejected", "cancelled"].includes(o.status);
    }
    return true;
  });

  const activeCount = orders.filter((o) =>
    ["new", "preparing", "ready"].includes(o.status)
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {restaurant.logo_url ? (
              <img
                src={restaurant.logo_url}
                alt={restaurant.name}
                className="h-10 w-10 shrink-0 rounded-xl border border-white/15 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20">
                <ChefHat className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base font-extrabold sm:text-lg">
                  {restaurant.name}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  LIVE
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Kitchen Display • {activeCount} active order
                {activeCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {restaurants.length > 1 && (
              <select
                value={restaurant.id}
                onChange={(e) =>
                  router.push(`/kitchen?restaurantId=${e.target.value}`)
                }
                aria-label="Switch Restaurant Branch"
                className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-base font-bold text-white outline-none focus:border-orange-500 sm:flex-none sm:text-xs"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={enableSound}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:flex-none ${
                soundEnabled
                  ? "bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/20"
                  : "border border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-4 w-4" /> Sound On
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4" /> Enable Sound
                </>
              )}
            </button>

            <Link
              href={`/owner?restaurantId=${restaurant.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            >
              <Store className="h-4 w-4 text-orange-400" /> Owner
            </Link>

            <UserProfileMenu
              profile={profile}
              restaurant={restaurant}
              dark
              onSignOut={handleLogout}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5">
        <section className="animate-fade-up mb-6 rounded-2xl border border-white/10 bg-slate-900/80 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Table Sessions (Open to accept orders, Close after payment)
              </h2>
              <p className="text-xs text-slate-400">
                Tap a table to open or close it immediately.
              </p>
            </div>
          </div>

          {tables.length === 0 ? (
            <p className="text-xs text-slate-400">
              No active tables configured. Add tables in Owner Dashboard.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {tables.map((t) => (
                <button
                  key={t.id}
                  disabled={togglingTableId === t.id}
                  onClick={() => toggleTableOpen(t)}
                  className={`inline-flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 sm:justify-start sm:px-3.5 ${
                    t.is_open
                      ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                      : "border-white/10 bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {t.is_open ? (
                    <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>{t.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] uppercase ${
                      t.is_open
                        ? "bg-emerald-500 text-slate-950"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {t.is_open ? "Open" : "Closed"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="no-scrollbar flex w-full gap-2 overflow-x-auto pb-1 sm:w-auto">
            {(
              [
                { id: "active", label: `Active (${activeCount})` },
                { id: "completed", label: "Completed / Closed" },
                { id: "all", label: "All Orders" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:py-2 ${
                  filter === tab.id
                    ? "bg-orange-500 text-white shadow-sm shadow-orange-500/25"
                    : "border border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visibleOrders.length === 0 ? (
          <div className="animate-fade-up rounded-2xl border border-white/10 bg-slate-900 p-12 text-center text-sm text-slate-400">
            No orders in this view yet. Incoming QR orders will appear here automatically.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleOrders.map((order) => {
              const borderClass =
                order.status === "new"
                  ? "border-t-amber-400 animate-new-order"
                  : order.status === "preparing"
                  ? "border-t-blue-500"
                  : order.status === "ready"
                  ? "border-t-emerald-500"
                  : "border-t-slate-600";

              const badgeClass =
                order.status === "new"
                  ? "bg-amber-400/20 text-amber-300"
                  : order.status === "preparing"
                  ? "bg-blue-500/20 text-blue-300"
                  : order.status === "ready"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : order.status === "completed"
                  ? "bg-slate-700 text-slate-300"
                  : "bg-red-500/20 text-red-300";

              return (
                <article
                  key={order.id}
                  className={`animate-fade-up flex flex-col justify-between rounded-2xl border border-white/10 border-t-4 ${borderClass} bg-slate-900 p-5 shadow-lg transition hover:border-white/20`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-3xl font-black tracking-tight text-white">
                          {order.table?.label || "Table"}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="font-mono font-semibold text-slate-200">
                            {order.order_number}
                          </span>
                          <span>•</span>
                          <span>{formatKarachiTime(order.created_at)}</span>
                          <span>({timeAgo(order.created_at)})</span>
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase ${badgeClass}`}
                      >
                        {order.status}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2 text-xs">
                      <span className="text-slate-400">
                        Payment:{" "}
                        <strong className="text-slate-100">
                          {paymentLabel(order.payment_method)}
                        </strong>
                        {order.payment_status === "demo_paid" && " (Demo)"}
                      </span>
                      <span className="font-bold text-orange-400">
                        {formatPKR(order.total)}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                      {(order.order_items || []).map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl bg-white/5 px-3 py-2"
                        >
                          <div className="flex items-center justify-between text-sm font-bold text-white">
                            <span>
                              <span className="mr-1.5 text-orange-400">
                                {item.quantity}×
                              </span>
                              {item.name_snapshot}
                            </span>
                          </div>
                          {item.note && (
                            <p className="mt-1 text-xs font-medium text-amber-300">
                              Note: {item.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {order.status === "new" && (
                      <>
                        <button
                          disabled={updatingOrderId === order.id}
                          onClick={() => updateOrderStatus(order.id, "preparing")}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 disabled:opacity-50"
                        >
                          <Flame className="h-4 w-4" /> Start Preparing
                        </button>
                        <button
                          disabled={updatingOrderId === order.id}
                          onClick={() => updateOrderStatus(order.id, "rejected")}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2.5 text-xs font-bold text-red-300 transition hover:bg-red-500/25 disabled:opacity-50"
                        >
                          <XCircle className="h-4 w-4" /> Reject
                        </button>
                      </>
                    )}

                    {order.status === "preparing" && (
                      <button
                        disabled={updatingOrderId === order.id}
                        onClick={() => updateOrderStatus(order.id, "ready")}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <BellRing className="h-4 w-4" /> Mark Ready
                      </button>
                    )}

                    {order.status === "ready" && (
                      <button
                        disabled={updatingOrderId === order.id}
                        onClick={() => updateOrderStatus(order.id, "completed")}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-slate-200 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Mark Completed
                      </button>
                    )}

                    {["completed", "rejected", "cancelled"].includes(order.status) && (
                      <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800/70 py-2 text-xs font-semibold text-slate-400">
                        <Clock className="h-3.5 w-3.5" /> Archived ({order.status})
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
