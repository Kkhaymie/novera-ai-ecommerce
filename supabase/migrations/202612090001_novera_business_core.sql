-- Novera Business core schema
-- Preview-branch migration artifact only. NOT applied to any database.
-- Apply only after a dedicated Novera Supabase project is provisioned and verified.

create extension if not exists pgcrypto;

create table if not exists public.business_organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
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
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','buyer','supplier','viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists public.merchant_verification_cases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.business_organizations(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','submitted','under_review','verified','rejected','expired')),
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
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
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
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
  created_by uuid not null references auth.users(id) on delete restrict,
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
  invited_by uuid not null references auth.users(id) on delete restrict,
  status text not null default 'invited'
    check (status in ('invited','viewed','declined','responded','withdrawn')),
  invited_at timestamptz not null default now(),
  unique (request_id, supplier_organization_id)
);

create table if not exists public.supplier_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  supplier_organization_id uuid not null references public.business_organizations(id) on delete restrict,
  submitted_by uuid not null references auth.users(id) on delete restrict,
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
  actor_user_id uuid references auth.users(id) on delete set null,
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

-- Membership lookups require a narrowly scoped SECURITY DEFINER helper to avoid
-- recursive RLS evaluation. Keep these helpers in a non-exposed schema, pin the
-- search_path, and require an authenticated caller in every helper.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.novera_is_org_member(target_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.business_organization_members m
    where m.organization_id = target_org and m.user_id = auth.uid()
  );
$$;

create or replace function private.novera_has_org_role(target_org uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.business_organization_members m
    where m.organization_id = target_org
      and m.user_id = auth.uid()
      and m.role = any(allowed_roles)
  );
$$;

create or replace function private.novera_is_invited_supplier(target_request uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.procurement_invitations i
    join public.business_organization_members m
      on m.organization_id = i.supplier_organization_id
    where i.request_id = target_request
      and m.user_id = auth.uid()
      and i.status in ('invited','viewed','responded')
  );
$$;

create or replace function private.novera_is_verified_supplier(target_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.business_organizations o
    join public.merchant_verification_cases v
      on v.organization_id = o.id
    where o.id = target_org
      and o.status = 'active'
      and v.status = 'verified'
  );
$$;

create or replace function private.novera_is_platform_admin()
returns boolean
language sql stable
set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'platform_admin';
$$;

revoke all on function private.novera_is_org_member(uuid) from public;
revoke all on function private.novera_has_org_role(uuid, text[]) from public;
revoke all on function private.novera_is_invited_supplier(uuid) from public;
revoke all on function private.novera_is_verified_supplier(uuid) from public;
revoke all on function private.novera_is_platform_admin() from public;
grant execute on function private.novera_is_org_member(uuid) to authenticated;
grant execute on function private.novera_has_org_role(uuid, text[]) to authenticated;
grant execute on function private.novera_is_invited_supplier(uuid) to authenticated;
grant execute on function private.novera_is_verified_supplier(uuid) to authenticated;
grant execute on function private.novera_is_platform_admin() to authenticated;

alter table public.business_organizations enable row level security;
alter table public.business_organization_members enable row level security;
alter table public.merchant_verification_cases enable row level security;
alter table public.merchant_verification_evidence enable row level security;
alter table public.supplier_catalogue_items enable row level security;
alter table public.procurement_requests enable row level security;
alter table public.procurement_request_items enable row level security;
alter table public.procurement_invitations enable row level security;
alter table public.supplier_quotes enable row level security;
alter table public.supplier_quote_items enable row level security;
alter table public.business_audit_events enable row level security;

create policy "org members can view their organizations"
on public.business_organizations for select to authenticated
using (private.novera_is_org_member(id) or owner_user_id = auth.uid());

create policy "platform admins can view all organizations"
on public.business_organizations for select to authenticated
using (private.novera_is_platform_admin());

create policy "authenticated users can create buyer or supplier organizations"
on public.business_organizations for insert to authenticated
with check (owner_user_id = auth.uid() and status = 'pending');

