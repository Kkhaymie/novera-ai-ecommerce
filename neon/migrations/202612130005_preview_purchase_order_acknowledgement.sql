-- Neon branch novera-preview only. Receipt acknowledgement keeps the order issued.
begin;

alter table public.business_purchase_order_drafts
  add column if not exists acknowledged_by text,
  add column if not exists acknowledged_at timestamptz;

alter table public.business_purchase_order_drafts drop constraint if exists novera_purchase_order_acknowledgement_shape;
alter table public.business_purchase_order_drafts add constraint novera_purchase_order_acknowledgement_shape check (
  (acknowledged_by is null and acknowledged_at is null)
  or (status = 'issued' and acknowledged_by is not null and acknowledged_at is not null
      and issued_at is not null and acknowledged_at >= issued_at)
);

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

  if old.status = 'issued' and new.status = 'issued'
     and old.acknowledged_at is null and old.acknowledged_by is null
     and new.acknowledged_at >= old.issued_at and new.acknowledged_by = public.novera_current_user_id()
     and public.novera_verified_supplier_actor(old.supplier_organization_id)
     and row(new.approved_by, new.approved_at, new.issued_by, new.issued_at, new.issued_reference)
           is not distinct from row(old.approved_by, old.approved_at, old.issued_by, old.issued_at, old.issued_reference) then
    return new;
  end if;

  if old.status = 'draft' and new.status = 'approved'
     and new.approved_by = public.novera_current_user_id()
     and new.acknowledged_by is null and new.acknowledged_at is null then
    return new;
  end if;

  if old.status = 'approved' and new.status = 'issued'
     and new.issued_by = public.novera_current_user_id()
     and new.acknowledged_by is null and new.acknowledged_at is null
     and new.issued_reference = 'PO-' || substring(old.reference from 5)
     and row(new.approved_by, new.approved_at) is not distinct from row(old.approved_by, old.approved_at)
     and old.snapshot->>'total' is not null then
    return new;
  end if;

  raise exception 'Invalid purchase order status transition' using errcode = '23514';
end;
$$;

drop policy if exists novera_purchase_order_supplier_acknowledge on public.business_purchase_order_drafts;
create policy novera_purchase_order_supplier_acknowledge on public.business_purchase_order_drafts
  for update using (
    status = 'issued' and acknowledged_at is null and public.novera_verified_supplier_actor(supplier_organization_id)
  ) with check (
    status = 'issued' and acknowledged_at is not null and acknowledged_by = public.novera_current_user_id()
    and public.novera_verified_supplier_actor(supplier_organization_id)
  );

insert into public.novera_schema_migrations(version)
values ('202612130005') on conflict (version) do nothing;

commit;
