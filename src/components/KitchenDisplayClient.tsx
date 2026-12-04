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
  Play,
  Receipt,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import UserProfileMenu from "@/components/UserProfileMenu";
import BranchSwitcher from "@/components/BranchSwitcher";
import OrderReceiptModal, {
  type ReceiptOrderData,
} from "@/components/OrderReceiptModal";
import { formatKarachiTime, formatPKR, paymentLabel, timeAgo } from "@/lib/utils";
import type {
  DiningTable,
  Order,
  OrderStatus,
  Profile,
  Restaurant,
} from "@/types/database";

type SoundStyle = "bell" | "urgent" | "voice";

function playTone(
  ctx: AudioContext,
  freq: number,
  startAt: number,
  duration: number,
  volume: number,
  type: OscillatorType = "triangle"
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(0.001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

function playKitchenAlert(
  ctx: AudioContext | null,
  style: SoundStyle,
  tableLabel?: string
) {
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    const now = ctx.currentTime;

    if (style === "urgent") {
      // Loud 2-round rapid triple kitchen chime
      const seq = [987.77, 1318.51, 1567.98];
      [0, 0.52].forEach((offset) => {
        seq.forEach((freq, i) => {
          playTone(ctx, freq, now + offset + i * 0.13, 0.22, 0.42, "square");
        });
      });
      return;
    }

    // "bell" and "voice": rich resonant double service-bell chime
    const notes = [
      { freq: 1046.5, at: 0, dur: 0.45 },
      { freq: 1318.51, at: 0.14, dur: 0.48 },
      { freq: 1567.98, at: 0.28, dur: 0.65 },
      { freq: 2093.0, at: 0.28, dur: 0.55 },
      // Second attention ring
      { freq: 1567.98, at: 0.68, dur: 0.7 },
      { freq: 2093.0, at: 0.68, dur: 0.65 },
    ];
    notes.forEach((n) => {
      playTone(ctx, n.freq, now + n.at, n.dur, 0.36, "triangle");
      playTone(ctx, n.freq * 2, now + n.at, n.dur * 0.6, 0.12, "sine");
    });

    if (
      style === "voice" &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
          const msg = new SpeechSynthesisUtterance(
            tableLabel
              ? `New order for ${tableLabel}`
              : "New kitchen order received"
          );
          msg.rate = 1.0;
          msg.pitch = 1.05;
          msg.volume = 1;
          window.speechSynthesis.speak(msg);
        } catch {
          // Ignore speech synthesis failures
        }
      }, 450);
    }
  } catch {
    // Ignore audio errors
  }
}

