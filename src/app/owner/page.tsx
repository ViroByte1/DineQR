import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAccessibleRestaurants } from "@/lib/restaurants";
import OwnerDashboardClient from "@/components/OwnerDashboardClient";
import type { Category, DiningTable, MenuItem, Order } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function OwnerPage({
  searchParams,
}: {
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const session = await requireRole(["owner", "super_admin"], "/owner");
  const { restaurantId: requestedId } = await searchParams;

  const supabase = await createClient();
  const restaurants = await getAccessibleRestaurants(supabase, session.profile);

  if (restaurants.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">No Restaurant Assigned</h1>
          <p className="mt-2 text-sm text-slate-600">
            Super Admin accounts manage all restaurants from the Admin Portal.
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

  const [{ data: categories }, { data: items }, { data: tables }, { data: orders }] =
    await Promise.all([
      supabase
        .from("categories")
        .select("*")
        .eq("restaurant_id", activeRestaurant.id)
        .order("sort_order"),
      supabase
        .from("menu_items")
        .select("*")
        .eq("restaurant_id", activeRestaurant.id)
        .order("created_at"),
      supabase
        .from("tables")
        .select("*")
        .eq("restaurant_id", activeRestaurant.id)
        .order("label"),
      supabase
        .from("orders")
        .select("*, table:tables(label), order_items(*)")
        .eq("restaurant_id", activeRestaurant.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  return (
    <OwnerDashboardClient
      key={activeRestaurant.id}
      profile={session.profile}
      restaurant={activeRestaurant}
      restaurants={restaurants}
      initialCategories={(categories as Category[]) || []}
      initialItems={(items as MenuItem[]) || []}
      initialTables={(tables as DiningTable[]) || []}
      initialOrders={(orders as Order[]) || []}
    />
  );
}