create policy "org owners and admins can update organization profile fields"
on public.business_organizations for update to authenticated
using (private.novera_has_org_role(id, array['owner','admin']))
with check (
  private.novera_has_org_role(id, array['owner','admin'])
  and status = 'pending'
);

create policy "platform admins can activate or suspend organizations"
on public.business_organizations for update to authenticated
using (private.novera_is_platform_admin())
with check (private.novera_is_platform_admin());

create policy "members can view organization membership"
on public.business_organization_members for select to authenticated
using (private.novera_is_org_member(organization_id));

create policy "organization owners can add members"
on public.business_organization_members for insert to authenticated
with check (
  user_id = auth.uid() and role = 'owner'
  and exists (
    select 1 from public.business_organizations o
    where o.id = organization_id and o.owner_user_id = auth.uid()
  )
  or private.novera_has_org_role(organization_id, array['owner','admin'])
);

-- Membership role changes are intentionally server-admin-only.
-- Do not permit tenant admins to promote themselves or others to owner.

create policy "members can view verification cases"
on public.merchant_verification_cases for select to authenticated
using (private.novera_is_org_member(organization_id) or private.novera_is_platform_admin());

create policy "owners and admins can create verification cases"
on public.merchant_verification_cases for insert to authenticated
with check (
  private.novera_has_org_role(organization_id, array['owner','admin'])
  and submitted_by = auth.uid()
);

create policy "platform admins review merchant verification cases"
on public.merchant_verification_cases for update to authenticated
using (private.novera_is_platform_admin())
with check (private.novera_is_platform_admin());

create policy "members and platform admins can view verification evidence metadata"
on public.merchant_verification_evidence for select to authenticated
using (
  private.novera_is_platform_admin()
  or exists (
    select 1 from public.merchant_verification_cases c
    where c.id = case_id and private.novera_is_org_member(c.organization_id)
  )
);

create policy "platform admins can review verification evidence"
on public.merchant_verification_evidence for update to authenticated
using (private.novera_is_platform_admin())
with check (private.novera_is_platform_admin());

create policy "owners and admins can add verification evidence metadata"
on public.merchant_verification_evidence for insert to authenticated
with check (
  submitted_by = auth.uid() and exists (
    select 1 from public.merchant_verification_cases c
    where c.id = case_id and private.novera_has_org_role(c.organization_id, array['owner','admin'])
  )
);

create policy "supplier members and platform admins can view catalogue"
on public.supplier_catalogue_items for select to authenticated
using (
  private.novera_has_org_role(organization_id, array['owner','admin','supplier'])
  or private.novera_is_platform_admin()
);

create policy "supplier members can create catalogue drafts"
on public.supplier_catalogue_items for insert to authenticated
with check (
  private.novera_has_org_role(organization_id, array['owner','admin','supplier'])
  and listing_status = 'draft'
);

create policy "verified suppliers can submit catalogue listings"
on public.supplier_catalogue_items for update to authenticated
using (private.novera_has_org_role(organization_id, array['owner','admin','supplier']))
with check (
  private.novera_has_org_role(organization_id, array['owner','admin','supplier'])
  and listing_status in ('draft','submitted','archived')
  and (listing_status <> 'submitted' or private.novera_is_verified_supplier(organization_id))
);

create policy "platform admins review catalogue listings"
on public.supplier_catalogue_items for update to authenticated
using (private.novera_is_platform_admin())
with check (private.novera_is_platform_admin());

create policy "buyer members can view their procurement requests"
on public.procurement_requests for select to authenticated
using (
  private.novera_is_platform_admin()
  or private.novera_is_org_member(buyer_organization_id)
  or private.novera_is_invited_supplier(id)
);

create policy "buyer owners admins and buyers can create procurement requests"
on public.procurement_requests for insert to authenticated
with check (
  private.novera_has_org_role(buyer_organization_id, array['owner','admin','buyer'])
  and created_by = auth.uid()
);

create policy "buyer owners admins and buyers can update procurement requests"
on public.procurement_requests for update to authenticated
using (private.novera_has_org_role(buyer_organization_id, array['owner','admin','buyer']))
with check (private.novera_has_org_role(buyer_organization_id, array['owner','admin','buyer']));

