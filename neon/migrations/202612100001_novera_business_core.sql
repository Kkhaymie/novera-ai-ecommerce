-- Novera Business / Neon Preview only
-- Version: 202612100001
-- Do NOT apply against the branch labelled production.
-- Neon Managed Better Auth stores users in neon_auth.user with string IDs.
-- Authentication is not yet enabled, so subject references are text and
-- intentionally do not presume that neon_auth.user exists.
-- No account creation, organisation claims, or customer-facing API is enabled here.
-- All tenant tables use FORCE RLS with no policies (deny-by-default, including owner).
-- Future application endpoints MUST verify the authenticated server session,
-- enforce organisation membership, and use a least-privilege DB role.
-- Existing Supabase migration is left untouched for reference.

begin;
create extension if not exists pgcrypto;



create table if not exists public.business_organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id text not null,
  name text not null check (length(trim(name)) between 2 and 160),
  legal_name text,
  organization_type text not null default 'both'
    check (organization_type in ('buyer','supplier','both')),
  country_code char(2) not null,
  operating_regions text[] not null default '{}',
  status text not null default 'pending'
    check (status in ('pending','active','suspended','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.business_organizations(id) on delete cascade,
  user_id text not null,
  role text not null check (role in ('owner','admin','buyer','supplier','viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists public.merchant_verification_cases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.business_organizations(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','submitted','under_review','verified','rejected','expired')),
  submitted_by text,
  reviewed_by text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewer_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.merchant_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.merchant_verification_cases(id) on delete cascade,
  evidence_type text not null,
  storage_path text not null,
  original_file_name text,
  mime_type text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','accepted','rejected','expired')),
  submitted_by text,
  reviewed_by text,
  reviewed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.supplier_catalogue_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.business_organizations(id) on delete cascade,
  sku text,
  product_name text not null,
  brand text,
  category text not null,
  specifications jsonb not null default '{}'::jsonb,
  unit_price numeric(14,2),
  currency char(3),
  minimum_order_quantity numeric(14,3),
  stock_status text not null default 'not_confirmed'
    check (stock_status in ('in_stock','low_stock','out_of_stock','not_confirmed')),
  stock_quantity numeric(14,3),
  lead_time_days integer,
  warranty_terms text,
  listing_status text not null default 'draft'
    check (listing_status in ('draft','submitted','approved','rejected','archived')),
  last_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (unit_price is null or unit_price >= 0),
  check (minimum_order_quantity is null or minimum_order_quantity > 0),
  check (stock_quantity is null or stock_quantity >= 0),
  check (lead_time_days is null or lead_time_days >= 0)
);

create table if not exists public.procurement_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  buyer_organization_id uuid not null references public.business_organizations(id) on delete restrict,
  created_by text not null,
  category text not null,
  destination_country char(2) not null,
  destination_detail text,
  budget_amount numeric(14,2),
  budget_currency char(3),
  needed_by date,
  requirements text,
  status text not null default 'draft'
    check (status in ('draft','submitted','sourcing','quotes_received','awarded','cancelled','closed')),
  submitted_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (budget_amount is null or budget_amount >= 0)
);

create table if not exists public.procurement_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  product_name text not null,
  brand_or_model text,
  specifications jsonb not null default '{}'::jsonb,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null default 'unit',
  created_at timestamptz not null default now()
);

create table if not exists public.procurement_invitations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  supplier_organization_id uuid not null references public.business_organizations(id) on delete restrict,
  invited_by text not null,
  status text not null default 'invited'
    check (status in ('invited','viewed','declined','responded','withdrawn')),
  invited_at timestamptz not null default now(),
  unique (request_id, supplier_organization_id)
);

