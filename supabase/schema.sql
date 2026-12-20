-- Card Sathi — Phase 2 shared backend (Supabase / PostgreSQL)
-- The static MVP stores records in localStorage + share-link hashes.
-- Run this in the Supabase SQL editor when moving to a shared directory
-- with real owner accounts, short slug URLs and server-side moderation.

create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,               -- short URL: /b/<slug>
  owner_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  owner_name text not null,
  category text not null default 'Other',
  tagline text default '',
  description text default '',
  phone text not null,
  whatsapp text default '',
  email text default '',
  address text not null,
  city text not null,
  hours text default '',
  website text default '',
  facebook text default '',
  instagram text default '',
  tiktok text default '',
  youtube text default '',
  linkedin text default '',
  maps_url text default '',
  services text[] default '{}',
  services_detailed jsonb default '[]',    -- [{name, price}]
  established text default '',
  languages text default '',
  areas text default '',
  delivery boolean default false,
  offer text default '',
  enquiry text default 'whatsapp' check (enquiry in ('whatsapp','call','email')),
  logo_url text default '',                -- Supabase Storage public URL
  cover_url text default '',
  owner_photo_url text default '',
  payment_qr_url text default '',
  payment_label text default 'eSewa',
  template text default 'midnight-gold',
  accent text default '#e8a33d',
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  featured boolean not null default false,
  verified boolean not null default false,
  view_count bigint not null default 0,    -- real scan analytics (increment via RPC)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists businesses_status_idx on public.businesses (status);
create index if not exists businesses_city_idx on public.businesses (city);
create index if not exists businesses_category_idx on public.businesses (category);
create unique index if not exists businesses_phone_unique
  on public.businesses (phone) where status <> 'rejected';

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

alter table public.businesses enable row level security;
alter table public.admins enable row level security;
alter table public.reports enable row level security;

-- Public can read approved businesses only.
create policy "public read approved" on public.businesses
  for select using (status = 'approved');

-- Anyone may submit a registration, but it must start as pending
-- and cannot self-approve / self-verify / self-feature.
create policy "public submit pending" on public.businesses
  for insert with check (
    status = 'pending' and featured = false and verified = false
  );

-- Owners manage their own business (after claiming via owner login).
create policy "owner update own" on public.businesses
  for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- Admins (rows in public.admins) can do everything.
create policy "admin all businesses" on public.businesses
  for all using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

create policy "admin read admins" on public.admins
  for select using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

create policy "public report" on public.reports
  for insert with check (true);
create policy "admin read reports" on public.reports
  for select using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Scan counter: call from the card page, counts without exposing writes.
create or replace function public.increment_business_views(business_slug text)
returns void language sql security definer set search_path = public as $$
  update public.businesses set view_count = view_count + 1
  where slug = business_slug and status = 'approved';
$$;

-- Notes:
-- * Never expose the service-role key in the browser; use the anon key + RLS.
-- * Store logo/cover/payment-QR images in a public Storage bucket with
--   owner-only write policies; keep file size/type checks on upload.
-- * Add rate limiting / captcha on the registration endpoint before
--   opening to thousands of public users.
