"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";
import type { Profile } from "@/types/database";

async function assertOwner(): Promise<{ userId: string; profile: Profile }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized: Please sign in.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (!profile || profile.role !== "owner" || !profile.organization_id) {
    throw new Error("Forbidden: Owner access required.");
  }

  return { userId: user.id, profile };
}

export interface BranchMenuInput {
  category: string;
  name: string;
  price: number;
}

export async function createBranchAction(input: {
  name: string;
  phone: string;
  address: string;
  logoUrl?: string | null;
  tableCount?: number;
  copyFromRestaurantId?: string;
  initialMenu?: BranchMenuInput[];
  initialStaff?: {
    role: "branch_manager" | "kitchen_staff";
    fullName: string;
    email: string;
    password: string;
  } | null;
}) {
  const { userId, profile } = await assertOwner();
  const admin = createAdminClient();

  const cleanName = input.name.trim();
  if (!cleanName) {
    return { ok: false, error: "Branch name is required." };
  }

  if (input.initialStaff) {
    const s = input.initialStaff;
    if (!s.fullName.trim() || !s.email.trim() || s.password.length < 6) {
      return {
        ok: false,
        error:
          "Staff name, email, and password (min 6 characters) are required when creating a staff login.",
      };
    }
  }

  const baseSlug = slugify(cleanName) || "branch";
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data: branch, error: branchErr } = await admin
    .from("restaurants")
    .insert({
      organization_id: profile.organization_id,
      name: cleanName,
      slug,
      logo_url: input.logoUrl || null,
      phone: input.phone.trim() || null,
      address: input.address.trim() || null,
      is_active: true,
    })
    .select()
    .single();

  if (branchErr || !branch) {
    return { ok: false, error: branchErr?.message || "Failed to create branch." };
  }

  await admin
    .from("owner_restaurants")
    .insert({ user_id: userId, restaurant_id: branch.id });

  // Create starter tables (default 5, capped 1..30)
  const count = Math.min(30, Math.max(1, Number(input.tableCount) || 5));
  const tablesToInsert = Array.from({ length: count }, (_, idx) => ({
    restaurant_id: branch.id,
    label: `Table ${idx + 1}`,
    is_active: true,
    is_open: false,
  }));
  await admin.from("tables").insert(tablesToInsert);

  // Menu setup: either copy from an existing branch OR insert custom initial menu items
  if (input.copyFromRestaurantId) {
    const { data: sourceBranch } = await admin
      .from("restaurants")
      .select("id")
      .eq("id", input.copyFromRestaurantId)
      .eq("organization_id", profile.organization_id)
      .maybeSingle();

    if (sourceBranch) {
      const [{ data: srcCats }, { data: srcItems }] = await Promise.all([
        admin
          .from("categories")
          .select("*")
          .eq("restaurant_id", sourceBranch.id)
          .order("sort_order"),
        admin
          .from("menu_items")
          .select("*")
          .eq("restaurant_id", sourceBranch.id),
      ]);

      const catIdMap = new Map<string, string>();
      if (srcCats && srcCats.length > 0) {
        for (const c of srcCats) {
          const { data: newCat } = await admin
            .from("categories")
            .insert({
              restaurant_id: branch.id,
              name: c.name,
              sort_order: c.sort_order,
            })
            .select()
            .single();
          if (newCat) catIdMap.set(c.id, newCat.id);
        }
      }

      if (srcItems && srcItems.length > 0) {
        await admin.from("menu_items").insert(
          srcItems.map((m) => ({
            restaurant_id: branch.id,
            category_id: m.category_id ? catIdMap.get(m.category_id) || null : null,
            name: m.name,
            price: m.price,
            photo_url: m.photo_url,
            is_available: m.is_available,
          }))
        );
      }
    }
  } else if (input.initialMenu && input.initialMenu.length > 0) {
    const validItems = input.initialMenu.filter(
      (m) => m.name.trim() && Number(m.price) >= 0
    );
    if (validItems.length > 0) {
      const categoryNames = Array.from(
        new Set(validItems.map((m) => m.category.trim() || "Main Menu"))
      );
      const { data: createdCats } = await admin
        .from("categories")
        .insert(
          categoryNames.map((cat, idx) => ({
            restaurant_id: branch.id,
            name: cat,
            sort_order: idx + 1,
          }))
        )
        .select();

      const catMap = new Map<string, string>();
      (createdCats || []).forEach((c) => catMap.set(c.name, c.id));

      await admin.from("menu_items").insert(
        validItems.map((m) => ({
          restaurant_id: branch.id,
          category_id: catMap.get(m.category.trim() || "Main Menu") || null,
          name: m.name.trim(),
          price: Number(m.price),
          is_available: true,
        }))
      );
    }
  }

  // Optional initial staff login for this branch
  let createdStaff: Profile | null = null;
  if (input.initialStaff) {
    const s = input.initialStaff;
    const cleanEmail = s.email.trim().toLowerCase();
    const cleanStaffName = s.fullName.trim();

    const { data: staffUser, error: staffAuthErr } =
      await admin.auth.admin.createUser({
        email: cleanEmail,
        password: s.password,
        email_confirm: true,
        user_metadata: { full_name: cleanStaffName },
      });

    if (staffAuthErr || !staffUser.user) {
      return {
        ok: true,
        branch,
        staffWarning:
          staffAuthErr?.message ||
          "Branch created, but staff login creation failed.",
      };
    }

    const { data: staffProf } = await admin
      .from("profiles")
      .insert({
        id: staffUser.user.id,
        role: s.role,
        organization_id: profile.organization_id,
        restaurant_id: branch.id,
        full_name: cleanStaffName,
        email: cleanEmail,
      })
      .select()
      .single<Profile>();

    if (staffProf) createdStaff = staffProf;
  }

  revalidatePath("/owner");
  revalidatePath("/admin");
  return { ok: true, branch, staff: createdStaff };
}

