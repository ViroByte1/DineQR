-- ============================================================
-- Migration v2: 4-Role Chain Isolation + Payment Recovery
-- Run this ONCE in Supabase Dashboard -> SQL Editor
-- Safe on existing databases (preserves all existing data).
-- ============================================================

-- 1. Organizations (Owner accounts + subscription payment recovery)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid unique references auth.users(id) on delete set null,
  business_name text not null,
  monthly_fee numeric(10, 2) not null default 0,
  payment_status text not null default 'paid' check (payment_status in ('paid', 'pending', 'overdue')),
  next_due_date date,
  last_paid_at timestamptz,
  payment_note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.restaurants
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;

alter table public.profiles
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;

-- Expand role check constraint to 4 roles
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('super_admin', 'owner', 'branch_manager', 'kitchen_staff'));

-- 2. Backfill organizations for existing owners
do $$
declare
  v_owner record;
  v_org_id uuid;
  v_bname text;
begin
  for v_owner in
    select p.id, p.full_name, p.email, p.restaurant_id, p.organization_id
    from public.profiles p
    where p.role = 'owner' and p.organization_id is null
  loop
    select r.name into v_bname
    from public.restaurants r
    where r.id = v_owner.restaurant_id
    limit 1;

    if v_bname is null then
      select r.name into v_bname
      from public.owner_restaurants orr
      join public.restaurants r on r.id = orr.restaurant_id
      where orr.user_id = v_owner.id
      limit 1;
    end if;

    insert into public.organizations (owner_user_id, business_name, monthly_fee, payment_status, is_active)
    values (v_owner.id, coalesce(v_bname, v_owner.full_name, 'Restaurant Group'), 0, 'paid', true)
    on conflict (owner_user_id) do update set business_name = excluded.business_name
    returning id into v_org_id;

    update public.profiles
    set organization_id = v_org_id
    where id = v_owner.id;

    update public.restaurants
    set organization_id = v_org_id
    where organization_id is null
      and (
        id = v_owner.restaurant_id
        or id in (select restaurant_id from public.owner_restaurants where user_id = v_owner.id)
      );
  end loop;
end $$;

-- 3. Updated helper functions
create or replace function public.my_organization_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select organization_id from public.profiles
  where id = auth.uid()
  limit 1;
$$;

create or replace function public.has_restaurant_access(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1 from public.profiles p
      join public.restaurants r on r.id = p_restaurant_id
      where p.id = auth.uid()
        and p.role = 'owner'
        and (
          (p.organization_id is not null and r.organization_id = p.organization_id)
          or p.restaurant_id = p_restaurant_id
        )
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('branch_manager', 'kitchen_staff')
        and p.restaurant_id = p_restaurant_id
    )
    or exists (
      select 1 from public.owner_restaurants orr
      join public.profiles p on p.id = orr.user_id
      where orr.user_id = auth.uid()
        and p.role = 'owner'
        and orr.restaurant_id = p_restaurant_id
    );
$$;

