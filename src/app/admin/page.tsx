import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import SuperAdminClient from "@/components/SuperAdminClient";
import type {
  MenuChange,
  Order,
  OwnerRestaurant,
  Profile,
  Restaurant,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await requireRole(["super_admin"], "/admin");
  const supabase = await createClient();

  const [
    { data: restaurants },
    { data: owners },
    { data: ownerLinks },
    { data: orders },
    { data: changes },
  ] = await Promise.all([
    supabase
      .from("restaurants")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("*").eq("role", "owner"),
    supabase.from("owner_restaurants").select("user_id, restaurant_id"),
    supabase
      .from("orders")
      .select("id, restaurant_id, status, total, created_at"),
    supabase
      .from("menu_changes")
      .select("*, restaurant:restaurants(name)")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  return (
    <SuperAdminClient
      profile={session.profile}
      initialRestaurants={(restaurants as Restaurant[]) || []}
      initialOwners={(owners as Profile[]) || []}
      initialOwnerLinks={(ownerLinks as OwnerRestaurant[]) || []}
      initialOrders={
        (orders as Pick<
          Order,
          "id" | "restaurant_id" | "status" | "total" | "created_at"
        >[]) || []
      }
      initialChanges={(changes as MenuChange[]) || []}
    />
  );
}
