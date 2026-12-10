-- ==============================================================================
-- Go-RoBo E-Commerce — Production Security & Row Level Security (RLS) Migration
-- Run in Supabase SQL Editor (Project -> SQL Editor -> New Query)
--
-- Security Design Guarantees:
--  1. Enables strict RLS on EVERY public table (`users`, `profiles`, `products`,
--     `orders`, `order_items`, `cart`, `chat_sessions`, `delivery_tracking`,
--     `marketing_subscribers`, plus optional `gorobo_items`).
--  2. Uses `(select auth.uid())` & `(select auth.jwt())` for initPlan index caching.
--  3. Uses explicit `TO authenticated` / `TO anon` targets (no deprecated `auth.role()`).
--  4. Checks admin / delivery_agent roles exclusively from `app_metadata` (never
--     client-mutable `user_metadata`), and locks `users.role` / `orders` pricing
--     & payment_status against client-side tampering via BEFORE UPDATE triggers.
--  5. Never queries `auth.users` inside any RLS policy.
--  6. Adds B-tree indexes on every column referenced in RLS expressions.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. CORE TABLES & MISSING COLUMNS
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.users (
  id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email text UNIQUE NOT NULL,
  full_name text,
  name text,
  phone text,
  avatar_url text,
  role text NOT NULL DEFAULT 'customer',
  saved_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Ensure pre-existing installations (from schema.sql) receive required account columns
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'customer';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS saved_addresses jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Dedicated profiles table (mirrored cleanly for profile lookups)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  phone text,
  avatar_url text,
  role text NOT NULL DEFAULT 'customer',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  price numeric NOT NULL CHECK (price >= 0),
  base_price numeric DEFAULT 0,
  stock integer NOT NULL DEFAULT 100 CHECK (stock >= 0),
  in_stock boolean NOT NULL DEFAULT true,
  description text,
  image text,
  datasheet_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_email text,
  phone text NOT NULL,
  delivery_mode text NOT NULL DEFAULT 'normal',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  delivery_fee numeric NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  discount_amount numeric NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total numeric NOT NULL DEFAULT 0 CHECK (total >= 0),
  status text NOT NULL DEFAULT 'pending',
  payment_status text NOT NULL DEFAULT 'pending',
  tracking_number text,
  carrier text,
  courier_tracking_url text,
  maps_url text,
  doorstep_address text,
  notes text,
  invoice_number text,
  invoice_generated_at timestamptz,
  delivered_at timestamptz,
  invoice_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_email text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pending';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_fee numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS courier_tracking_url text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS doorstep_address text;

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  product_id text REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 1 AND quantity <= 500),
  unit_price numeric NOT NULL CHECK (unit_price >= 0),
  line_total numeric GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cart (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1 AND quantity <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text DEFAULT 'Hardware Assistant Chat',
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.delivery_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  assigned_agent_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending',
  courier_name text,
  tracking_number text,
  tracking_url text,
  eta_text text,
  current_location jsonb,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text UNIQUE NOT NULL,
  full_name text,
  subscribed_at timestamptz NOT NULL DEFAULT now(),
  marketing_opt_in boolean NOT NULL DEFAULT true,
  tags text[] DEFAULT ARRAY['newsletter']::text[],
  source text DEFAULT 'website'
);

