-- Neon branch novera-preview only. Creates internal draft records from accepted quotes.
begin;

create table if not exists public.business_purchase_order_drafts (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  quote_id uuid not null unique references public.supplier_quotes(id) on delete restrict,
  request_id uuid not null unique references public.procurement_requests(id) on delete restrict,
  buyer_organization_id uuid not null references public.business_organizations(id) on delete restrict,
  supplier_organization_id uuid not null references public.business_organizations(id) on delete restrict,
  created_by text not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.business_purchase_order_drafts enable row level security;
alter table public.business_purchase_order_drafts force row level security;
revoke all on table public.business_purchase_order_drafts from public;

drop policy if exists novera_purchase_order_draft_owner_read on public.business_purchase_order_drafts;
create policy novera_purchase_order_draft_owner_read on public.business_purchase_order_drafts
  for select using (exists (
    select 1 from public.business_organization_members m
    where m.organization_id = business_purchase_order_drafts.buyer_organization_id
      and m.user_id = public.novera_current_user_id() and m.role = 'owner'
  ));

drop policy if exists novera_purchase_order_draft_owner_create on public.business_purchase_order_drafts;
create policy novera_purchase_order_draft_owner_create on public.business_purchase_order_drafts
  for insert with check (
    created_by = public.novera_current_user_id() and public.novera_can_decide_quote(request_id)
    and exists (
      select 1 from public.supplier_quotes q
      join public.procurement_requests r on r.id = q.request_id
      where q.id = business_purchase_order_drafts.quote_id and q.status = 'accepted'
        and q.request_id = business_purchase_order_drafts.request_id
        and q.supplier_organization_id = business_purchase_order_drafts.supplier_organization_id
        and r.buyer_organization_id = business_purchase_order_drafts.buyer_organization_id
    )
  );

insert into public.novera_schema_migrations(version)
values ('202612130003') on conflict (version) do nothing;

commit;
