-- ============================================================
-- Restaurant QR Ordering System - Supabase Schema, RLS & RPCs
-- Run this entire script in Supabase Dashboard -> SQL Editor
-- ============================================================

create extension if not exists pgcrypto;

-- 1. TABLES
-- ------------------------------------------------------------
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

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  name text not null,
  slug text not null unique,
  logo_url text,
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin', 'owner', 'branch_manager', 'kitchen_staff')),
  organization_id uuid references public.organizations(id) on delete set null,
  restaurant_id uuid references public.restaurants(id) on delete set null,
  full_name text,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.owner_restaurants (
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, restaurant_id)
);

create table if not exists public.tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  label text not null,
  token text not null unique default encode(gen_random_bytes(8), 'hex'),
  is_active boolean not null default true,
  is_open boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  sort_order int not null default 0
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  price numeric(10, 2) not null check (price >= 0),
  photo_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null references public.tables(id) on delete restrict,
  order_number text not null,
  status text not null default 'new' check (status in ('new', 'preparing', 'ready', 'completed', 'rejected', 'cancelled')),
  payment_method text not null check (payment_method in ('cash', 'jazzcash', 'easypaisa')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'demo_paid', 'paid')),
  total numeric(10, 2) not null check (total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name_snapshot text not null,
  price_snapshot numeric(10, 2) not null,
  quantity int not null check (quantity > 0),
  note text
);

create table if not exists public.menu_changes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  changed_by uuid references auth.users(id) on delete set null,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now(),
  is_read boolean not null default false
);

-- Indexes for fast queries
create index if not exists idx_tables_restaurant on public.tables(restaurant_id);
create index if not exists idx_categories_restaurant on public.categories(restaurant_id, sort_order);
create index if not exists idx_menu_items_restaurant on public.menu_items(restaurant_id);
create index if not exists idx_orders_restaurant_created on public.orders(restaurant_id, created_at desc);
create index if not exists idx_orders_table_created on public.orders(table_id, created_at desc);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_menu_changes_created on public.menu_changes(created_at desc);

-- 2. HELPER FUNCTIONS FOR RLS
-- ------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin'
  );
$$;

create or replace function public.my_restaurant_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select restaurant_id from public.profiles
  where id = auth.uid()
  limit 1;
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles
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
      select 1 from public.profiles
      where id = auth.uid() and restaurant_id = p_restaurant_id
    )
    or exists (
      select 1 from public.owner_restaurants
      where user_id = auth.uid() and restaurant_id = p_restaurant_id
    );
$$;

-- 3. TRIGGER: LOG OWNER MENU CHANGES FOR SUPER ADMIN ALERTS
-- ------------------------------------------------------------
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
  if v_role = 'owner' then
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

drop trigger if exists trg_log_owner_menu_change on public.menu_items;
create trigger trg_log_owner_menu_change
after insert or update or delete on public.menu_items
for each row execute function public.log_owner_menu_change();

-- 4. ROW LEVEL SECURITY (RLS)
-- ------------------------------------------------------------
alter table public.restaurants enable row level security;
alter table public.profiles enable row level security;
alter table public.owner_restaurants enable row level security;
alter table public.tables enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.menu_changes enable row level security;

-- restaurants
drop policy if exists "restaurants_super_admin_all" on public.restaurants;
create policy "restaurants_super_admin_all" on public.restaurants
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "restaurants_owner_select" on public.restaurants;
create policy "restaurants_owner_select" on public.restaurants
  for select to authenticated
  using (public.has_restaurant_access(id));

drop policy if exists "restaurants_owner_update" on public.restaurants;
create policy "restaurants_owner_update" on public.restaurants
  for update to authenticated
  using (public.has_restaurant_access(id))
  with check (public.has_restaurant_access(id));

-- profiles
drop policy if exists "profiles_super_admin_all" on public.profiles;
create policy "profiles_super_admin_all" on public.profiles
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "profiles_self_select" on public.profiles;
create policy "profiles_self_select" on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- owner_restaurants
drop policy if exists "owner_restaurants_super_admin_all" on public.owner_restaurants;
create policy "owner_restaurants_super_admin_all" on public.owner_restaurants
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "owner_restaurants_self_select" on public.owner_restaurants;
create policy "owner_restaurants_self_select" on public.owner_restaurants
  for select to authenticated
  using (user_id = auth.uid());

-- tables
drop policy if exists "tables_super_admin_all" on public.tables;
create policy "tables_super_admin_all" on public.tables
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "tables_owner_all" on public.tables;
create policy "tables_owner_all" on public.tables
  for all to authenticated
  using (public.has_restaurant_access(restaurant_id))
  with check (public.has_restaurant_access(restaurant_id));

-- categories
drop policy if exists "categories_super_admin_all" on public.categories;
create policy "categories_super_admin_all" on public.categories
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "categories_owner_all" on public.categories;
create policy "categories_owner_all" on public.categories
  for all to authenticated
  using (public.has_restaurant_access(restaurant_id))
  with check (public.has_restaurant_access(restaurant_id));

