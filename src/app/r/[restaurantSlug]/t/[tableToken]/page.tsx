import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, isSupabaseEnvSet } from "@/lib/supabase/server";
import CustomerMenuClient from "@/components/CustomerMenuClient";

export const dynamic = "force-dynamic";

export default async function CustomerTablePage({
  params,
}: {
  params: Promise<{ restaurantSlug: string; tableToken: string }>;
}) {
  if (!isSupabaseEnvSet()) {
    redirect("/setup");
  }

  const { restaurantSlug, tableToken } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_customer_menu", {
    p_slug: restaurantSlug,
    p_table_token: tableToken,
  });

  if (error || !data || data.error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Invalid QR Code</h1>
          <p className="mt-2 text-sm text-slate-600">
            This table QR link is invalid or inactive. Please ask restaurant staff for a valid table QR.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <CustomerMenuClient
      data={data}
      restaurantSlug={restaurantSlug}
      tableToken={tableToken}
    />
  );
}
