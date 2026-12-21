-- Apply to the isolated Novera Preview database first.
begin;

create table public.pilot_catalogue_listings (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.business_organizations(id) on delete restrict,
  supplier_name text not null,
  sku text not null check (length(sku) between 1 and 64),
  product_name text not null check (length(product_name) between 2 and 160),
  specifications text not null check (length(specifications) between 2 and 1000),
  unit_price numeric(12,2) not null check (unit_price > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  stock_quantity integer not null check (stock_quantity >= 0),
  delivery_terms text not null check (length(delivery_terms) between 2 and 500),
  evidence_reference text not null check (length(evidence_reference) between 2 and 300),
  confirmed_at timestamptz not null,
  valid_until timestamptz not null check (valid_until > confirmed_at),
  recorded_by text not null,
  withdrawn_at timestamptz,
  unique (supplier_id, sku)
);

alter table public.pilot_catalogue_listings enable row level security;
alter table public.pilot_catalogue_listings force row level security;
revoke all on public.pilot_catalogue_listings from public;

create policy novera_pilot_listing_reviewer on public.pilot_catalogue_listings for all
using (current_setting('app.verification_reviewer', true) = 'on')
with check (
  current_setting('app.verification_reviewer', true) = 'on'
  and recorded_by = public.novera_current_user_id()
);

-- This context is set locally by the application after selecting the public read route.
create policy novera_pilot_listing_public on public.pilot_catalogue_listings for select
using (
  current_setting('app.public_pilot_catalogue', true) = 'on'
  and withdrawn_at is null and valid_until > now() and stock_quantity > 0
);

create policy novera_pilot_listing_supplier on public.pilot_catalogue_listings for select
using (
  withdrawn_at is null and valid_until > now()
  and public.novera_verified_supplier_actor(supplier_id)
);

alter table public.supplier_quote_items add column catalogue_snapshot jsonb;
create index novera_pilot_listing_availability on public.pilot_catalogue_listings (valid_until)
where withdrawn_at is null;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'novera_commerce_app') then
    grant select, insert, update on public.pilot_catalogue_listings to novera_commerce_app;
    grant insert (catalogue_snapshot) on public.supplier_quote_items to novera_commerce_app;
    grant select (catalogue_snapshot) on public.supplier_quote_items to novera_commerce_app;
  end if;
end
$$;

commit;