export default function KitchenDisplayClient({
  profile,
  restaurant,
  restaurants,
  isKitchenOnly = false,
  initialOrders,
  initialTables,
}: {
  profile: Profile;
  restaurant: Restaurant;
  restaurants: Restaurant[];
  isKitchenOnly?: boolean;
  initialOrders: Order[];
  initialTables: DiningTable[];
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [tables, setTables] = useState<DiningTable[]>(initialTables);
  const [filter, setFilter] = useState<"active" | "completed" | "all">("active");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundStyle, setSoundStyle] = useState<SoundStyle>("bell");
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [togglingTableId, setTogglingTableId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<ReceiptOrderData | null>(null);
  const [, setTick] = useState(0);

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

  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(true);
  const soundStyleRef = useRef<SoundStyle>("bell");
  const tablesRef = useRef<DiningTable[]>(initialTables);

  useEffect(() => {
    tablesRef.current = tables;
  }, [tables]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("kitchen_sound_style") as SoundStyle | null;
      if (saved === "bell" || saved === "urgent" || saved === "voice") {
        setSoundStyle(saved);
        soundStyleRef.current = saved;
      }
    } catch {
      // Ignore storage errors
    }

    const ensureAudioContext = async () => {
      if (typeof window === "undefined") return;
      if (!audioCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          audioCtxRef.current = new AudioCtx();
        }
      }
      if (audioCtxRef.current) {
        if (audioCtxRef.current.state === "suspended") {
          try {
            await audioCtxRef.current.resume();
          } catch {
            // Waiting for user gesture
          }
        }
      }
    };

    ensureAudioContext();

    const unlockOnGesture = () => {
      ensureAudioContext();
    };
    window.addEventListener("pointerdown", unlockOnGesture, { passive: true });
    window.addEventListener("keydown", unlockOnGesture, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", unlockOnGesture);
      window.removeEventListener("keydown", unlockOnGesture);
    };
  }, []);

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
            const newRow = payload.new as { table_id?: string } | undefined;
            const tableMatch = tablesRef.current.find(
              (t) => t.id === newRow?.table_id
            );
            playKitchenAlert(
              audioCtxRef.current,
              soundStyleRef.current,
              tableMatch?.label
            );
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

  function toggleSound() {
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
      playKitchenAlert(audioCtxRef.current, soundStyleRef.current, "Table 1");
    }
  }

  function handleSoundStyleChange(style: SoundStyle) {
    setSoundStyle(style);
    soundStyleRef.current = style;
    try {
      localStorage.setItem("kitchen_sound_style", style);
    } catch {
      // Ignore
    }
    if (soundEnabled) {
      playKitchenAlert(audioCtxRef.current, style, "Table 1");
    }
  }

  function testAlertSound() {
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
    playKitchenAlert(audioCtxRef.current, soundStyleRef.current, "Table 1");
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
  const newCount = orders.filter((o) => o.status === "new").length;
  const preparingCount = orders.filter((o) => o.status === "preparing").length;
  const readyCount = orders.filter((o) => o.status === "ready").length;
  const openTablesCount = tables.filter((t) => t.is_open).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <BranchSwitcher
              current={restaurant}
              restaurants={restaurants}
              subtitle={`Kitchen • ${activeCount} active`}
              dark
              onSelect={(id) => router.push(`/kitchen?restaurantId=${id}`)}
            />
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300 md:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live Sync
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Desktop / Tablet inline sound controls */}
            <div className="hidden h-10 items-center overflow-hidden rounded-xl border border-white/15 bg-white/5 md:flex">
              <button
                type="button"
                onClick={toggleSound}
                title={
                  soundEnabled
                    ? "Sound Alerts On (click to mute)"
                    : "Sound Muted (click to unmute)"
                }
                className={`inline-flex h-full items-center gap-1.5 px-3 text-xs font-bold transition ${
                  soundEnabled
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:bg-white/10"
                }`}
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4" />
                    <span>Sound On</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4" />
                    <span>Muted</span>
                  </>
                )}
              </button>

              <select
                value={soundStyle}
                onChange={(e) =>
                  handleSoundStyleChange(e.target.value as SoundStyle)
                }
                aria-label="Alert sound style"
                className="h-full bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 outline-none"
              >
                <option value="bell">Kitchen Bell</option>
                <option value="urgent">Urgent Alert</option>
                <option value="voice">Bell + Voice</option>
              </select>

              <button
                type="button"
                onClick={testAlertSound}
                title="Test alert sound"
                className="inline-flex h-full items-center justify-center border-l border-white/10 px-2.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <Play className="h-3.5 w-3.5" />
              </button>
            </div>

            {!isKitchenOnly && (
              <Link
                href={`/owner?restaurantId=${restaurant.id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/10 sm:h-10 sm:px-3.5"
                title="Owner Portal"
              >
                <Store className="h-4 w-4 text-slate-300" />
                <span className="hidden sm:inline">Owner</span>
              </Link>
            )}

            <UserProfileMenu
              profile={profile}
              restaurant={restaurant}
              dark
              onSignOut={handleLogout}
            />
          </div>
        </div>

        {/* Mobile second row for Sound Controls (prevents header overlap) */}
        <div className="border-t border-white/10 bg-slate-900/60 px-3 py-2 md:hidden">
          <div className="flex h-9 w-full items-center overflow-hidden rounded-xl border border-white/15 bg-white/5">
            <button
              type="button"
              onClick={toggleSound}
              className={`inline-flex h-full items-center gap-1.5 px-3 text-xs font-bold transition ${
                soundEnabled
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Sound On</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  <span>Muted</span>
                </>
              )}
            </button>

            <select
              value={soundStyle}
              onChange={(e) =>
                handleSoundStyleChange(e.target.value as SoundStyle)
              }
              aria-label="Alert sound style"
              className="h-full flex-1 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 outline-none"
            >
              <option value="bell">Kitchen Bell</option>
              <option value="urgent">Urgent Alert</option>
              <option value="voice">Bell + Voice</option>
            </select>

            <button
              type="button"
              onClick={testAlertSound}
              title="Play test chime"
              className="inline-flex h-full items-center gap-1 border-l border-white/10 px-3 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Test</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-5 px-3 py-4 sm:px-6 sm:py-5 lg:px-8">

        {/* KDS Shift Status Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-amber-400/20 bg-slate-900/90 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                New Orders
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                <BellRing className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-1.5 text-3xl font-black tabular-nums text-amber-300">
              {newCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Waiting to start
            </p>
          </div>

          <div className="rounded-2xl border border-blue-400/20 bg-slate-900/90 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Preparing
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
                <Flame className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-1.5 text-3xl font-black tabular-nums text-blue-300">
              {preparingCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Cooking on station
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-400/20 bg-slate-900/90 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Ready to Serve
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-1.5 text-3xl font-black tabular-nums text-emerald-300">
              {readyCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Ready for table pickup
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Tables Open
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200">
                <Unlock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-1.5 text-3xl font-black tabular-nums text-white">
              {openTablesCount}
              <span className="text-lg font-bold text-slate-500">
                /{tables.length}
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Accepting QR orders
            </p>
          </div>
        </div>

        {/* 2-Column KDS Floor + Ticket Workspace */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Panel: Interactive Table Floor Control */}
          <aside className="lg:col-span-4 xl:col-span-3">
            <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 lg:sticky lg:top-20">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    Floor Tables
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Tap to open or close QR ordering
                  </p>
                </div>
                <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] font-bold text-slate-300 ring-1 ring-white/10">
                  {openTablesCount} Open
                </span>
              </div>

              {tables.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
                  No active tables configured. Add tables in Owner Portal.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
                  {tables.map((t) => {
                    const liveOrderCount = orders.filter(
                      (o) =>
                        o.table_id === t.id &&
                        ["new", "preparing", "ready"].includes(o.status)
                    ).length;

                    return (
                      <button
                        key={t.id}
                        disabled={togglingTableId === t.id}
                        onClick={() => toggleTableOpen(t)}
                        className={`flex flex-col gap-2.5 rounded-xl border p-3.5 text-left transition active:scale-[0.98] lg:flex-row lg:items-center lg:justify-between lg:gap-2 lg:py-3 ${
                          t.is_open
                            ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25"
                            : "border-white/10 bg-slate-800/80 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between lg:w-auto lg:gap-2.5">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              t.is_open
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-slate-700/80 text-slate-400"
                            }`}
                          >
                            {t.is_open ? (
                              <Unlock className="h-4 w-4" />
                            ) : (
                              <Lock className="h-4 w-4" />
                            )}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase lg:hidden ${
                              t.is_open
                                ? "bg-emerald-400 text-slate-950"
                                : "bg-slate-700 text-slate-300"
                            }`}
                          >
                            {t.is_open ? "Open" : "Closed"}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-extrabold text-white">
                            {t.label}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {liveOrderCount > 0
                              ? `${liveOrderCount} live ticket(s)`
                              : t.is_open
                              ? "Tap to close"
                              : "Tap to open"}
                          </p>
                        </div>

                        <span
                          className={`hidden shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase lg:inline-block ${
                            t.is_open
                              ? "bg-emerald-400 text-slate-950"
                              : "bg-slate-700 text-slate-300"
                          }`}
                        >
                          {t.is_open ? "Open" : "Closed"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>

          {/* Right Panel: Live Order Tickets Board */}
          <section className="space-y-4 lg:col-span-8 xl:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3">
              <div className="no-scrollbar flex flex-1 gap-2 overflow-x-auto">
                {(
                  [
                    { id: "active", label: `Active Queue (${activeCount})` },
                    { id: "completed", label: "Completed / Closed" },
                    { id: "all", label: "All Orders" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setFilter(tab.id)}
                    className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
                      filter === tab.id
                        ? "bg-orange-500 text-white shadow-sm shadow-orange-500/25"
                        : "border border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="hidden text-xs font-semibold text-slate-400 sm:inline">
                {visibleOrders.length} ticket(s) displayed
              </span>
            </div>

            {visibleOrders.length === 0 ? (
              <div className="animate-fade-up flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-slate-900/70 px-6 py-20 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-orange-400 ring-1 ring-white/10">
                  <ChefHat className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-white">
                  Kitchen Queue is Clear
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                  {openTablesCount > 0
                    ? `${openTablesCount} table(s) are currently open. Incoming customer QR orders will chime and appear here automatically.`
                    : "Open a table from the Floor Tables panel on the left to start accepting live QR orders."}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
                              onClick={() =>
                                updateOrderStatus(order.id, "preparing")
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 disabled:opacity-50"
                            >
                              <Flame className="h-4 w-4" /> Start Preparing
                            </button>
                            <button
                              disabled={updatingOrderId === order.id}
                              onClick={() =>
                                updateOrderStatus(order.id, "rejected")
                              }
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
                            onClick={() =>
                              updateOrderStatus(order.id, "completed")
                            }
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-slate-200 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-4 w-4" /> Mark Completed
                          </button>
                        )}

                        {["completed", "rejected", "cancelled"].includes(
                          order.status
                        ) && (
                          <div className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-800/70 py-2 text-xs font-semibold text-slate-400">
                            <Clock className="h-3.5 w-3.5" /> Archived (
                            {order.status})
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => openOrderReceipt(order)}
                          title="Print / Download Receipt"
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/10"
                        >
                          <Receipt className="h-4 w-4" /> Receipt
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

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
