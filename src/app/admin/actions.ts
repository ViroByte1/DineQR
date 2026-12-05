"use server";

import { revalidatePath } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";
import { validateEmailAddress, validatePhoneNumber } from "@/lib/validation";
import type { RecoveryStatus } from "@/types/database";

async function assertSuperAdmin(): Promise<{ id: string; email: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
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

  return { id: user.id, email: user.email };
}

export interface InitialBranchMenuInput {
  category: string;
  name: string;
  price: number;
}

export async function createOwnerOrganizationAction(input: {
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerSecondaryPhone?: string;
  tempPassword: string;
  monthlyFee: number;
  paymentStatus: RecoveryStatus;
  nextDueDate: string;
  paymentNote: string;
  createFirstBranch: boolean;
  branchName: string;
  branchPhone: string;
  branchAddress: string;
  branchLogoUrl?: string | null;
  tableCount?: number;
  initialMenu?: InitialBranchMenuInput[];
}) {
  await assertSuperAdmin();
  const admin = createAdminClient();

  const cleanBusiness = input.businessName.trim();
  const cleanEmail = input.ownerEmail.trim().toLowerCase();
  const cleanOwnerName = input.ownerName.trim() || "Owner";

  if (!cleanBusiness || !cleanEmail || input.tempPassword.length < 6) {
    return {
      ok: false,
      error: "Business name, owner email, and password (min 6 chars) are required.",
    };
  }

  const emailErr = validateEmailAddress(cleanEmail);
  if (emailErr) return { ok: false, error: emailErr };

  const p1Err = validatePhoneNumber(input.ownerPhone, true);
  if (p1Err) return { ok: false, error: `Owner Phone 1: ${p1Err}` };

  const p2Err = validatePhoneNumber(input.ownerSecondaryPhone || "", false);
  if (p2Err) return { ok: false, error: `Owner Phone 2: ${p2Err}` };

  if (input.createFirstBranch) {
    const bpErr = validatePhoneNumber(input.branchPhone, false);
    if (bpErr) return { ok: false, error: `Branch Phone: ${bpErr}` };
  }

  // 1. Create Auth user for Owner
  const { data: createdUser, error: authErr } =
    await admin.auth.admin.createUser({
      email: cleanEmail,
      password: input.tempPassword,
      email_confirm: true,
      user_metadata: { full_name: cleanOwnerName },
    });

  if (authErr || !createdUser.user) {
    return {
      ok: false,
      error: authErr?.message || "Failed to create owner account.",
    };
  }

  const ownerId = createdUser.user.id;

  // 2. Create Organization (with payment/recovery details)
  const cleanMonthlyFee = Math.max(0, Number(input.monthlyFee) || 0);
  const initialPaidAmount =
    input.paymentStatus === "paid" ? cleanMonthlyFee : 0;

  const { data: organization, error: orgErr } = await admin
    .from("organizations")
    .insert({
      owner_user_id: ownerId,
      business_name: cleanBusiness,
      owner_phone: input.ownerPhone.trim() || null,
      owner_secondary_phone: (input.ownerSecondaryPhone || "").trim() || null,
      monthly_fee: cleanMonthlyFee,
      paid_amount: initialPaidAmount,
      payment_status: input.paymentStatus || "paid",
      next_due_date: input.nextDueDate || null,
      last_paid_at:
        input.paymentStatus === "paid" ? new Date().toISOString() : null,
      payment_note: input.paymentNote.trim() || null,
      is_active: true,
    })
    .select()
    .single();

  if (orgErr || !organization) {
    await admin.auth.admin.deleteUser(ownerId);
    return {
      ok: false,
      error: orgErr?.message || "Failed to create organization.",
    };
  }

  let createdBranch = null;

  // 3. Optionally create initial branch + 5 starter tables
  if (input.createFirstBranch) {
    const bName = input.branchName.trim() || cleanBusiness;
    const baseSlug = slugify(bName) || "restaurant";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    const { data: branch, error: branchErr } = await admin
      .from("restaurants")
      .insert({
        organization_id: organization.id,
        name: bName,
        slug,
        logo_url: input.branchLogoUrl || null,
        address: input.branchAddress.trim() || null,
        phone: input.branchPhone.trim() || null,
        is_active: true,
      })
      .select()
      .single();

    if (branchErr || !branch) {
      await admin.from("organizations").delete().eq("id", organization.id);
      await admin.auth.admin.deleteUser(ownerId);
      return {
        ok: false,
        error: branchErr?.message || "Failed to create initial branch.",
      };
    }

    createdBranch = branch;

    const count = Math.min(30, Math.max(1, Number(input.tableCount) || 5));
    const starterTables = Array.from({ length: count }, (_, idx) => ({
      restaurant_id: branch.id,
      label: `Table ${idx + 1}`,
      is_active: true,
      is_open: false,
    }));
    await admin.from("tables").insert(starterTables);

    if (input.initialMenu && input.initialMenu.length > 0) {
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
  }

  // 4. Create Owner Profile
  const { data: ownerProfile, error: profErr } = await admin
    .from("profiles")
    .insert({
      id: ownerId,
      role: "owner",
      organization_id: organization.id,
      restaurant_id: createdBranch ? createdBranch.id : null,
      full_name: cleanOwnerName,
      email: cleanEmail,
    })
    .select()
    .single();

  if (profErr) {
    if (createdBranch) {
      await admin.from("restaurants").delete().eq("id", createdBranch.id);
    }
    await admin.from("organizations").delete().eq("id", organization.id);
    await admin.auth.admin.deleteUser(ownerId);
    return { ok: false, error: profErr.message };
  }

  if (createdBranch) {
    await admin
      .from("owner_restaurants")
      .insert({ user_id: ownerId, restaurant_id: createdBranch.id });
  }

  revalidatePath("/admin");
  return {
    ok: true,
    organization,
    ownerProfile,
    branch: createdBranch,
  };
}

export async function updateOwnerAndRecoveryAction(input: {
  organizationId: string;
  businessName: string;
  ownerPhone?: string;
  ownerSecondaryPhone?: string;
  monthlyFee: number;
  paidAmount?: number;
  paymentStatus: RecoveryStatus;
  nextDueDate: string;
  paymentNote: string;
  ownerUserId?: string;
  ownerName?: string;
  ownerEmail?: string;
  newPassword?: string;
}) {
  await assertSuperAdmin();
  const admin = createAdminClient();

  const cleanBusiness = input.businessName.trim();
  if (!cleanBusiness) {
    return { ok: false, error: "Business name is required." };
  }

  const p1Err = validatePhoneNumber(input.ownerPhone || "", true);
  if (p1Err) return { ok: false, error: `Owner Phone 1: ${p1Err}` };

  const p2Err = validatePhoneNumber(input.ownerSecondaryPhone || "", false);
  if (p2Err) return { ok: false, error: `Owner Phone 2: ${p2Err}` };

  const cleanMonthlyFee = Math.max(0, Number(input.monthlyFee) || 0);
  const cleanPaidAmount =
    input.paymentStatus === "paid"
      ? cleanMonthlyFee
      : Math.min(cleanMonthlyFee, Math.max(0, Number(input.paidAmount ?? 0) || 0));

  const orgUpdate: {
    business_name: string;
    owner_phone: string | null;
    owner_secondary_phone: string | null;
    monthly_fee: number;
    paid_amount: number;
    payment_status: RecoveryStatus;
    next_due_date: string | null;
    payment_note: string | null;
    last_paid_at?: string;
  } = {
    business_name: cleanBusiness,
    owner_phone: (input.ownerPhone || "").trim() || null,
    owner_secondary_phone: (input.ownerSecondaryPhone || "").trim() || null,
    monthly_fee: cleanMonthlyFee,
    paid_amount: cleanPaidAmount,
    payment_status: input.paymentStatus,
    next_due_date: input.nextDueDate || null,
    payment_note: input.paymentNote.trim() || null,
  };

  if (input.paymentStatus === "paid") {
    orgUpdate.last_paid_at = new Date().toISOString();
  }

  const { data: organization, error: orgErr } = await admin
    .from("organizations")
    .update(orgUpdate)
    .eq("id", input.organizationId)
    .select()
    .single();

  if (orgErr || !organization) {
    return {
      ok: false,
      error: orgErr?.message || "Failed to update organization.",
    };
  }

  let ownerProfile = null;
  if (input.ownerUserId) {
    const cleanName = (input.ownerName || "").trim();
    const cleanEmail = (input.ownerEmail || "").trim().toLowerCase();
    const cleanPass = (input.newPassword || "").trim();

    if (!cleanName || !cleanEmail) {
      return { ok: false, error: "Owner name and email are required." };
    }
    if (cleanPass && cleanPass.length < 6) {
      return {
        ok: false,
        error: "New password must be at least 6 characters.",
      };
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
      input.ownerUserId,
      authUpdate
    );
    if (authErr) return { ok: false, error: authErr.message };

    const { data: prof, error: profErr } = await admin
      .from("profiles")
      .update({ full_name: cleanName, email: cleanEmail })
      .eq("id", input.ownerUserId)
      .select()
      .single();

    if (profErr) return { ok: false, error: profErr.message };
    ownerProfile = prof;
  }

  revalidatePath("/admin");
  return { ok: true, organization, ownerProfile };
}

export async function markOrganizationPaidAction(organizationId: string) {
  await assertSuperAdmin();
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("organizations")
    .select("monthly_fee")
    .eq("id", organizationId)
    .single();

  const nextMonth = new Date();
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  const nextDue = nextMonth.toISOString().slice(0, 10);

  const { data: organization, error } = await admin
    .from("organizations")
    .update({
      payment_status: "paid",
      paid_amount: Number(existing?.monthly_fee || 0),
      last_paid_at: new Date().toISOString(),
      next_due_date: nextDue,
    })
    .eq("id", organizationId)
    .select()
    .single();

  if (error || !organization) {
    return { ok: false, error: error?.message || "Failed to mark as paid." };
  }

  revalidatePath("/admin");
  return { ok: true, organization };
}

export async function toggleOrganizationActiveAction(
  organizationId: string,
  nextActive: boolean
) {
  await assertSuperAdmin();
  const admin = createAdminClient();

  const { data: organization, error } = await admin
    .from("organizations")
    .update({ is_active: nextActive })
    .eq("id", organizationId)
    .select()
    .single();

  if (error || !organization) {
    return { ok: false, error: error?.message || "Failed to update status." };
  }

  revalidatePath("/admin");
  revalidatePath("/owner");
  revalidatePath("/kitchen");
  return { ok: true, organization };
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
    organization_id: null,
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

export async function deleteOwnerOrganizationAction(input: {
  organizationId: string;
  adminPassword: string;
}) {
  const superAdmin = await assertSuperAdmin();

  if (!input.organizationId || !input.adminPassword) {
    return {
      ok: false,
      error: "Please enter your Super Admin password to confirm deletion.",
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return { ok: false, error: "Supabase configuration is missing." };
  }

  // Verify the currently logged-in Super Admin's password without disturbing cookies
  const verifier = createSupabaseJsClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: verifyData, error: verifyErr } =
    await verifier.auth.signInWithPassword({
      email: superAdmin.email,
      password: input.adminPassword,
    });

  if (verifyErr || !verifyData.user || verifyData.user.id !== superAdmin.id) {
    return {
      ok: false,
      error: "Incorrect Super Admin password. Deletion cancelled.",
    };
  }

  const admin = createAdminClient();

  // 1. Collect all branches belonging to this organization
  const { data: orgBranches } = await admin
    .from("restaurants")
    .select("id")
    .eq("organization_id", input.organizationId);

  const { data: orgRow } = await admin
    .from("organizations")
    .select("owner_user_id")
    .eq("id", input.organizationId)
    .maybeSingle();

  const branchIds = new Set<string>((orgBranches || []).map((b) => b.id));

  if (orgRow?.owner_user_id) {
    const { data: ownerLinks } = await admin
      .from("owner_restaurants")
      .select("restaurant_id")
      .eq("user_id", orgRow.owner_user_id);
    (ownerLinks || []).forEach((l) => branchIds.add(l.restaurant_id));
  }

  const branchIdList = Array.from(branchIds);

  // 2. Collect all owner + branch staff user IDs (never touch super_admin accounts)
  const { data: orgProfiles } = await admin
    .from("profiles")
    .select("id, role")
    .eq("organization_id", input.organizationId)
    .neq("role", "super_admin");

  const userIdsToDelete = new Set<string>(
    (orgProfiles || []).map((p) => p.id)
  );
  if (orgRow?.owner_user_id && orgRow.owner_user_id !== superAdmin.id) {
    userIdsToDelete.add(orgRow.owner_user_id);
  }

  // 3. Delete orders first (because orders.table_id is ON DELETE RESTRICT)
  if (branchIdList.length > 0) {
    const { error: ordErr } = await admin
      .from("orders")
      .delete()
      .in("restaurant_id", branchIdList);
    if (ordErr) {
      return { ok: false, error: `Failed to delete orders: ${ordErr.message}` };
    }

    // 4. Delete all branches (cascades tables, categories, menu_items, menu_changes, owner_restaurants)
    const { error: restErr } = await admin
      .from("restaurants")
      .delete()
      .in("id", branchIdList);
    if (restErr) {
      return {
        ok: false,
        error: `Failed to delete branches: ${restErr.message}`,
      };
    }
  }

  // 5. Delete organization record
  const { error: orgDelErr } = await admin
    .from("organizations")
    .delete()
    .eq("id", input.organizationId);

  if (orgDelErr) {
    return {
      ok: false,
      error: `Failed to delete organization: ${orgDelErr.message}`,
    };
  }

  // 6. Delete owner & all branch staff profiles + auth accounts
  for (const uid of userIdsToDelete) {
    await admin.from("profiles").delete().eq("id", uid);
    await admin.auth.admin.deleteUser(uid);
  }

  revalidatePath("/admin");
  revalidatePath("/owner");
  revalidatePath("/kitchen");
  return { ok: true, deletedBranchesCount: branchIdList.length };
}

export async function addBranchToOrganizationAction(input: {
  organizationId: string;
  branchName: string;
  branchPhone: string;
  branchAddress: string;
  logoUrl?: string | null;
  tableCount?: number;
  copyFromRestaurantId?: string;
  extraMonthlyFee: number;
  paymentStatus: RecoveryStatus;
  nextDueDate?: string;
  paymentNote?: string;
}) {
  await assertSuperAdmin();
  const admin = createAdminClient();

  const cleanName = input.branchName.trim();
  if (!input.organizationId || !cleanName) {
    return {
      ok: false,
      error: "Owner organization and branch name are required.",
    };
  }

  const branchPhoneErr = validatePhoneNumber(input.branchPhone, false);
  if (branchPhoneErr) {
    return { ok: false, error: `Branch Phone: ${branchPhoneErr}` };
  }

  const { data: org, error: orgFetchErr } = await admin
    .from("organizations")
    .select("*")
    .eq("id", input.organizationId)
    .single();

  if (orgFetchErr || !org) {
    return {
      ok: false,
      error: orgFetchErr?.message || "Organization not found.",
    };
  }

  const baseSlug = slugify(cleanName) || "branch";
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data: branch, error: branchErr } = await admin
    .from("restaurants")
    .insert({
      organization_id: org.id,
      name: cleanName,
      slug,
      logo_url: input.logoUrl || null,
      phone: input.branchPhone.trim() || null,
      address: input.branchAddress.trim() || null,
      is_active: true,
    })
    .select()
    .single();

  if (branchErr || !branch) {
    return {
      ok: false,
      error: branchErr?.message || "Failed to create sub-branch.",
    };
  }

  if (org.owner_user_id) {
    await admin
      .from("owner_restaurants")
      .upsert(
        { user_id: org.owner_user_id, restaurant_id: branch.id },
        { onConflict: "user_id,restaurant_id" }
      );

    await admin
      .from("profiles")
      .update({ restaurant_id: branch.id })
      .eq("id", org.owner_user_id)
      .is("restaurant_id", null);
  }

  // Starter tables (1..30)
  const count = Math.min(30, Math.max(1, Number(input.tableCount) || 5));
  const tablesToInsert = Array.from({ length: count }, (_, idx) => ({
    restaurant_id: branch.id,
    label: `Table ${idx + 1}`,
    is_active: true,
    is_open: false,
  }));
  await admin.from("tables").insert(tablesToInsert);

  // Optional menu copy from another branch in the same organization
  if (input.copyFromRestaurantId) {
    const { data: srcBranch } = await admin
      .from("restaurants")
      .select("id")
      .eq("id", input.copyFromRestaurantId)
      .eq("organization_id", org.id)
      .maybeSingle();

    if (srcBranch) {
      const [{ data: srcCats }, { data: srcItems }] = await Promise.all([
        admin
          .from("categories")
          .select("*")
          .eq("restaurant_id", srcBranch.id)
          .order("sort_order"),
        admin
          .from("menu_items")
          .select("*")
          .eq("restaurant_id", srcBranch.id),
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
            category_id: m.category_id
              ? catIdMap.get(m.category_id) || null
              : null,
            name: m.name,
            price: m.price,
            photo_url: m.photo_url,
            is_available: m.is_available,
          }))
        );
      }
    }
  }

  // Update monthly fee & billing recovery tracking (preserving prior paid_amount)
  const extraFee = Math.max(0, Number(input.extraMonthlyFee) || 0);
  const prevTotal = Number(org.monthly_fee || 0);
  const prevPaid =
    typeof org.paid_amount === "number"
      ? Number(org.paid_amount)
      : org.payment_status === "paid"
      ? prevTotal
      : 0;

  const updatedMonthlyFee = Math.max(0, prevTotal + extraFee);
  const updatedPaidAmount =
    input.paymentStatus === "paid"
      ? Math.min(updatedMonthlyFee, prevPaid + extraFee)
      : Math.min(updatedMonthlyFee, prevPaid);

  const remainingDue = Math.max(0, updatedMonthlyFee - updatedPaidAmount);
  const nextStatus: RecoveryStatus =
    remainingDue <= 0
      ? "paid"
      : input.paymentStatus === "overdue"
      ? "overdue"
      : "pending";

  const autoNote =
    extraFee > 0
      ? `Added ${cleanName} (+Rs. ${extraFee.toLocaleString("en-PK")}/mo)`
      : `Added ${cleanName}`;
  const cleanNote = (input.paymentNote || "").trim() || autoNote;

  const orgUpdate: {
    monthly_fee: number;
    paid_amount: number;
    payment_status: RecoveryStatus;
    payment_note: string | null;
    next_due_date?: string | null;
    last_paid_at?: string;
  } = {
    monthly_fee: updatedMonthlyFee,
    paid_amount: updatedPaidAmount,
    payment_status: nextStatus,
    payment_note: cleanNote,
  };

  if (input.nextDueDate) {
    orgUpdate.next_due_date = input.nextDueDate;
  }
  if (nextStatus === "paid") {
    orgUpdate.last_paid_at = new Date().toISOString();
  }

  const { data: updatedOrg, error: orgUpdErr } = await admin
    .from("organizations")
    .update(orgUpdate)
    .eq("id", org.id)
    .select()
    .single();

  if (orgUpdErr) {
    return { ok: false, error: orgUpdErr.message };
  }

  revalidatePath("/admin");
  revalidatePath("/owner");
  revalidatePath("/kitchen");
  return { ok: true, branch, organization: updatedOrg };
}

export async function toggleBranchActiveByAdminAction(
  restaurantId: string,
  nextActive: boolean
) {
  await assertSuperAdmin();
  const admin = createAdminClient();

  const { data: branch, error } = await admin
    .from("restaurants")
    .update({ is_active: nextActive })
    .eq("id", restaurantId)
    .select()
    .single();

  if (error || !branch) {
    return { ok: false, error: error?.message || "Failed to update branch." };
  }

  revalidatePath("/admin");
  revalidatePath("/owner");
  revalidatePath("/kitchen");
  return { ok: true, branch };
}
