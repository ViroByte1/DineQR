import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile, Restaurant } from "@/types/database";

export async function getAccessibleRestaurants(
  supabase: SupabaseClient,
  profile: Profile
): Promise<Restaurant[]> {
  // Branch Manager & Kitchen Staff are strictly locked to their single assigned branch
  if (profile.role === "branch_manager" || profile.role === "kitchen_staff") {
    if (!profile.restaurant_id) return [];
    const { data } = await supabase
      .from("restaurants")
      .select("*")
      .eq("id", profile.restaurant_id)
      .limit(1);
    return (data as Restaurant[]) || [];
  }

  // Owner sees all branches belonging to their organization (plus legacy owner_restaurants)
  if (profile.organization_id) {
    const { data: orgRestaurants } = await supabase
      .from("restaurants")
      .select("*")
      .eq("organization_id", profile.organization_id)
      .order("created_at");

    if (orgRestaurants && orgRestaurants.length > 0) {
      return orgRestaurants as Restaurant[];
    }
  }

  const { data: links } = await supabase
    .from("owner_restaurants")
    .select("restaurant_id")
    .eq("user_id", profile.id);

  const ids = new Set<string>();
  if (profile.restaurant_id) ids.add(profile.restaurant_id);
  (links || []).forEach((l) => ids.add(l.restaurant_id));

  if (ids.size === 0) return [];

  const { data: restaurants } = await supabase
    .from("restaurants")
    .select("*")
    .in("id", Array.from(ids))
    .order("created_at");

  return (restaurants as Restaurant[]) || [];
}
