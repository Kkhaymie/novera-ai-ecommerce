-- Neon branch novera-preview only. Approval and issuance are in-app Preview states.
begin;

alter table public.business_purchase_order_drafts
  add column if not exists status text not null default 'draft',
  add column if not exists approved_by text,
  add column if not exists approved_at timestamptz,
  add column if not exists issued_by text,
  add column if not exists issued_at timestamptz,
  add column if not exists issued_reference text;

alter table public.business_purchase_order_drafts drop constraint if exists novera_purchase_order_status_shape;
alter table public.business_purchase_order_drafts add constraint novera_purchase_order_status_shape check (
  (status = 'draft' and approved_by is null and approved_at is null
    and issued_by is null and issued_at is null and issued_reference is null)
  or (status = 'approved' and approved_by is not null and approved_at is not null
    and issued_by is null and issued_at is null and issued_reference is null)
  or (status = 'issued' and approved_by is not null and approved_at is not null
    and issued_by is not null and issued_at >= approved_at and issued_at is not null and issued_reference is not null)
);
create unique index if not exists novera_purchase_order_issued_reference
  on public.business_purchase_order_drafts(issued_reference) where issued_reference is not null;

create or replace function public.novera_enforce_purchase_order_transition()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public
as $$
begin
  if row(new.id, new.reference, new.quote_id, new.request_id, new.buyer_organization_id,
         new.supplier_organization_id, new.created_by, new.created_at, new.snapshot)
    is distinct from
     row(old.id, old.reference, old.quote_id, old.request_id, old.buyer_organization_id,
         old.supplier_organization_id, old.created_by, old.created_at, old.snapshot) then
    raise exception 'Purchase order quote snapshot is immutable' using errcode = '23514';
  end if;

  if old.status = 'draft' and new.status = 'approved'
     and new.approved_by = public.novera_current_user_id() then
    return new;
  end if;

  if old.status = 'approved' and new.status = 'issued'
     and new.issued_by = public.novera_current_user_id()
     and new.issued_reference = 'PO-' || substring(old.reference from 5)
     and row(new.approved_by, new.approved_at) is not distinct from row(old.approved_by, old.approved_at)
     and old.snapshot->>'total' is not null then
    return new;
  end if;

  raise exception 'Invalid purchase order status transition' using errcode = '23514';
end;
$$;

drop trigger if exists novera_purchase_order_transition on public.business_purchase_order_drafts;
create trigger novera_purchase_order_transition before update on public.business_purchase_order_drafts
  for each row execute function public.novera_enforce_purchase_order_transition();

drop policy if exists novera_purchase_order_draft_owner_create on public.business_purchase_order_drafts;
create policy novera_purchase_order_draft_owner_create on public.business_purchase_order_drafts
  for insert with check (
    status = 'draft' and created_by = public.novera_current_user_id() and public.novera_can_decide_quote(request_id)
    and exists (
      select 1 from public.supplier_quotes q
      join public.procurement_requests r on r.id = q.request_id
      where q.id = business_purchase_order_drafts.quote_id and q.status = 'accepted'
        and q.request_id = business_purchase_order_drafts.request_id
        and q.supplier_organization_id = business_purchase_order_drafts.supplier_organization_id
        and r.buyer_organization_id = business_purchase_order_drafts.buyer_organization_id
    )
  );

drop policy if exists novera_purchase_order_buyer_transition on public.business_purchase_order_drafts;
create policy novera_purchase_order_buyer_transition on public.business_purchase_order_drafts
  for update using (
    status in ('draft', 'approved') and public.novera_can_decide_quote(request_id)
  ) with check (
    status in ('approved', 'issued') and public.novera_can_decide_quote(request_id)
  );

drop policy if exists novera_purchase_order_supplier_read on public.business_purchase_order_drafts;
create policy novera_purchase_order_supplier_read on public.business_purchase_order_drafts
  for select using (status = 'issued' and public.novera_verified_supplier_actor(supplier_organization_id));

insert into public.novera_schema_migrations(version)
values ('202612130004') on conflict (version) do nothing;

commit;