export async function updateBranchDetailsAction(input: {
  restaurantId: string;
  name: string;
  phone: string;
  address: string;
  logoUrl?: string | null;
}) {
  const { profile } = await assertOwner();
  const admin = createAdminClient();

  const cleanName = input.name.trim();
  if (!cleanName) {
    return { ok: false, error: "Branch name is required." };
  }

  const updatePayload: {
    name: string;
    phone: string | null;
    address: string | null;
    logo_url?: string | null;
  } = {
    name: cleanName,
    phone: input.phone.trim() || null,
    address: input.address.trim() || null,
  };

  if (input.logoUrl !== undefined) {
    updatePayload.logo_url = input.logoUrl;
  }

  const { data: branch, error } = await admin
    .from("restaurants")
    .update(updatePayload)
    .eq("id", input.restaurantId)
    .eq("organization_id", profile.organization_id)
    .select()
    .single();

  if (error || !branch) {
    return { ok: false, error: error?.message || "Failed to update branch." };
  }

  revalidatePath("/owner");
  revalidatePath("/kitchen");
  revalidatePath("/admin");
  return { ok: true, branch };
}

export async function toggleBranchActiveAction(
  restaurantId: string,
  nextActive: boolean
) {
  const { profile } = await assertOwner();
  const admin = createAdminClient();

  const { data: branch, error } = await admin
    .from("restaurants")
    .update({ is_active: nextActive })
    .eq("id", restaurantId)
    .eq("organization_id", profile.organization_id)
    .select()
    .single();

  if (error || !branch) {
    return { ok: false, error: error?.message || "Failed to update branch." };
  }

  revalidatePath("/owner");
  revalidatePath("/kitchen");
  return { ok: true, branch };
}

