"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  QrCode,
  Loader2,
  ArrowLeft,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ChefHat,
  Store,
  ShieldCheck,
  Sparkles,
  UserCog,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured()) {
      setError("Service configuration is incomplete. Please contact support.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError || !data.user) {
        setError(signInError?.message || "Invalid email or password");
        setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .single();

      if (profileError || !profile) {
        setError(
          profileError?.message
            ? `Profile error: ${profileError.message}`
            : "No staff profile found for this account. Ask Super Admin to assign a role."
        );
        setLoading(false);
        return;
      }

      if (profile.role === "super_admin") {
        router.push(
          nextParam && nextParam.startsWith("/admin") ? nextParam : "/admin"
        );
      } else if (profile.role === "kitchen_staff") {
        router.push("/kitchen");
      } else if (nextParam && nextParam.startsWith("/")) {
        router.push(nextParam);
      } else {
        router.push("/owner");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
      setLoading(false);
    }
  }

  return (
    <div className="animate-scale-in w-full max-w-md rounded-3xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl sm:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/25">
          <QrCode className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Welcome Back
          </h1>
          <p className="text-xs text-slate-500">
            Sign in to your Kitchen, Owner, or Admin portal
          </p>
        </div>
      </div>

      {error && (
        <div className="animate-fade-up mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 sm:text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@restaurant.pk"
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-3 pl-10 pr-4 text-base outline-none transition focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-500/20 sm:py-2.5 sm:text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-3 pl-10 pr-11 text-base outline-none transition focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-500/20 sm:py-2.5 sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? "Signing in..." : "Sign In to Dashboard"}
        </button>
      </form>

      {/* Role badges footer */}
      <div className="mt-6 border-t border-slate-100 pt-4">
        <p className="mb-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Automatic Role Routing
        </p>
        <div className="grid grid-cols-2 gap-2 text-center text-[11px] font-semibold text-slate-600 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 px-2 py-2">
            <ChefHat className="mx-auto mb-1 h-4 w-4 text-amber-500" />
            Kitchen
          </div>
          <div className="rounded-xl bg-slate-50 px-2 py-2">
            <UserCog className="mx-auto mb-1 h-4 w-4 text-blue-500" />
            Manager
          </div>
          <div className="rounded-xl bg-slate-50 px-2 py-2">
            <Store className="mx-auto mb-1 h-4 w-4 text-orange-500" />
            Owner
          </div>
          <div className="rounded-xl bg-slate-50 px-2 py-2">
            <ShieldCheck className="mx-auto mb-1 h-4 w-4 text-purple-500" />
            Super Admin
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-slate-950 px-4 py-8 text-white">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-orange-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-amber-500/15 blur-3xl" />

      <div className="relative z-10 mx-auto w-full max-w-5xl">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Home
          </Link>

          <div className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span className="text-xs font-semibold text-slate-300">DineQR</span>
          </div>
        </div>

        <div className="grid items-center gap-8 lg:grid-cols-12">
          {/* Left Showcase Panel (visible on desktop, compact summary on mobile) */}
          <div className="animate-fade-up space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/25 bg-orange-500/10 px-3 py-1 text-xs font-semibold text-orange-300">
              <Sparkles className="h-3.5 w-3.5" />
              Restaurant Operations Hub
            </div>

            <h2 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Manage every table, kitchen ticket &amp; branch{" "}
              <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">
                in real time.
              </span>
            </h2>

            <p className="hidden text-sm leading-relaxed text-slate-300 sm:block">
              Sign in once—DineQR automatically opens your restaurant owner workspace,
              live kitchen display, or multi-chain super admin control panel based on your role.
            </p>

            <div className="hidden gap-3 pt-2 sm:grid sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-bold text-orange-300">Instant Kitchen Sync</p>
                <p className="mt-1 text-xs text-slate-400">
                  Live order tickets with table controls and sound chimes.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-bold text-emerald-300">Multi-Branch Ready</p>
                <p className="mt-1 text-xs text-slate-400">
                  Isolated portals for single venues and food chains.
                </p>
              </div>
            </div>
          </div>

          {/* Right Form Card */}
          <div className="flex justify-center lg:col-span-6 lg:justify-end">
            <Suspense
              fallback={
                <div className="rounded-3xl bg-white/10 px-6 py-10 text-sm text-slate-300">
                  Loading sign-in...
                </div>
              }
            >
              <LoginForm />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}