-- ------------------------------------------------------------------------------
-- 2. INDEXES ON ALL RLS-REFERENCED COLUMNS (Prevents sequential RLS scans)
-- ------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles (user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_number ON public.orders (tracking_number);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_user_id ON public.order_items (user_id);
CREATE INDEX IF NOT EXISTS idx_cart_user_id ON public.cart (user_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON public.chat_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_delivery_tracking_order_id ON public.delivery_tracking (order_id);
CREATE INDEX IF NOT EXISTS idx_delivery_tracking_agent_id ON public.delivery_tracking (assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_marketing_subscribers_user_id ON public.marketing_subscribers (user_id);

-- ------------------------------------------------------------------------------
-- 3. INTEGRITY & ANTI-ESCALATION TRIGGERS (SET search_path = '')
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_user_role_column()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_role text;
BEGIN
  -- Service role (`auth.uid()` is NULL) or verified admin app_metadata may modify `role`
  caller_role := coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '');
  IF (select auth.uid()) IS NOT NULL AND caller_role <> 'admin' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Unauthorized: role cannot be altered by client';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_users_role ON public.users;
CREATE TRIGGER trg_protect_users_role
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.protect_user_role_column();

DROP TRIGGER IF EXISTS trg_protect_profiles_role ON public.profiles;
CREATE TRIGGER trg_protect_profiles_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_user_role_column();

CREATE OR REPLACE FUNCTION public.protect_order_financials_and_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_role text;
BEGIN
  caller_role := coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '');
  IF (select auth.uid()) IS NOT NULL AND caller_role <> 'admin' THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'Unauthorized: direct client order inserts are disabled; use checkout API';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
      OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
      OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
      OR NEW.total IS DISTINCT FROM OLD.total
      OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
      OR NEW.delivery_fee IS DISTINCT FROM OLD.delivery_fee
      OR NEW.items IS DISTINCT FROM OLD.items THEN
      RAISE EXCEPTION 'Unauthorized: order pricing, payment_status, and fulfillment status cannot be modified by client';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_orders_integrity ON public.orders;
CREATE TRIGGER trg_protect_orders_integrity
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.protect_order_financials_and_status();

-- Safe signup trigger assigning strict customer defaults
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, name, avatar_url, role)
  VALUES (
    NEW.id,
    NEW.email,
    coalesce(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    coalesce(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'avatar_url',
    'customer'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = coalesce(EXCLUDED.full_name, public.users.full_name),
    avatar_url = coalesce(EXCLUDED.avatar_url, public.users.avatar_url),
    updated_at = now();

  INSERT INTO public.profiles (id, user_id, email, full_name, avatar_url, role)
  VALUES (
    NEW.id,
    NEW.id,
    NEW.email,
    coalesce(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'avatar_url',
    'customer'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = coalesce(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = coalesce(EXCLUDED.avatar_url, public.profiles.avatar_url),
    updated_at = now();

  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. ENABLE ROW LEVEL SECURITY ACROSS ALL PUBLIC TABLES
-- ------------------------------------------------------------------------------

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_subscribers ENABLE ROW LEVEL SECURITY;

-- Drop any legacy permissive policies cleanly
DROP POLICY IF EXISTS "Allow all operations" ON public.orders;
DROP POLICY IF EXISTS "Public can view own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.users;
DROP POLICY IF EXISTS "Admins have full access" ON public.users;
DROP POLICY IF EXISTS "Subscribers can view own opt-in" ON public.marketing_subscribers;
DROP POLICY IF EXISTS "Anyone can subscribe to marketing" ON public.marketing_subscribers;
DROP POLICY IF EXISTS "Admins manage marketing" ON public.marketing_subscribers;
DROP POLICY IF EXISTS "Products public read" ON public.products;
DROP POLICY IF EXISTS "Allow public read access" ON public.products;
DROP POLICY IF EXISTS "Allow authenticated full access" ON public.products;

-- ------------------------------------------------------------------------------
-- 5. LEAST-PRIVILEGE RLS POLICIES
-- ------------------------------------------------------------------------------

-- USERS & PROFILES: users view/edit own row (role locked by trigger); admins view/manage all
CREATE POLICY "users_select_own_or_admin" ON public.users
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "users_update_own_or_admin" ON public.users
  FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) = id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  )
  WITH CHECK (
    (select auth.uid()) = id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) = id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  )
  WITH CHECK (
    (select auth.uid()) = id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

-- PRODUCTS: public read-only catalog; verified admin mutations only
CREATE POLICY "products_public_select" ON public.products
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "products_admin_insert" ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "products_admin_update" ON public.products
  FOR UPDATE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "products_admin_delete" ON public.products
  FOR DELETE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- CART: strict per-user ownership for authenticated users
CREATE POLICY "cart_select_own" ON public.cart
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "cart_insert_own" ON public.cart
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "cart_update_own" ON public.cart
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "cart_delete_own" ON public.cart
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- CHAT_SESSIONS: strict per-user ownership
CREATE POLICY "chat_sessions_select_own" ON public.chat_sessions
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "chat_sessions_insert_own" ON public.chat_sessions
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "chat_sessions_update_own" ON public.chat_sessions
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "chat_sessions_delete_own" ON public.chat_sessions
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- ORDERS: authenticated users view own orders; order creation goes exclusively through server checkout API (service_role)
DROP POLICY IF EXISTS "orders_insert_own_pending" ON public.orders;
CREATE POLICY "orders_select_own_or_admin" ON public.orders
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "orders_admin_insert" ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "orders_update_own_safe_or_admin" ON public.orders
  FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  )
  WITH CHECK (
    (select auth.uid()) = user_id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "orders_admin_delete" ON public.orders
  FOR DELETE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- ORDER_ITEMS: customers read own order items; admins manage mutations
CREATE POLICY "order_items_select_own_or_admin" ON public.order_items
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = (select auth.uid())
    )
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "order_items_admin_manage" ON public.order_items
  FOR ALL TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- DELIVERY_TRACKING: customers read only their own order tracking; delivery_agent & admin update states
CREATE POLICY "delivery_tracking_select_customer_agent_admin" ON public.delivery_tracking
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = (select auth.uid())
    )
    OR (select auth.uid()) = assigned_agent_id
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') IN ('admin', 'delivery_agent')
  );

CREATE POLICY "delivery_tracking_agent_admin_insert" ON public.delivery_tracking
  FOR INSERT TO authenticated
  WITH CHECK (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') IN ('admin', 'delivery_agent')
  );

CREATE POLICY "delivery_tracking_agent_admin_update" ON public.delivery_tracking
  FOR UPDATE TO authenticated
  USING (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
    OR (
      ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'delivery_agent'
      AND (assigned_agent_id IS NULL OR assigned_agent_id = (select auth.uid()))
    )
  )
  WITH CHECK (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') IN ('admin', 'delivery_agent')
  );

CREATE POLICY "delivery_tracking_admin_delete" ON public.delivery_tracking
  FOR DELETE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- MARKETING SUBSCRIBERS: own row via JWT email (no auth.users subquery) or admin
CREATE POLICY "marketing_select_own_or_admin" ON public.marketing_subscribers
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    OR ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "marketing_insert_validated" ON public.marketing_subscribers
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    AND (user_id IS NULL OR user_id = (select auth.uid()))
  );

