import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAccessibleRestaurants } from "@/lib/restaurants";
import KitchenDisplayClient from "@/components/KitchenDisplayClient";
import type { DiningTable, Order } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function KitchenPage({
  searchParams,
}: {
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const session = await requireRole(["owner", "super_admin"], "/kitchen");
  const { restaurantId: requestedId } = await searchParams;

  const supabase = await createClient();
  const restaurants = await getAccessibleRestaurants(supabase, session.profile);

  if (restaurants.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
        <div className="max-w-md rounded-2xl border border-white/10 bg-slate-900 p-8 text-center">
          <h1 className="text-xl font-bold">Owner Account Required</h1>
          <p className="mt-2 text-sm text-slate-400">
            Your account is a Super Admin without an assigned restaurant. Sign in with a restaurant owner account to view its kitchen display.
          </p>
          <Link
            href="/admin"
            className="mt-5 inline-block rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white"
          >
            Go to Super Admin
          </Link>
        </div>
      </div>
    );
  }

  const activeRestaurant =
    restaurants.find((r) => r.id === requestedId) || restaurants[0];

  const [{ data: orders }, { data: tables }] = await Promise.all([
    supabase
      .from("orders")
      .select("*, table:tables(label), order_items(*)")
      .eq("restaurant_id", activeRestaurant.id)
      .order("created_at", { ascending: false })
      .limit(80),
    supabase
      .from("tables")
      .select("*")
      .eq("restaurant_id", activeRestaurant.id)
      .eq("is_active", true)
      .order("label"),
  ]);

  return (
    <KitchenDisplayClient
      key={activeRestaurant.id}
      profile={session.profile}
      restaurant={activeRestaurant}
      restaurants={restaurants}
      initialOrders={(orders as Order[]) || []}
      initialTables={(tables as DiningTable[]) || []}
    />
  );
}
