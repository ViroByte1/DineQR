import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import OwnerDashboardClient from "@/components/OwnerDashboardClient";
import type {
  Category,
  DiningTable,
  MenuItem,
  Order,
  Restaurant,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function OwnerPage() {
  const session = await requireRole(["owner", "super_admin"], "/owner");

  if (!session.profile.restaurant_id) {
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

  const supabase = await createClient();
  const restaurantId = session.profile.restaurant_id;

  const [
    { data: restaurant },
    { data: categories },
    { data: items },
    { data: tables },
    { data: orders },
  ] = await Promise.all([
    supabase
      .from("restaurants")
      .select("*")
      .eq("id", restaurantId)
      .single<Restaurant>(),
    supabase
      .from("categories")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("sort_order"),
    supabase
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at"),
    supabase
      .from("tables")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("label"),
    supabase
      .from("orders")
      .select("*, table:tables(label), order_items(*)")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (!restaurant) {
    return (
      <div className="p-8 text-center text-sm text-slate-600">
        Restaurant record not found.
      </div>
    );
  }

  return (
    <OwnerDashboardClient
      profile={session.profile}
      restaurant={restaurant}
      initialCategories={(categories as Category[]) || []}
      initialItems={(items as MenuItem[]) || []}
      initialTables={(tables as DiningTable[]) || []}
      initialOrders={(orders as Order[]) || []}
    />
  );
}