CREATE POLICY "marketing_admin_manage" ON public.marketing_subscribers
  FOR ALL TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- ------------------------------------------------------------------------------
-- 6. OPTIONAL LEGACY TABLES (gorobo_items, gorobo_orders, gorobo_wallet_entries)
-- ------------------------------------------------------------------------------

DO $$
BEGIN
  IF to_regclass('public.gorobo_items') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.gorobo_items ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "gorobo_items_public_select" ON public.gorobo_items';
    EXECUTE 'DROP POLICY IF EXISTS "gorobo_items_admin_manage" ON public.gorobo_items';
    EXECUTE 'CREATE POLICY "gorobo_items_public_select" ON public.gorobo_items FOR SELECT TO anon, authenticated USING (true)';
    EXECUTE 'CREATE POLICY "gorobo_items_admin_manage" ON public.gorobo_items FOR ALL TO authenticated USING (((select auth.jwt()) -> ''app_metadata'' ->> ''role'') = ''admin'') WITH CHECK (((select auth.jwt()) -> ''app_metadata'' ->> ''role'') = ''admin'')';
  END IF;

  IF to_regclass('public.gorobo_orders') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.gorobo_orders ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "gorobo_orders_admin_manage" ON public.gorobo_orders';
    EXECUTE 'CREATE POLICY "gorobo_orders_admin_manage" ON public.gorobo_orders FOR ALL TO authenticated USING (((select auth.jwt()) -> ''app_metadata'' ->> ''role'') = ''admin'') WITH CHECK (((select auth.jwt()) -> ''app_metadata'' ->> ''role'') = ''admin'')';
  END IF;

  IF to_regclass('public.gorobo_wallet_entries') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.gorobo_wallet_entries ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "gorobo_wallet_admin_only" ON public.gorobo_wallet_entries';
    EXECUTE 'CREATE POLICY "gorobo_wallet_admin_only" ON public.gorobo_wallet_entries FOR ALL TO authenticated USING (((select auth.jwt()) -> ''app_metadata'' ->> ''role'') = ''admin'') WITH CHECK (((select auth.jwt()) -> ''app_metadata'' ->> ''role'') = ''admin'')';
  END IF;
END $$;
