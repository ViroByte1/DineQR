import Link from "next/link";
import { QrCode, ChefHat, Store, ShieldCheck, ArrowRight, CheckCircle2, AlertTriangle } from "lucide-react";
import { createClient, isSupabaseEnvSet } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseEnvSet();
  let sampleTableUrl: string | null = null;
  let sampleRestaurantName = "Lahore Spice House";

  if (configured) {
    try {
      const supabase = await createClient();
      const { data: rest } = await supabase
        .from("restaurants")
        .select("id, name, slug")
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();

      if (rest) {
        sampleRestaurantName = rest.name;
        const { data: table } = await supabase
          .from("tables")
          .select("token")
          .eq("restaurant_id", rest.id)
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();

        if (table) {
          sampleTableUrl = `/r/${rest.slug}/t/${table.token}`;
        }
      }
    } catch {
      // Ignore if DB not seeded yet
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      <header className="border-b border-white/10 bg-slate-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white shadow-lg shadow-orange-500/30">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">DineQR</span>
              <span className="ml-2 hidden rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-slate-300 sm:inline">
                Multi-Restaurant Platform
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-600"
            >
              Staff Login
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        {!configured ? (
          <div className="mb-8 flex flex-col gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold text-amber-200">Supabase connection required</p>
                <p className="text-sm text-amber-100/80">
                  Add your Supabase URL, Anon Key, and Service Role Key to <code>.env.local</code> and run the SQL scripts.
                </p>
              </div>
            </div>
            <Link
              href="/setup"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300"
            >
              View Setup Guide <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-2.5 text-sm text-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <span>Supabase connected. Ready for live QR ordering &amp; real-time kitchen sync.</span>
            </div>
            {sampleTableUrl && (
              <Link
                href={sampleTableUrl}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Open {sampleRestaurantName} Table 1 <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        )}

        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            Scan. Order. Cook.{" "}
            <span className="text-orange-400">Zero App Download.</span>
          </h1>
          <p className="mt-4 text-base text-slate-300 sm:text-lg">
            Complete QR table ordering built on Next.js and Supabase Realtime—with table-session protection,
            live Kitchen Display with sound alerts, printable QR table cards, and Super Admin control.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
              <QrCode className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-bold">1. Customer Menu</h2>
            <p className="mt-1.5 text-sm text-slate-400">
              Mobile-first menu accessed via unique table QR token with live order tracker and simulated Cash / JazzCash / Easypaisa.
            </p>
            <p className="mt-3 text-xs font-mono text-orange-300">/r/[slug]/t/[token]</p>
          </div>

          <Link
            href="/kitchen"
            className="group rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-orange-500/50 hover:bg-white/10"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400">
              <ChefHat className="h-5 w-5" />
            </div>
            <h2 className="flex items-center justify-between text-lg font-bold">
              2. Kitchen Display
              <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-1 group-hover:text-white" />
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              Real-time order board with large table numbers, open/close table controls, reject option, and new-order chime.
            </p>
            <p className="mt-3 text-xs font-mono text-blue-300">/kitchen</p>
          </Link>

          <Link
            href="/owner"
            className="group rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-orange-500/50 hover:bg-white/10"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <Store className="h-5 w-5" />
            </div>
            <h2 className="flex items-center justify-between text-lg font-bold">
              3. Owner Dashboard
              <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-1 group-hover:text-white" />
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              Manage categories, dishes &amp; photos, generate &amp; print table QR cards, view Karachi-day sales, and cancel orders.
            </p>
            <p className="mt-3 text-xs font-mono text-emerald-300">/owner</p>
          </Link>

          <Link
            href="/admin"
            className="group rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-orange-500/50 hover:bg-white/10"
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="flex items-center justify-between text-lg font-bold">
              4. Super Admin
              <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-1 group-hover:text-white" />
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              Create restaurants &amp; owner accounts, seed initial menus, reset passwords, toggle active status, and monitor menu alerts.
            </p>
            <p className="mt-3 text-xs font-mono text-purple-300">/admin</p>
          </Link>
        </div>
      </main>
    </div>
  );
}