-- menu_items
drop policy if exists "menu_items_super_admin_all" on public.menu_items;
create policy "menu_items_super_admin_all" on public.menu_items
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "menu_items_owner_all" on public.menu_items;
create policy "menu_items_owner_all" on public.menu_items
  for all to authenticated
  using (public.has_restaurant_access(restaurant_id))
  with check (public.has_restaurant_access(restaurant_id));

-- orders
drop policy if exists "orders_super_admin_all" on public.orders;
create policy "orders_super_admin_all" on public.orders
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "orders_owner_select" on public.orders;
create policy "orders_owner_select" on public.orders
  for select to authenticated
  using (public.has_restaurant_access(restaurant_id));

drop policy if exists "orders_owner_update" on public.orders;
create policy "orders_owner_update" on public.orders
  for update to authenticated
  using (public.has_restaurant_access(restaurant_id))
  with check (public.has_restaurant_access(restaurant_id));

-- order_items
drop policy if exists "order_items_super_admin_all" on public.order_items;
create policy "order_items_super_admin_all" on public.order_items
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "order_items_owner_select" on public.order_items;
create policy "order_items_owner_select" on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and public.has_restaurant_access(o.restaurant_id)
    )
  );

-- menu_changes
drop policy if exists "menu_changes_super_admin_all" on public.menu_changes;
create policy "menu_changes_super_admin_all" on public.menu_changes
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists "menu_changes_owner_select" on public.menu_changes;
create policy "menu_changes_owner_select" on public.menu_changes
  for select to authenticated
  using (public.has_restaurant_access(restaurant_id));

-- 5. CUSTOMER DATABASE FUNCTIONS (SECURITY DEFINER)
-- ------------------------------------------------------------

-- A) Read active menu & table/restaurant status by slug + table token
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
  v_table public.tables%rowtype;
  v_categories jsonb;
  v_items jsonb;
begin
  select * into v_rest from public.restaurants where slug = p_slug limit 1;
  if not found then
    return jsonb_build_object('error', 'RESTAURANT_NOT_FOUND');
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
      'is_active', v_rest.is_active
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

-- B) Place order with server-side price calculation + open-table + 2-minute rate limit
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

  -- Enforce max 1 order per table every 2 minutes
  select exists (
    select 1 from public.orders
    where table_id = v_table.id
      and created_at > now() - interval '2 minutes'
  ) into v_recent_exists;

  if v_recent_exists then
    raise exception 'Please wait 2 minutes between orders for this table';
  end if;

  -- First pass: validate items and compute authoritative server total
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

  -- Second pass: snapshot items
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

-- C) Read single order status by unguessable order UUID
create or replace function public.get_customer_order_status(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_items jsonb;
begin
  select
    o.id,
    o.order_number,
    o.status,
    o.payment_method,
    o.payment_status,
    o.total,
    o.created_at,
    r.name as restaurant_name,
    t.label as table_label
  into v_order
  from public.orders o
  join public.restaurants r on r.id = o.restaurant_id
  join public.tables t on t.id = o.table_id
  where o.id = p_order_id
  limit 1;

  if not found then
    return jsonb_build_object('error', 'ORDER_NOT_FOUND');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', oi.id,
    'name', oi.name_snapshot,
    'price', oi.price_snapshot,
    'quantity', oi.quantity,
    'note', oi.note
  )), '[]'::jsonb)
  into v_items
  from public.order_items oi
  where oi.order_id = p_order_id;

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'total', v_order.total,
    'created_at', v_order.created_at,
    'restaurant_name', v_order.restaurant_name,
    'table_label', v_order.table_label,
    'items', v_items
  );
end;
$$;

grant execute on function public.get_customer_menu(text, text) to anon, authenticated;
grant execute on function public.place_customer_order(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.get_customer_order_status(uuid) to anon, authenticated;

-- Explicit schema & table grants (Postgres checks table GRANTs before RLS)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines in schema public to service_role;

grant select, insert, update, delete on
  public.restaurants,
  public.profiles,
  public.owner_restaurants,
  public.tables,
  public.categories,
  public.menu_items,
  public.orders,
  public.order_items,
  public.menu_changes
to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 6. REALTIME PUBLICATION
-- ------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tables'
  ) then
    alter publication supabase_realtime add table public.tables;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'menu_changes'
  ) then
    alter publication supabase_realtime add table public.menu_changes;
  end if;
end $$;

-- 7. STORAGE BUCKET FOR FOOD PHOTOS & LOGOS
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('food-photos', 'food-photos', true)
on conflict (id) do update set public = true;

drop policy if exists "food_photos_public_read" on storage.objects;
create policy "food_photos_public_read" on storage.objects
  for select to public
  using (bucket_id = 'food-photos');

drop policy if exists "food_photos_auth_upload" on storage.objects;
create policy "food_photos_auth_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'food-photos');

drop policy if exists "food_photos_auth_update" on storage.objects;
create policy "food_photos_auth_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'food-photos');

drop policy if exists "food_photos_auth_delete" on storage.objects;
create policy "food_photos_auth_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'food-photos');
