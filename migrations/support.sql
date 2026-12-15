CREATE TABLE IF NOT EXISTS public.support_inbox(
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), closed_at timestamptz,
 kind text not null, name text not null, phone text, email text, message text not null, room text,
 mail text not null default 'pending', whatsapp text not null default 'pending', push text not null default 'pending'
);
CREATE TABLE IF NOT EXISTS public.support_devices(endpoint text primary key, subscription jsonb not null, created_at timestamptz default now());
ALTER TABLE public.support_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_inbox, public.support_devices FROM PUBLIC;