create table if not exists public.supplier_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  supplier_organization_id uuid not null references public.business_organizations(id) on delete restrict,
  submitted_by text not null,
  quote_currency char(3) not null,
  subtotal numeric(14,2) not null check (subtotal >= 0),
  shipping_amount numeric(14,2),
  other_fees numeric(14,2),
  lead_time_days integer,
  minimum_order_quantity numeric(14,3),
  stock_confirmation text not null default 'not_confirmed'
    check (stock_confirmation in ('confirmed','partial','not_confirmed')),
  warranty_terms text,
  shipping_terms text,
  payment_terms text,
  exclusions text,
  valid_until timestamptz,
  status text not null default 'draft'
    check (status in ('draft','submitted','clarification_requested','accepted','rejected','expired','withdrawn')),
  supplier_note text,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, supplier_organization_id),
  check (shipping_amount is null or shipping_amount >= 0),
  check (other_fees is null or other_fees >= 0),
  check (lead_time_days is null or lead_time_days >= 0)
);

create table if not exists public.supplier_quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.supplier_quotes(id) on delete cascade,
  request_item_id uuid not null references public.procurement_request_items(id) on delete restrict,
  quoted_product_name text not null,
  brand_or_model text,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  availability text not null default 'not_confirmed'
    check (availability in ('confirmed','partial','not_confirmed','unavailable')),
  product_evidence_note text,
  created_at timestamptz not null default now()
);

create table if not exists public.business_audit_events (
  id bigint generated always as identity primary key,
  organization_id uuid references public.business_organizations(id) on delete set null,
  actor_user_id text,
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  event_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_biz_org_members_user on public.business_organization_members(user_id);
create index if not exists idx_biz_verification_org on public.merchant_verification_cases(organization_id, status);
create index if not exists idx_supplier_catalogue_org on public.supplier_catalogue_items(organization_id, listing_status);
create index if not exists idx_procurement_buyer_status on public.procurement_requests(buyer_organization_id, status, created_at desc);
create index if not exists idx_procurement_invites_supplier on public.procurement_invitations(supplier_organization_id, status);
create index if not exists idx_supplier_quotes_request on public.supplier_quotes(request_id, status);
create index if not exists idx_business_audit_org_created on public.business_audit_events(organization_id, created_at desc);


-- No policies are created until Managed Better Auth is provisioned
-- and cross-tenant authorization has been tested with a non-owner DB role.
alter table public.business_organizations enable row level security;
alter table public.business_organizations enable row level security;
alter table public.business_organization_members enable row level security;
alter table public.business_organization_members enable row level security;
alter table public.merchant_verification_cases enable row level security;
alter table public.merchant_verification_cases enable row level security;
alter table public.merchant_verification_evidence enable row level security;
alter table public.merchant_verification_evidence enable row level security;
alter table public.supplier_catalogue_items enable row level security;
alter table public.supplier_catalogue_items enable row level security;
alter table public.procurement_requests enable row level security;
alter table public.procurement_requests enable row level security;
alter table public.procurement_request_items enable row level security;
alter table public.procurement_request_items enable row level security;
alter table public.procurement_invitations enable row level security;
alter table public.procurement_invitations enable row level security;
alter table public.supplier_quotes enable row level security;
alter table public.supplier_quotes enable row level security;
alter table public.supplier_quote_items enable row level security;
alter table public.supplier_quote_items enable row level security;
alter table public.business_audit_events enable row level security;
alter table public.business_audit_events enable row level security;

-- Default PostgreSQL privileges on newly created tables allow the owner.
-- Explicitly revoke any other previously-granted PUBLIC privileges.
revoke all on table public.business_organizations from public;
revoke all on table public.business_organization_members from public;
revoke all on table public.merchant_verification_cases from public;
revoke all on table public.merchant_verification_evidence from public;
revoke all on table public.supplier_catalogue_items from public;
revoke all on table public.procurement_requests from public;
revoke all on table public.procurement_request_items from public;
revoke all on table public.procurement_invitations from public;
revoke all on table public.supplier_quotes from public;
revoke all on table public.supplier_quote_items from public;
revoke all on table public.business_audit_events from public;

create table if not exists public.novera_schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);
insert into public.novera_schema_migrations(version)
values ('202612100001') on conflict (version) do nothing;
revoke all on table public.novera_schema_migrations from public;
commit;
