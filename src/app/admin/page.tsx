import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import SuperAdminClient from "@/components/SuperAdminClient";
import type { Organization, Profile, Restaurant } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await requireRole(["super_admin"], "/admin");
  const supabase = await createClient();

  const [{ data: organizations }, { data: owners }, { data: branches }] =
    await Promise.all([
      supabase
        .from("organizations")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("profiles").select("*").eq("role", "owner"),
      supabase
        .from("restaurants")
        .select("id, organization_id, name, address, phone, logo_url, is_active, slug, created_at")
        .order("created_at"),
    ]);

  return (
    <SuperAdminClient
      profile={session.profile}
      initialOrganizations={(organizations as Organization[]) || []}
      initialOwners={(owners as Profile[]) || []}
      initialBranches={(branches as Restaurant[]) || []}
    />
  );
}
