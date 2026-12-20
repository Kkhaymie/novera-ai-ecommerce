-- Neon branch novera-preview only. Apply after the quote decision migration.
-- Deploy the conflict-target compatibility change before this migration.
begin;

alter table public.supplier_quotes
  add column if not exists revision_number integer not null default 1,
  add column if not exists supersedes_quote_id uuid references public.supplier_quotes(id) on delete restrict;

alter table public.supplier_quotes
  drop constraint if exists novera_quote_revision_shape;
alter table public.supplier_quotes
  add constraint novera_quote_revision_shape check (
    (revision_number = 1 and supersedes_quote_id is null)
    or (revision_number > 1 and supersedes_quote_id is not null)
  );

create unique index if not exists novera_unique_supplier_quote_revision
  on public.supplier_quotes(request_id, supplier_organization_id, revision_number);
create unique index if not exists novera_unique_quote_successor
  on public.supplier_quotes(supersedes_quote_id) where supersedes_quote_id is not null;

alter table public.supplier_quotes
  drop constraint if exists supplier_quotes_request_id_supplier_organization_id_key;

create or replace function public.novera_valid_quote_revision(rfq uuid, supplier uuid, version_number integer, prior uuid)
returns boolean language sql stable security invoker set search_path = pg_catalog, public
as $$
  select (version_number = 1 and prior is null) or exists (
    select 1 from public.supplier_quotes old
    where old.id = prior and old.request_id = rfq and old.supplier_organization_id = supplier
      and old.status = 'rejected' and old.revision_number + 1 = version_number
  )
$$;

drop policy if exists novera_quote_invited_insert on public.supplier_quotes;
create policy novera_quote_invited_insert on public.supplier_quotes for insert with check (
  status = 'submitted' and submitted_at is not null and submitted_by = public.novera_current_user_id()
  and public.novera_verified_supplier_actor(supplier_organization_id)
  and public.novera_valid_quote_revision(request_id, supplier_organization_id, revision_number, supersedes_quote_id)
  and exists (
    select 1 from public.procurement_invitations pi
    join public.procurement_requests r on r.id = pi.request_id
    where pi.request_id = supplier_quotes.request_id
      and pi.supplier_organization_id = supplier_quotes.supplier_organization_id
      and pi.status in ('invited', 'viewed') and r.status in ('submitted', 'sourcing')
  )
);

insert into public.novera_schema_migrations(version)
values ('202612130002') on conflict (version) do nothing;

commit;