create or replace function public.can_manage_restaurant(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or (
      public.current_user_role() in ('owner', 'branch_manager')
      and public.has_restaurant_access(p_restaurant_id)
    );
$$;

-- 4. Log menu changes by branch_manager or owner (so Owner can monitor branch updates)
create or replace function public.log_owner_menu_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  v_role := public.current_user_role();
  if v_role in ('owner', 'branch_manager') then
    if tg_op = 'INSERT' then
      insert into public.menu_changes (restaurant_id, menu_item_id, changed_by, old_value, new_value)
      values (
        new.restaurant_id,
        new.id,
        auth.uid(),
        null,
        jsonb_build_object('action', 'created', 'name', new.name, 'price', new.price, 'is_available', new.is_available)
      );
    elsif tg_op = 'UPDATE' then
      if (old.name is distinct from new.name)
         or (old.price is distinct from new.price)
         or (old.is_available is distinct from new.is_available)
         or (old.category_id is distinct from new.category_id) then
        insert into public.menu_changes (restaurant_id, menu_item_id, changed_by, old_value, new_value)
        values (
          new.restaurant_id,
          new.id,
          auth.uid(),
          jsonb_build_object('name', old.name, 'price', old.price, 'is_available', old.is_available),
          jsonb_build_object('name', new.name, 'price', new.price, 'is_available', new.is_available)
        );
      end if;
    elsif tg_op = 'DELETE' then
      insert into public.menu_changes (restaurant_id, menu_item_id, changed_by, old_value, new_value)
      values (
        old.restaurant_id,
        null,
        auth.uid(),
        jsonb_build_object('action', 'deleted', 'name', old.name, 'price', old.price, 'is_available', old.is_available),
        null
      );
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

-- 5. RLS for organizations & role-scoped policies
alter table public.organizations enable row level security;

drop policy if exists "organizations_super_admin_all" on public.organizations;
create policy "organizations_super_admin_all" on public.organizations
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "organizations_owner_select" on public.organizations;
create policy "organizations_owner_select" on public.organizations
  for select to authenticated
  using (id = public.my_organization_id());

-- Owners can also read profiles of staff in their own organization
drop policy if exists "profiles_owner_org_select" on public.profiles;
create policy "profiles_owner_org_select" on public.profiles
  for select to authenticated
  using (
    public.current_user_role() = 'owner'
    and organization_id = public.my_organization_id()
  );

-- Restaurants: owner can insert/update within their organization, branch_manager can update their own
drop policy if exists "restaurants_owner_update" on public.restaurants;
create policy "restaurants_owner_update" on public.restaurants
  for update to authenticated
  using (public.can_manage_restaurant(id))
  with check (public.can_manage_restaurant(id));

drop policy if exists "restaurants_owner_insert" on public.restaurants;
create policy "restaurants_owner_insert" on public.restaurants
  for insert to authenticated
  with check (
    public.is_super_admin()
    or (
      public.current_user_role() = 'owner'
      and organization_id = public.my_organization_id()
    )
  );

-- Restrict categories & menu_items writes to owner + branch_manager (not kitchen_staff)
drop policy if exists "categories_owner_all" on public.categories;
create policy "categories_owner_all" on public.categories
  for all to authenticated
  using (public.can_manage_restaurant(restaurant_id))
  with check (public.can_manage_restaurant(restaurant_id));

drop policy if exists "menu_items_owner_all" on public.menu_items;
create policy "menu_items_owner_all" on public.menu_items
  for all to authenticated
  using (public.can_manage_restaurant(restaurant_id))
  with check (public.can_manage_restaurant(restaurant_id));

-- Menu changes: Owner can also mark alerts as read
drop policy if exists "menu_changes_owner_update" on public.menu_changes;
create policy "menu_changes_owner_update" on public.menu_changes
  for update to authenticated
  using (
    public.current_user_role() = 'owner'
    and public.has_restaurant_access(restaurant_id)
  )
  with check (
    public.current_user_role() = 'owner'
    and public.has_restaurant_access(restaurant_id)
  );

-- 6. Customer RPCs respect parent organization.is_active too
create or replace function public.get_customer_menu(
  p_slug text,
  p_table_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rest public.restaurants%rowtype;
  v_org_active boolean := true;
  v_table public.tables%rowtype;
  v_categories jsonb;
  v_items jsonb;
begin
  select * into v_rest from public.restaurants where slug = p_slug limit 1;
  if not found then
    return jsonb_build_object('error', 'RESTAURANT_NOT_FOUND');
  end if;

  if v_rest.organization_id is not null then
    select coalesce(is_active, true) into v_org_active
    from public.organizations
    where id = v_rest.organization_id;
  end if;

  select * into v_table
  from public.tables
  where restaurant_id = v_rest.id
    and token = p_table_token
    and is_active = true
  limit 1;

  if not found then
    return jsonb_build_object('error', 'TABLE_NOT_FOUND');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'sort_order', c.sort_order
  ) order by c.sort_order, c.name), '[]'::jsonb)
  into v_categories
  from public.categories c
  where c.restaurant_id = v_rest.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'category_id', m.category_id,
    'name', m.name,
    'price', m.price,
    'photo_url', m.photo_url,
    'is_available', m.is_available
  ) order by m.created_at, m.name), '[]'::jsonb)
  into v_items
  from public.menu_items m
  where m.restaurant_id = v_rest.id
    and m.is_available = true;

  return jsonb_build_object(
    'restaurant', jsonb_build_object(
      'id', v_rest.id,
      'name', v_rest.name,
      'slug', v_rest.slug,
      'logo_url', v_rest.logo_url,
      'address', v_rest.address,
      'phone', v_rest.phone,
      'is_active', (v_rest.is_active and v_org_active)
    ),
    'table', jsonb_build_object(
      'id', v_table.id,
      'label', v_table.label,
      'is_open', v_table.is_open
    ),
    'categories', v_categories,
    'items', v_items
  );
