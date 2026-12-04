import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAccessibleRestaurants } from "@/lib/restaurants";
import OwnerDashboardClient from "@/components/OwnerDashboardClient";
import type {
  Category,
  DiningTable,
  MenuChange,
  MenuItem,
  Order,
  Organization,
  Profile,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function OwnerPage({
  searchParams,
}: {
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const session = await requireRole(["owner", "branch_manager"], "/owner");
  const { restaurantId: requestedId } = await searchParams;

  const supabase = await createClient();

  // Check parent organization active status
  if (session.profile.organization_id) {
    const { data: org } = await supabase
      .from("organizations")
      .select("id, is_active, business_name")
      .eq("id", session.profile.organization_id)
      .maybeSingle<Pick<Organization, "id" | "is_active" | "business_name">>();

    if (org && !org.is_active) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-red-700">Account Suspended</h1>
            <p className="mt-2 text-sm text-slate-600">
              {org.business_name} is currently paused. Please contact the platform administrator for billing or activation.
            </p>
            <Link
              href="/login"
              className="mt-5 inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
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

  if (restaurants.length === 0) {
    return (
      <OwnerDashboardClient
        profile={session.profile}
        restaurant={null}
        restaurants={[]}
        initialCategories={[]}
        initialItems={[]}
        initialTables={[]}
        initialOrders={[]}
        initialAllBranchOrders={[]}
        initialStaff={[]}
        initialMenuChanges={[]}
        isOwner={isOwner}
      />
    );
  }

  const activeRestaurant =
    (isOwner ? restaurants.find((r) => r.id === requestedId) : undefined) ||
    restaurants[0];

  const branchIds = restaurants.map((r) => r.id);

  const [
    { data: categories },
    { data: items },
    { data: tables },
    { data: orders },
    allBranchOrdersRes,
    staffRes,
    changesRes,
  ] = await Promise.all([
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
    isOwner
      ? supabase
          .from("orders")
          .select("id, restaurant_id, status, total, created_at")
          .in("restaurant_id", branchIds)
      : Promise.resolve({ data: [] }),
    isOwner && session.profile.organization_id
      ? supabase
          .from("profiles")
          .select("*")
          .eq("organization_id", session.profile.organization_id)
          .in("role", ["branch_manager", "kitchen_staff"])
          .order("created_at")
      : Promise.resolve({ data: [] }),
    isOwner
      ? supabase
          .from("menu_changes")
          .select("*, restaurant:restaurants(name)")
          .in("restaurant_id", branchIds)
          .order("created_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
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
      initialAllBranchOrders={
        (allBranchOrdersRes.data as Pick<
          Order,
          "id" | "restaurant_id" | "status" | "total" | "created_at"
        >[]) || []
      }
      initialStaff={(staffRes.data as Profile[]) || []}
      initialMenuChanges={(changesRes.data as MenuChange[]) || []}
      isOwner={isOwner}
    />
  );
}
