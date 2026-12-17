CREATE TABLE IF NOT EXISTS public.parcel_receipts (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  generation uuid NOT NULL,
  code_hash text,
  issued_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  verified_at timestamptz,
  verified_by text,
  parcel_photo text,
  photo_digest text UNIQUE,
  CHECK ((verified_at IS NULL AND code_hash IS NOT NULL AND parcel_photo IS NULL
          AND verified_by IS NULL AND photo_digest IS NULL)
      OR (verified_at IS NOT NULL AND code_hash IS NULL AND parcel_photo IS NOT NULL
          AND verified_by IS NOT NULL AND photo_digest IS NOT NULL))
);
ALTER TABLE public.parcel_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.parcel_receipts FROM PUBLIC;
