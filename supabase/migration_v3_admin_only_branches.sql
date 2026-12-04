-- Migration v3: Lock branch creation exclusively to Super Admin
-- + Add partial payment tracking (paid_amount) on organizations.
-- Run this in Supabase SQL Editor.

drop policy if exists "restaurants_owner_insert" on public.restaurants;

alter table public.organizations
  add column if not exists paid_amount numeric(10, 2) not null default 0;

update public.organizations
set paid_amount = monthly_fee
where payment_status = 'paid'
  and paid_amount = 0
  and monthly_fee > 0;
