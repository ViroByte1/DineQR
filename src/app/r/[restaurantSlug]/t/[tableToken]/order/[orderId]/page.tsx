import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, isSupabaseEnvSet } from "@/lib/supabase/server";
import CustomerOrderStatusClient from "@/components/CustomerOrderStatusClient";

export const dynamic = "force-dynamic";

export default async function CustomerOrderPage({
  params,
}: {
  params: Promise<{ restaurantSlug: string; tableToken: string; orderId: string }>;
}) {
  if (!isSupabaseEnvSet()) {
    redirect("/setup");
  }

  const { restaurantSlug, tableToken, orderId } = await params;
  const menuUrl = `/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(tableToken)}`;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_customer_order_status", {
    p_order_id: orderId,
  });

  if (error || !data || data.error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Order Not Found</h1>
          <p className="mt-2 text-sm text-slate-600">
            We could not find that order receipt.
          </p>
          <Link
            href={menuUrl}
            className="mt-5 inline-block rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white"
          >
            Back to Menu
          </Link>
        </div>
      </div>
    );
  }

  return <CustomerOrderStatusClient initialOrder={data} menuUrl={menuUrl} />;
}