export async function createBranchStaffAction(input: {
  restaurantId: string;
  role: "branch_manager" | "kitchen_staff";
  fullName: string;
  email: string;
  password: string;
}) {
  const { profile } = await assertOwner();
  const admin = createAdminClient();

  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim();
  if (!cleanName || !cleanEmail || input.password.length < 6) {
    return {
      ok: false,
      error: "Name, email, and password (min 6 chars) are required.",
    };
  }

  if (input.role !== "branch_manager" && input.role !== "kitchen_staff") {
    return { ok: false, error: "Invalid staff role." };
  }

  const { data: branch } = await admin
    .from("restaurants")
    .select("id")
    .eq("id", input.restaurantId)
    .eq("organization_id", profile.organization_id)
    .maybeSingle();

  if (!branch) {
    return { ok: false, error: "Branch not found in your organization." };
  }

  const { data: createdUser, error: authErr } =
    await admin.auth.admin.createUser({
      email: cleanEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: cleanName },
    });

  if (authErr || !createdUser.user) {
    return {
      ok: false,
      error: authErr?.message || "Failed to create staff account.",
    };
  }

  const { data: staffProfile, error: profErr } = await admin
    .from("profiles")
    .insert({
      id: createdUser.user.id,
      role: input.role,
      organization_id: profile.organization_id,
      restaurant_id: branch.id,
      full_name: cleanName,
      email: cleanEmail,
    })
    .select()
    .single();

  if (profErr || !staffProfile) {
    await admin.auth.admin.deleteUser(createdUser.user.id);
    return { ok: false, error: profErr?.message || "Failed to save staff profile." };
  }

  revalidatePath("/owner");
  return { ok: true, staff: staffProfile };
}

export async function updateBranchStaffAction(input: {
  staffUserId: string;
  restaurantId?: string;
  role?: "branch_manager" | "kitchen_staff";
  fullName: string;
  email: string;
  newPassword?: string;
}) {
  const { profile } = await assertOwner();
  const admin = createAdminClient();

  const cleanName = input.fullName.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanPass = (input.newPassword || "").trim();

  if (!cleanName || !cleanEmail) {
    return { ok: false, error: "Name and email are required." };
  }
  if (cleanPass && cleanPass.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }

  const { data: existing } = await admin
    .from("profiles")
    .select("*")
    .eq("id", input.staffUserId)
    .eq("organization_id", profile.organization_id)
    .in("role", ["branch_manager", "kitchen_staff"])
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "Staff account not found." };
  }

  if (input.restaurantId) {
    const { data: branchCheck } = await admin
      .from("restaurants")
      .select("id")
      .eq("id", input.restaurantId)
      .eq("organization_id", profile.organization_id)
      .maybeSingle();
    if (!branchCheck) {
      return { ok: false, error: "Selected branch not found." };
    }
  }

  const authUpdate: {
    email: string;
    email_confirm: boolean;
    password?: string;
    user_metadata: { full_name: string };
  } = {
    email: cleanEmail,
    email_confirm: true,
    user_metadata: { full_name: cleanName },
  };
  if (cleanPass) authUpdate.password = cleanPass;

  const { error: authErr } = await admin.auth.admin.updateUserById(
    input.staffUserId,
    authUpdate
  );
  if (authErr) return { ok: false, error: authErr.message };

  const profUpdate: {
    full_name: string;
    email: string;
    restaurant_id?: string;
    role?: "branch_manager" | "kitchen_staff";
  } = {
    full_name: cleanName,
    email: cleanEmail,
  };
  if (input.restaurantId) profUpdate.restaurant_id = input.restaurantId;
  if (input.role === "branch_manager" || input.role === "kitchen_staff") {
    profUpdate.role = input.role;
  }

  const { data: updated, error: profErr } = await admin
    .from("profiles")
    .update(profUpdate)
    .eq("id", input.staffUserId)
    .select()
    .single();

  if (profErr) return { ok: false, error: profErr.message };

  revalidatePath("/owner");
  return { ok: true, staff: updated };
}

export async function deleteBranchStaffAction(staffUserId: string) {
  const { profile } = await assertOwner();
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("id", staffUserId)
    .eq("organization_id", profile.organization_id)
    .in("role", ["branch_manager", "kitchen_staff"])
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "Staff account not found." };
  }

  await admin.from("profiles").delete().eq("id", staffUserId);
  await admin.auth.admin.deleteUser(staffUserId);

  revalidatePath("/owner");
  return { ok: true };
}