end;
$$;

create or replace function public.place_customer_order(
  p_slug text,
  p_table_token text,
  p_payment_method text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rest public.restaurants%rowtype;
  v_org_active boolean := true;
  v_table public.tables%rowtype;
  v_elem jsonb;
  v_menu_item public.menu_items%rowtype;
  v_qty int;
  v_note text;
  v_total numeric(10, 2) := 0;
  v_order_id uuid;
  v_order_num text;
  v_payment_status text;
  v_recent_exists boolean;
begin
  if p_payment_method not in ('cash', 'jazzcash', 'easypaisa') then
    raise exception 'Invalid payment method';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;

  select * into v_rest from public.restaurants where slug = p_slug limit 1;
  if not found or not v_rest.is_active then
    raise exception 'Restaurant is currently closed';
  end if;

  if v_rest.organization_id is not null then
    select coalesce(is_active, true) into v_org_active
    from public.organizations
    where id = v_rest.organization_id;
    if not v_org_active then
      raise exception 'Restaurant is currently closed';
    end if;
  end if;

  select * into v_table
  from public.tables
  where restaurant_id = v_rest.id
    and token = p_table_token
    and is_active = true
  limit 1;

  if not found then
    raise exception 'Invalid or inactive table QR';
  end if;

  if not v_table.is_open then
    raise exception 'Please ask staff to start your table before ordering';
  end if;

  select exists (
    select 1 from public.orders
    where table_id = v_table.id
      and created_at > now() - interval '2 minutes'
  ) into v_recent_exists;

  if v_recent_exists then
    raise exception 'Please wait 2 minutes between orders for this table';
  end if;

  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_elem->>'quantity')::int, 0);
    if v_qty <= 0 or v_qty > 50 then
      raise exception 'Invalid item quantity';
    end if;

    select * into v_menu_item
    from public.menu_items
    where id = (v_elem->>'menu_item_id')::uuid
      and restaurant_id = v_rest.id
      and is_available = true
    limit 1;

    if not found then
      raise exception 'One or more selected items are no longer available';
    end if;

    v_total := v_total + (v_menu_item.price * v_qty);
  end loop;

  v_order_num := 'ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
  v_payment_status := case
    when p_payment_method in ('jazzcash', 'easypaisa') then 'demo_paid'
    else 'unpaid'
  end;

  insert into public.orders (
    restaurant_id, table_id, order_number, status, payment_method, payment_status, total
  )
  values (
    v_rest.id, v_table.id, v_order_num, 'new', p_payment_method, v_payment_status, v_total
  )
  returning id into v_order_id;

  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_elem->>'quantity')::int;
    v_note := nullif(trim(coalesce(v_elem->>'note', '')), '');

    select * into v_menu_item
    from public.menu_items
    where id = (v_elem->>'menu_item_id')::uuid
      and restaurant_id = v_rest.id;

    insert into public.order_items (
      order_id, menu_item_id, name_snapshot, price_snapshot, quantity, note
    )
    values (
      v_order_id, v_menu_item.id, v_menu_item.name, v_menu_item.price, v_qty, left(v_note, 200)
    );
  end loop;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_num,
    'status', 'new',
    'total', v_total,
    'payment_method', p_payment_method,
    'payment_status', v_payment_status
  );
end;
$$;

grant select, insert, update, delete on public.organizations to authenticated;
grant all on public.organizations to service_role;
grant execute on function public.my_organization_id() to authenticated;
grant execute on function public.can_manage_restaurant(uuid) to authenticated;
