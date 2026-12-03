import Link from "next/link";
import { ArrowLeft, Database, KeyRound, Shield, CheckSquare } from "lucide-react";

export default function SetupPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Home
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold">Supabase Setup Checklist</h1>
          <p className="mt-1 text-sm text-slate-600">
            Follow these steps once to connect your real Supabase database, Auth, Realtime, and Storage.
          </p>

          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold">
                <Database className="h-4 w-4 text-orange-600" />
                1. Run Database Schema &amp; RLS SQL
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Open your Supabase project → <strong>SQL Editor</strong> → paste and run{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">supabase/schema.sql</code>.
                This creates all 8 tables, RLS policies, customer RPC functions, Realtime publications, and the{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">food-photos</code> storage bucket.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold">
                <Shield className="h-4 w-4 text-orange-600" />
                2. Create Super Admin &amp; Demo Owner Users
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Go to <strong>Authentication → Users → Add user</strong> in Supabase and create two email/password accounts
                (with <em>Auto Confirm User</em> checked). Copy both User UUIDs into{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">supabase/seed.sql</code> and run it in SQL Editor.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold">
                <KeyRound className="h-4 w-4 text-orange-600" />
                3. Configure <code>.env.local</code>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Copy <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env.local.example</code> to{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env.local</code> and add your keys from{" "}
                <strong>Project Settings → API</strong>:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...`}
              </pre>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold">
                <CheckSquare className="h-4 w-4 text-orange-600" />
                4. Restart Dev Server &amp; Log In
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Restart <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">npm run dev</code>, then visit{" "}
                <Link href="/login" className="font-semibold text-orange-600 underline">
                  /login
                </Link>{" "}
                to open Kitchen, Owner, or Super Admin.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