create policy "request participants can view request items"
on public.procurement_request_items for select to authenticated
using (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and (private.novera_is_platform_admin()
        or private.novera_is_org_member(r.buyer_organization_id)
        or private.novera_is_invited_supplier(r.id))
  )
);

create policy "buyer members can manage request items while drafting"
on public.procurement_request_items for all to authenticated
using (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and r.status = 'draft'
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
)
with check (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and r.status = 'draft'
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
);

create policy "request participants can view procurement invitations"
on public.procurement_invitations for select to authenticated
using (
  private.novera_is_org_member(supplier_organization_id)
  or exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
);

create policy "buyer members can create procurement invitations"
on public.procurement_invitations for insert to authenticated
with check (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
);

create policy "buyer members can update procurement invitations"
on public.procurement_invitations for update to authenticated
using (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
)
with check (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
);

create policy "request participants can view supplier quotes"
on public.supplier_quotes for select to authenticated
using (
  private.novera_is_platform_admin()
  or private.novera_is_org_member(supplier_organization_id)
  or exists (
    select 1 from public.procurement_requests r
    where r.id = request_id and private.novera_is_org_member(r.buyer_organization_id)
  )
);

create policy "invited suppliers can submit their own quotes"
on public.supplier_quotes for insert to authenticated
with check (
  private.novera_has_org_role(supplier_organization_id, array['owner','admin','supplier'])
  and submitted_by = auth.uid()
  and private.novera_is_invited_supplier(request_id)
);

create policy "suppliers can update their own unaccepted quotes"
on public.supplier_quotes for update to authenticated
using (
  private.novera_has_org_role(supplier_organization_id, array['owner','admin','supplier'])
  and status in ('draft','submitted','clarification_requested')
)
with check (
  private.novera_has_org_role(supplier_organization_id, array['owner','admin','supplier'])
  and status in ('draft','submitted','clarification_requested','withdrawn')
);

create policy "buyer members can accept or reject supplier quotes"
on public.supplier_quotes for update to authenticated
using (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
)
with check (
  exists (
    select 1 from public.procurement_requests r
    where r.id = request_id
      and private.novera_has_org_role(r.buyer_organization_id, array['owner','admin','buyer'])
  )
  and status in ('accepted','rejected','clarification_requested')
);

create policy "quote participants can view quote line items"
on public.supplier_quote_items for select to authenticated
using (
  exists (
    select 1 from public.supplier_quotes q
    join public.procurement_requests r on r.id = q.request_id
    where q.id = quote_id
      and (private.novera_is_platform_admin()
        or private.novera_is_org_member(q.supplier_organization_id)
        or private.novera_is_org_member(r.buyer_organization_id))
  )
);

create policy "invited suppliers can manage their quote line items"
on public.supplier_quote_items for all to authenticated
using (
  exists (
    select 1 from public.supplier_quotes q
    where q.id = quote_id
      and private.novera_has_org_role(q.supplier_organization_id, array['owner','admin','supplier'])
      and private.novera_is_invited_supplier(q.request_id)
      and q.status in ('draft','submitted','clarification_requested')
  )
)
with check (
  exists (
    select 1 from public.supplier_quotes q
    where q.id = quote_id
      and private.novera_has_org_role(q.supplier_organization_id, array['owner','admin','supplier'])
      and q.status in ('draft','submitted','clarification_requested')
  )
);

create policy "organization members and platform admins can view audit events"
on public.business_audit_events for select to authenticated
using (
  private.novera_is_platform_admin()
  or (organization_id is not null and private.novera_is_org_member(organization_id))
);

-- Audit events are written only by trusted server-side operations (service role).
-- Tenant clients cannot manufacture or rewrite their own audit history.

-- updated_at is maintained by the API layer for explicit, auditable writes.
-- Private storage bucket policies for merchant evidence must be configured separately
-- before any document upload is enabled.

-- Platform review and merchant approval are intentionally separate from merchant self-service.
-- Assign the platform_admin claim only through a trusted server-side Supabase Auth Admin operation.
-- Do not expose service-role credentials to the browser.
