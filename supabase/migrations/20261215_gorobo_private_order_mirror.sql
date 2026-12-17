CREATE TABLE public.gorobo_orders (
 id uuid PRIMARY KEY, user_id text, customer_name text, customer_email text, phone text,
 delivery_mode text, items jsonb, subtotal numeric, delivery_fee numeric, discount_amount numeric,
 total numeric, status text, payment_status text, tracking_number text, carrier text,
 courier_tracking_url text, maps_url text, doorstep_address text, notes text, invoice_number text,
 invoice_generated_at timestamptz, delivered_at timestamptz, invoice_url text, is_historical boolean,
 created_at timestamptz, updated_at timestamptz, sync_revision bigint NOT NULL,
 synced_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gorobo_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gorobo_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.gorobo_orders TO service_role;

CREATE FUNCTION public.gorobo_order_revision_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 IF NEW.sync_revision <= OLD.sync_revision THEN RETURN NULL; END IF;
 NEW.synced_at := now();
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.gorobo_order_revision_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_revision BEFORE UPDATE ON public.gorobo_orders
FOR EACH ROW EXECUTE FUNCTION public.gorobo_order_revision_guard();
NOTIFY pgrst, 'reload schema';