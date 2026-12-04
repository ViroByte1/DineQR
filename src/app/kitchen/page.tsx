import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAccessibleRestaurants } from "@/lib/restaurants";
import KitchenDisplayClient from "@/components/KitchenDisplayClient";
import type { DiningTable, Order, Organization } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function KitchenPage({
  searchParams,
}: {
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const session = await requireRole(
    ["owner", "branch_manager", "kitchen_staff"],
    "/kitchen"
  );
  const { restaurantId: requestedId } = await searchParams;

  const supabase = await createClient();

  if (session.profile.organization_id) {
    const { data: org } = await supabase
      .from("organizations")
      .select("id, is_active, business_name")
      .eq("id", session.profile.organization_id)
      .maybeSingle<Pick<Organization, "id" | "is_active" | "business_name">>();

    if (org && !org.is_active) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
          <div className="max-w-md rounded-2xl border border-red-500/30 bg-slate-900 p-8 text-center">
            <h1 className="text-xl font-bold text-red-400">Account Suspended</h1>
            <p className="mt-2 text-sm text-slate-400">
              {org.business_name} is currently paused. Please contact the platform administrator.
            </p>
            <Link
              href="/login"
              className="mt-5 inline-block rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-950"
            >
              Back to Login
            </Link>
          </div>
        </div>
      );
    }
  }

  const restaurants = await getAccessibleRestaurants(supabase, session.profile);
  const isOwner = session.profile.role === "owner";
  const isKitchenOnly = session.profile.role === "kitchen_staff";

  if (restaurants.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
        <div className="max-w-md rounded-2xl border border-white/10 bg-slate-900 p-8 text-center">
          <h1 className="text-xl font-bold">No Branch Assigned</h1>
          <p className="mt-2 text-sm text-slate-400">
            Create a branch in the Owner Portal or ask your Owner to assign you to a branch.
          </p>
          {isOwner && (
            <Link
              href="/owner"
              className="mt-5 inline-block rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white"
            >
              Go to Owner Portal
            </Link>
          )}
        </div>
      </div>
    );
  }

  const activeRestaurant =
    (isOwner ? restaurants.find((r) => r.id === requestedId) : undefined) ||
    restaurants[0];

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
      restaurants={isOwner ? restaurants : [activeRestaurant]}
      isKitchenOnly={isKitchenOnly}
      initialOrders={(orders as Order[]) || []}
      initialTables={(tables as DiningTable[]) || []}
    />
  );
}
