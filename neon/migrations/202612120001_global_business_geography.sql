-- Novera global business geography
-- Apply only to the novera-preview Neon branch before using the updated
-- business onboarding API. Production must remain unchanged.
begin;

alter table public.business_organizations
  add column if not exists primary_operating_country_code char(2);

-- Existing organisations retain their current country as their primary
-- operating country until an owner updates the profile.
update public.business_organizations
set primary_operating_country_code = country_code
where primary_operating_country_code is null;

alter table public.business_organizations
  alter column primary_operating_country_code set not null;

create index if not exists idx_business_org_primary_operating_country
  on public.business_organizations(primary_operating_country_code);

insert into public.novera_schema_migrations(version)
values ('202612120001')
on conflict (version) do nothing;

comment on column public.business_organizations.country_code is
  'ISO 3166-1 alpha-2 country where the business is legally registered.';
comment on column public.business_organizations.primary_operating_country_code is
  'ISO 3166-1 alpha-2 primary country where the business operates.';
comment on column public.business_organizations.operating_regions is
  'Additional ISO 3166-1 alpha-2 countries where the business operates.';

commit;
