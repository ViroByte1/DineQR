-- ============================================================
-- Seed Demo Data:
-- 1 restaurant, 5 tables, 3 categories, 10 menu items
-- Run AFTER schema.sql and AFTER creating your 2 Auth users
-- (super_admin + owner) in Supabase Authentication -> Users.
-- Replace the two placeholder UUIDs below with your real User UUIDs!
-- ============================================================

do $$
declare
  v_super_admin_uid uuid := 'e9eff184-dbaf-449e-aaf9-48f073964476'; -- Super Admin auth.users.id
  v_owner_uid uuid       := '00000000-0000-0000-0000-000000000002'; -- Optional: replace if you also want an owner for the seeded restaurant
  v_rest_id uuid;
  v_cat_bbq uuid;
  v_cat_burgers uuid;
  v_cat_drinks uuid;
begin
  -- 1. Restaurant
  insert into public.restaurants (name, slug, address, phone, is_active)
  values ('Lahore Spice House', 'lahore-spice-house', 'Main Raiwind Road, Lahore', '+92 300 1234567', true)
  on conflict (slug) do update set name = excluded.name
  returning id into v_rest_id;

  -- 2. Profiles (only if those auth users exist)
  if exists (select 1 from auth.users where id = v_super_admin_uid) then
    insert into public.profiles (id, role, restaurant_id, full_name, email)
    select id, 'super_admin', null, 'Platform Admin', email
    from auth.users where id = v_super_admin_uid
    on conflict (id) do update set role = 'super_admin', restaurant_id = null;
  end if;

  if exists (select 1 from auth.users where id = v_owner_uid) then
    insert into public.profiles (id, role, restaurant_id, full_name, email)
    select id, 'owner', v_rest_id, 'Usman Tariq', email
    from auth.users where id = v_owner_uid
    on conflict (id) do update set role = 'owner', restaurant_id = v_rest_id;

    insert into public.owner_restaurants (user_id, restaurant_id)
    values (v_owner_uid, v_rest_id)
    on conflict do nothing;
  end if;

  -- 3. 5 Tables (Table 1 & 2 opened by default so you can scan immediately)
  if not exists (select 1 from public.tables where restaurant_id = v_rest_id) then
    insert into public.tables (restaurant_id, label, is_active, is_open) values
      (v_rest_id, 'Table 1', true, true),
      (v_rest_id, 'Table 2', true, true),
      (v_rest_id, 'Table 3', true, false),
      (v_rest_id, 'Table 4', true, false),
      (v_rest_id, 'Table 5', true, false);
  end if;

  -- 4. 3 Categories
  if not exists (select 1 from public.categories where restaurant_id = v_rest_id) then
    insert into public.categories (restaurant_id, name, sort_order)
    values (v_rest_id, 'Karahi & BBQ', 1) returning id into v_cat_bbq;

    insert into public.categories (restaurant_id, name, sort_order)
    values (v_rest_id, 'Burgers & Rice', 2) returning id into v_cat_burgers;

    insert into public.categories (restaurant_id, name, sort_order)
    values (v_rest_id, 'Drinks & Chai', 3) returning id into v_cat_drinks;

    -- 5. 10 Menu Items
    insert into public.menu_items (restaurant_id, category_id, name, price, is_available) values
      (v_rest_id, v_cat_bbq, 'Chicken Karahi (Half)', 1450, true),
      (v_rest_id, v_cat_bbq, 'Mutton Karahi (Half)', 2450, true),
      (v_rest_id, v_cat_bbq, 'Chicken Tikka Boti', 680, true),
      (v_rest_id, v_cat_bbq, 'Beef Seekh Kabab (4 pcs)', 620, true),
      (v_rest_id, v_cat_burgers, 'Chicken Biryani', 490, true),
      (v_rest_id, v_cat_burgers, 'Zinger Crunch Burger', 580, true),
      (v_rest_id, v_cat_burgers, 'Club Sandwich & Fries', 650, true),
      (v_rest_id, v_cat_drinks, 'Mint Margarita', 260, true),
      (v_rest_id, v_cat_drinks, 'Fresh Lime Soda', 190, true),
      (v_rest_id, v_cat_drinks, 'Doodh Patti Chai', 150, true);
  end if;
end $$;
