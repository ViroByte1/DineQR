import Link from "next/link";
import {
  QrCode,
  ChefHat,
  Store,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Smartphone,
  BellRing,
  Printer,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Subtle ambient background glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-orange-500/15 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/30">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight">DineQR</span>
              <span className="ml-2 hidden rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 sm:inline">
                Smart Restaurant Suite
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-orange-500/25 transition hover:-translate-y-0.5 sm:text-sm"
            >
              Staff Login <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-10 sm:py-16">
        {/* Hero */}
        <section className="animate-fade-up grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-400/25 bg-orange-500/10 px-3.5 py-1.5 text-xs font-semibold text-orange-300">
              <Sparkles className="h-3.5 w-3.5" />
              Contactless QR Dining • Instant Kitchen Sync
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl sm:leading-[1.1]">
              Scan. Order. Cook.{" "}
              <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">
                Zero App Download.
              </span>
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Turn every dining table into a fast digital ordering experience. Guests scan the table QR,
              order in seconds, and tickets appear live in your kitchen with sound alerts—built for
              single restaurants and multi-branch food chains.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:-translate-y-0.5"
              >
                Open Staff Portal <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/kitchen"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
              >
                <ChefHat className="h-4 w-4 text-orange-400" /> Kitchen Display
              </Link>
            </div>
          </div>

          {/* Right Live Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-white/10 to-white/5 p-5 shadow-2xl backdrop-blur">
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Live Order Flow
                  </span>
                </div>
                <span className="rounded-full bg-orange-500/20 px-2.5 py-0.5 text-[11px] font-bold text-orange-300">
                  Table #04
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/80 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">1. Guest Scans Table QR</p>
                    <p className="text-xs text-slate-400">
                      Opens mobile menu automatically with Cash, JazzCash &amp; Easypaisa
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/80 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400">
                    <BellRing className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">2. Kitchen Alerts in Real Time</p>
                    <p className="text-xs text-slate-400">
                      Audio chime + large table number with Preparing &amp; Ready controls
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/80 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                    <Printer className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">3. Print QRs &amp; Track Sales</p>
                    <p className="text-xs text-slate-400">
                      Download PNG/print table tents and monitor daily revenue live
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Modules Grid */}
        <section className="mt-14">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold sm:text-2xl">Everything in One Platform</h2>
              <p className="mt-1 text-sm text-slate-400">
                Dedicated, mobile-friendly portals for guests, kitchen staff, restaurant owners, and chain admins.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="animate-fade-up rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:-translate-y-0.5 hover:border-orange-500/40 hover:bg-white/[0.08]">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
                <QrCode className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold">1. Customer Menu</h3>
              <p className="mt-1.5 text-sm text-slate-400">
                Mobile-first category menu opened straight from the table QR with live order status tracking.
              </p>
            </div>

            <Link
              href="/kitchen"
              className="animate-fade-up group rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:-translate-y-0.5 hover:border-blue-500/40 hover:bg-white/[0.08]"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400">
                <ChefHat className="h-5 w-5" />
              </div>
              <h3 className="flex items-center justify-between text-base font-bold">
                2. Kitchen Display
                <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-1 group-hover:text-white" />
              </h3>
              <p className="mt-1.5 text-sm text-slate-400">
                Instant order board with large table numbers, open/close table controls, and new-order chimes.
              </p>
            </Link>

            <Link
              href="/owner"
              className="animate-fade-up group rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:-translate-y-0.5 hover:border-emerald-500/40 hover:bg-white/[0.08]"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                <Store className="h-5 w-5" />
              </div>
              <h3 className="flex items-center justify-between text-base font-bold">
                3. Owner Portal
                <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-1 group-hover:text-white" />
              </h3>
              <p className="mt-1.5 text-sm text-slate-400">
                Manage dishes &amp; food photos, print table QR cards, switch branches, and track daily sales.
              </p>
            </Link>

            <Link
              href="/admin"
              className="animate-fade-up group rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:-translate-y-0.5 hover:border-purple-500/40 hover:bg-white/[0.08]"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="flex items-center justify-between text-base font-bold">
                4. Super Admin
                <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-1 group-hover:text-white" />
              </h3>
              <p className="mt-1.5 text-sm text-slate-400">
                Onboard restaurants &amp; food chains, manage access, reset passwords, and monitor menu alerts.
              </p>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
