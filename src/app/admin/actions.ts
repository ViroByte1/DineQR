"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";

async function assertSuperAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized: Please sign in.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "super_admin") {
    throw new Error("Forbidden: Super Admin access required.");
  }

  return user.id;
}

export interface InitialMenuInput {
  category: string;
  name: string;
  price: number;
}

export async function createRestaurantWithOwnerAction(input: {
  name: string;
  address: string;
  phone: string;
  logoUrl: string | null;
  existingOwnerId?: string;
  ownerName: string;
  ownerEmail: string;
  tempPassword: string;
  initialMenu: InitialMenuInput[];
}) {
  await assertSuperAdmin();
  const admin = createAdminClient();

  const cleanName = input.name.trim();
  if (!cleanName) {
    return { ok: false, error: "Restaurant name is required." };
  }

  let ownerId = input.existingOwnerId?.trim() || "";
  let createdNewAuthUser = false;
  let ownerProfile = null;

  if (!ownerId) {
    const cleanEmail = input.ownerEmail.trim().toLowerCase();
    if (!cleanEmail || input.tempPassword.length < 6) {
      return {
        ok: false,
        error: "Owner email and password (min 6 chars) are required.",
      };
    }

    const { data: createdUser, error: authErr } =
      await admin.auth.admin.createUser({
        email: cleanEmail,
        password: input.tempPassword,
        email_confirm: true,
        user_metadata: { full_name: input.ownerName.trim() },
      });

    if (authErr || !createdUser.user) {
      return {
        ok: false,
        error: authErr?.message || "Failed to create owner auth account.",
      };
    }

    ownerId = createdUser.user.id;
    createdNewAuthUser = true;
  }

  const baseSlug = slugify(cleanName) || "restaurant";
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data: restaurant, error: restErr } = await admin
    .from("restaurants")
    .insert({
      name: cleanName,
      slug,
      logo_url: input.logoUrl,
      address: input.address.trim() || null,
      phone: input.phone.trim() || null,
      is_active: true,
    })
    .select()
    .single();

  if (restErr || !restaurant) {
    if (createdNewAuthUser) await admin.auth.admin.deleteUser(ownerId);
    return {
      ok: false,
      error: restErr?.message || "Failed to create restaurant.",
    };
  }

  if (createdNewAuthUser) {
    const { data: prof, error: profErr } = await admin
      .from("profiles")
      .insert({
        id: ownerId,
        role: "owner",
        restaurant_id: restaurant.id,
        full_name: input.ownerName.trim() || "Owner",
        email: input.ownerEmail.trim().toLowerCase(),
      })
      .select()
      .single();

    if (profErr) {
      await admin.from("restaurants").delete().eq("id", restaurant.id);
      await admin.auth.admin.deleteUser(ownerId);
      return { ok: false, error: profErr.message };
    }
    ownerProfile = prof;
  } else {
    // Ensure existing owner has restaurant_id set if null
    await admin
      .from("profiles")
      .update({ restaurant_id: restaurant.id })
      .eq("id", ownerId)
      .is("restaurant_id", null);
  }

  // Link owner -> restaurant in owner_restaurants (supports multi-branch food chains)
  const { error: linkErr } = await admin
    .from("owner_restaurants")
    .insert({ user_id: ownerId, restaurant_id: restaurant.id });

  if (linkErr) {
    await admin.from("restaurants").delete().eq("id", restaurant.id);
    if (createdNewAuthUser) await admin.auth.admin.deleteUser(ownerId);
    return { ok: false, error: linkErr.message };
  }

  await admin.from("tables").insert([
    { restaurant_id: restaurant.id, label: "Table 1", is_active: true, is_open: false },
    { restaurant_id: restaurant.id, label: "Table 2", is_active: true, is_open: false },
    { restaurant_id: restaurant.id, label: "Table 3", is_active: true, is_open: false },
    { restaurant_id: restaurant.id, label: "Table 4", is_active: true, is_open: false },
    { restaurant_id: restaurant.id, label: "Table 5", is_active: true, is_open: false },
  ]);

  const validItems = (input.initialMenu || []).filter(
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
          restaurant_id: restaurant.id,
          name: cat,
          sort_order: idx + 1,
        }))
      )
      .select();

    const catMap = new Map<string, string>();
    (createdCats || []).forEach((c) => catMap.set(c.name, c.id));

    await admin.from("menu_items").insert(
      validItems.map((m) => ({
        restaurant_id: restaurant.id,
        category_id: catMap.get(m.category.trim() || "Main Menu") || null,
        name: m.name.trim(),
        price: Number(m.price),
        is_available: true,
      }))
    );
  }

  revalidatePath("/admin");
  return {
    ok: true,
    restaurant,
    ownerProfile,
    linkedOwnerId: ownerId,
  };
}

export async function createSuperAdminAction(input: {
  fullName: string;
  email: string;
  password: string;
}) {
  await assertSuperAdmin();
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || input.password.length < 6) {
    return {
      ok: false,
      error: "Email and password (min 6 characters) are required.",
    };
  }

  const admin = createAdminClient();
  const { data: createdUser, error: authErr } =
    await admin.auth.admin.createUser({
      email: cleanEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.fullName.trim() },
    });

  if (authErr || !createdUser.user) {
    return {
      ok: false,
      error: authErr?.message || "Failed to create super admin user.",
    };
  }

  const { error: profErr } = await admin.from("profiles").insert({
    id: createdUser.user.id,
    role: "super_admin",
    restaurant_id: null,
    full_name: input.fullName.trim() || "Platform Admin",
    email: cleanEmail,
  });

  if (profErr) {
    await admin.auth.admin.deleteUser(createdUser.user.id);
    return { ok: false, error: profErr.message };
  }

  revalidatePath("/admin");
  return { ok: true };
}

export async function resetOwnerPasswordAction(
  ownerUserId: string,
  newPassword: string
) {
  await assertSuperAdmin();

  if (!ownerUserId || newPassword.length < 6) {
    return {
      ok: false,
      error: "Password must be at least 6 characters.",
    };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(ownerUserId, {
    password: newPassword,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
