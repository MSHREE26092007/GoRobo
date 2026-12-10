-- ==============================================================================
-- Go RoBo — Supabase Database Schema & Marketing Subscriber Sync
-- ==============================================================================
-- Run this script in the Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql)
-- 
-- Features:
-- 1. `public.users` table for authenticated user profiles
-- 2. `public.marketing_subscribers` table for email marketing campaigns
-- 3. Automatic Database Trigger: on new Google Auth sign-up, automatically
--    creates profile and upserts into `marketing_subscribers`
-- 4. Complete Row Level Security (RLS) policies
-- ==============================================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ──────────────────────────────────────────────────────────────────────────────
-- 1. `users` Table: User Profiles
-- ──────────────────────────────────────────────────────────────────────────────
create table if not exists public.users (
  id uuid references auth.users(id) on delete cascade primary key,
  email text not null unique,
  full_name text,
  avatar_url text,
  role text default 'customer' check (role in ('customer', 'admin', 'staff')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Index for fast user queries
create index if not exists idx_users_email on public.users(email);

-- ──────────────────────────────────────────────────────────────────────────────
-- 2. `marketing_subscribers` Table: Marketing Campaign List
-- ──────────────────────────────────────────────────────────────────────────────
create table if not exists public.marketing_subscribers (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete set null,
  email text not null unique,
  full_name text,
  subscribed_at timestamp with time zone default timezone('utc'::text, now()) not null,
  marketing_opt_in boolean default true not null,
  tags text[] default array['google_signup', 'web_visitor'],
  last_campaign_sent_at timestamp with time zone
);

-- Index for marketing list segmentation and fast email lookups
create index if not exists idx_marketing_subscribers_email on public.marketing_subscribers(email);
create index if not exists idx_marketing_subscribers_opt_in on public.marketing_subscribers(marketing_opt_in);

-- ──────────────────────────────────────────────────────────────────────────────
-- 3. Database Triggers: Automatic User Profile & Marketing Sync
-- ──────────────────────────────────────────────────────────────────────────────

-- Trigger Function: Auto-sync Google Auth users to marketing_subscribers
create or replace function public.handle_new_user_marketing_sync()
returns trigger as $$
begin
  -- 1. Upsert into marketing_subscribers
  insert into public.marketing_subscribers (user_id, email, full_name, marketing_opt_in)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    true
  )
  on conflict (email) 
  do update set
    full_name = coalesce(excluded.full_name, public.marketing_subscribers.full_name),
    user_id = coalesce(excluded.user_id, public.marketing_subscribers.user_id),
    marketing_opt_in = true;

  -- 2. Upsert into public.users profile
  insert into public.users (id, email, full_name, avatar_url, updated_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', null),
    timezone('utc'::text, now())
  )
  on conflict (id)
  do update set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, public.users.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.users.avatar_url),
    updated_at = timezone('utc'::text, now());

  return new;
end;
$$ language plpgsql security definer;

-- Drop existing trigger if it exists to allow idempotent re-runs
drop trigger if exists on_auth_user_created_marketing on auth.users;

-- Trigger execution on every new Google Social Login or auth sign-up
create trigger on_auth_user_created_marketing
  after insert on auth.users
  for each row execute procedure public.handle_new_user_marketing_sync();

-- ──────────────────────────────────────────────────────────────────────────────
-- 4. Row Level Security (RLS) Policies
-- ──────────────────────────────────────────────────────────────────────────────

-- Enable RLS
alter table public.users enable row level security;
alter table public.marketing_subscribers enable row level security;

-- Policies for `public.users`:
-- 1. Users can read their own profile
drop policy if exists "Users can view own profile" on public.users;
create policy "Users can view own profile"
  on public.users for select
  using (auth.uid() = id);

-- Prevent client-side privilege escalation via `users.role` updates
create or replace function public.protect_user_role_column()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_role text;
begin
  caller_role := coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '');
  if (select auth.uid()) is not null and caller_role <> 'admin' then
    if new.role is distinct from old.role then
      raise exception 'Unauthorized: role cannot be altered by client';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_users_role on public.users;
create trigger trg_protect_users_role
  before update on public.users
  for each row execute function public.protect_user_role_column();

-- 2. Users can update their own non-role profile fields only
drop policy if exists "Users can update own profile" on public.users;
create policy "Users can update own profile"
  on public.users for update to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select u.role from public.users u where u.id = (select auth.uid()))
  );

-- 3. Service role has full unrestricted access
drop policy if exists "Service role has full access to users" on public.users;
create policy "Service role has full access to users"
  on public.users for all
  using (auth.jwt()->>'role' = 'service_role');

-- Policies for `public.marketing_subscribers`:
-- 1. Anyone (even unauthenticated visitors) can subscribe to marketing
drop policy if exists "Allow public newsletter subscription" on public.marketing_subscribers;
create policy "Allow public newsletter subscription"
  on public.marketing_subscribers for insert
  with check (true);

-- 2. Authenticated users can view and update their own subscription status
drop policy if exists "Users can view own marketing status" on public.marketing_subscribers;
create policy "Users can view own marketing status"
  on public.marketing_subscribers for select to authenticated
  using ((select auth.uid()) = user_id or lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', '')));

drop policy if exists "Users can update own marketing status" on public.marketing_subscribers;
create policy "Users can update own marketing status"
  on public.marketing_subscribers for update to authenticated
  using ((select auth.uid()) = user_id or lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', '')))
  with check ((select auth.uid()) = user_id or lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', '')));

-- 3. Service role / Admins have full access to send campaigns and manage list
drop policy if exists "Service role has full access to marketing" on public.marketing_subscribers;
create policy "Service role has full access to marketing"
  on public.marketing_subscribers for all to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- ──────────────────────────────────────────────────────────────────────────────
-- 5. `products` Table: Live Catalog & Pricing
-- ──────────────────────────────────────────────────────────────────────────────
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

create index if not exists idx_products_category on public.products(category);
create index if not exists idx_products_name on public.products(name);
create index if not exists idx_products_in_stock on public.products(in_stock);
create index if not exists idx_products_price on public.products(price);

alter table public.products enable row level security;

drop policy if exists "Allow public read access to products" on public.products;
create policy "Allow public read access to products"
  on public.products for select to anon, authenticated
  using (true);

drop policy if exists "Service role has full access to products" on public.products;
create policy "Service role has full access to products"
  on public.products for all to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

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

