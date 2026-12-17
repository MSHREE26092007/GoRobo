CREATE TABLE IF NOT EXISTS public.order_sync_queue (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  revision bigint GENERATED ALWAYS AS IDENTITY,
  queued_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.order_sync_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_sync_queue FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.queue_order_for_supabase()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO public.order_sync_queue (order_id) VALUES (NEW.id)
  ON CONFLICT (order_id) DO UPDATE SET revision = DEFAULT, queued_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER sync_order_to_supabase
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.queue_order_for_supabase();

INSERT INTO public.order_sync_queue (order_id)
SELECT id FROM public.orders ON CONFLICT DO NOTHING;
