-- ==============================================================================
-- Go RoBo — Supabase Products & Live Price List Schema
-- ==============================================================================
-- Run this script in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/iftjfycerfievnxmosjy/sql
--
-- Features:
-- 1. `public.products` table for catalog inventory and live pricing
-- 2. Performance indexes on category, name, and in_stock
-- 3. Row Level Security (RLS):
--    - Public read (SELECT) for all visitors, customers, and client apps
--    - Service role full access (INSERT, UPDATE, DELETE) for admin & sync scripts
-- ==============================================================================

-- 1. Create Products Table
create table if not exists public.products (
  id text primary key,
  name text not null,
  category text not null,
  description text default '',
  base_price numeric(10,2) default 0,
  price numeric(10,2) not null,
  image text default '/images/products/_placeholder.svg',
  in_stock boolean default true not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. High-speed Indexes for Filtering, Search & Sorting
create index if not exists idx_products_category on public.products(category);
create index if not exists idx_products_name on public.products(name);
create index if not exists idx_products_in_stock on public.products(in_stock);
create index if not exists idx_products_price on public.products(price);

-- 3. Row Level Security (RLS)
alter table public.products enable row level security;

-- Policy 1: Anyone (including unauthenticated visitors and frontend) can view active products
drop policy if exists "Allow public read access to products" on public.products;
create policy "Allow public read access to products"
  on public.products for select to anon, authenticated
  using (true);

-- Policy 2: Verified Admin users have full insert/update/delete access
drop policy if exists "Service role has full access to products" on public.products;
create policy "Service role has full access to products"
  on public.products for all to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- 4. Auto-update updated_at timestamp trigger
create or replace function public.update_products_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
  before update on public.products
  for each row execute procedure public.update_products_updated_at();
