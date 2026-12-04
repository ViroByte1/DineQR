import { redirect } from "next/navigation";
import { createClient, isSupabaseEnvSet } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";

export async function getSessionProfile(): Promise<{
  userId: string;
  email: string | undefined;
  profile: Profile;
} | null> {
  if (!isSupabaseEnvSet()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (!profile) return null;

  return { userId: user.id, email: user.email, profile };
}

export async function requireRole(allowedRoles: UserRole[], nextPath: string) {
  if (!isSupabaseEnvSet()) {
    redirect(`/setup?next=${encodeURIComponent(nextPath)}`);
  }

  const session = await getSessionProfile();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  if (!allowedRoles.includes(session.profile.role)) {
    if (session.profile.role === "super_admin") {
      redirect("/admin");
    }
    if (session.profile.role === "kitchen_staff") {
      redirect("/kitchen");
    }
    redirect("/owner");
  }

  return session;
}
