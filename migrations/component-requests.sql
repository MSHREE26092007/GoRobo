-- Apply once to the Neon database shared by Go RoBo and gorobo-admin.
-- Requests never participate in the orders, inventory or fulfillment pipelines.
CREATE TABLE IF NOT EXISTS public.component_requests (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  customer_name text NOT NULL CHECK (length(customer_name) BETWEEN 1 AND 120),
  contact text NOT NULL CHECK (length(contact) BETWEEN 3 AND 254),
  items jsonb NOT NULL CHECK (
    jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 200
  ),
  -- Each entry corresponds to one immutable requested row. Null means unpriced.
  prices_paise jsonb CHECK (
    jsonb_typeof(prices_paise) = 'array' AND jsonb_array_length(prices_paise) = jsonb_array_length(items)
  ),
  replied boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 0
);
REVOKE ALL ON public.component_requests FROM PUBLIC;
CREATE INDEX IF NOT EXISTS component_requests_inbox_idx
  ON public.component_requests (replied, created_at DESC, id DESC);
