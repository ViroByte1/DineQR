import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile, Restaurant } from "@/types/database";

export async function getAccessibleRestaurants(
  supabase: SupabaseClient,
  profile: Profile
): Promise<Restaurant[]> {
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
