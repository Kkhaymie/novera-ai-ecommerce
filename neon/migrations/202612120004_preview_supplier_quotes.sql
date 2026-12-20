-- Neon branch novera-preview only. Apply after buyer procurement.
begin;

alter table public.supplier_quotes add column if not exists supplier_name_snapshot text;

create or replace function public.novera_verified_supplier_actor(org uuid)
returns boolean language sql stable security invoker set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.business_organizations o
    join public.business_organization_members m on m.organization_id = o.id
    join public.merchant_verification_cases v on v.organization_id = o.id
    where o.id = org and m.role = 'owner' and m.user_id = public.novera_current_user_id()
      and o.owner_user_id = m.user_id and o.status in ('pending', 'active')
      and o.organization_type in ('supplier', 'both') and v.status = 'verified'
  )
$$;

drop policy if exists novera_invitation_actor_read on public.procurement_invitations;
create policy novera_invitation_actor_read on public.procurement_invitations for select using (
  (status in ('invited', 'viewed', 'responded') and public.novera_verified_supplier_actor(supplier_organization_id))
  or (current_setting('app.verification_reviewer', true) = 'on' and invited_by = public.novera_current_user_id())
);

drop policy if exists novera_rfq_invited_read on public.procurement_requests;
create policy novera_rfq_invited_read on public.procurement_requests for select using (
  public.novera_can_review_verification(buyer_organization_id, created_by)
  or exists (
    select 1 from public.procurement_invitations pi
    where pi.request_id = procurement_requests.id
      and pi.status in ('invited', 'viewed', 'responded')
      and public.novera_verified_supplier_actor(pi.supplier_organization_id)
  )
);

drop policy if exists novera_invitation_reviewer_insert on public.procurement_invitations;
create policy novera_invitation_reviewer_insert on public.procurement_invitations for insert with check (
  status = 'invited' and invited_by = public.novera_current_user_id()
  and exists (
    select 1 from public.procurement_requests r where r.id = procurement_invitations.request_id
      and r.status in ('submitted', 'sourcing')
      and r.buyer_organization_id <> procurement_invitations.supplier_organization_id
      and public.novera_can_review_verification(r.buyer_organization_id, r.created_by)
  )
  and exists (
    select 1 from public.merchant_verification_cases v
    where v.organization_id = procurement_invitations.supplier_organization_id
      and v.status = 'verified'
      and v.organization_snapshot->>'organization_type' in ('supplier', 'both')
      and public.novera_can_review_verification(v.organization_id, v.submitted_by)
  )
);

drop policy if exists novera_invitation_reviewer_audit on public.business_audit_events;
create policy novera_invitation_reviewer_audit on public.business_audit_events for insert with check (
  actor_user_id = public.novera_current_user_id() and event_type = 'rfq.supplier_invited'
  and entity_type = 'procurement_invitation'
  and exists (
    select 1 from public.procurement_invitations pi
    join public.procurement_requests r on r.id = pi.request_id
    where pi.id = business_audit_events.entity_id and pi.invited_by = public.novera_current_user_id()
      and r.buyer_organization_id = business_audit_events.organization_id
      and public.novera_can_review_verification(r.buyer_organization_id, r.created_by)
  )
);

drop policy if exists novera_quote_participant_read on public.supplier_quotes;
create policy novera_quote_participant_read on public.supplier_quotes for select using (
  public.novera_verified_supplier_actor(supplier_organization_id)
  or (status <> 'draft' and exists (
    select 1 from public.procurement_requests r
    join public.business_organization_members m on m.organization_id = r.buyer_organization_id
    where r.id = supplier_quotes.request_id and m.user_id = public.novera_current_user_id() and m.role = 'owner'
  ))
);

drop policy if exists novera_quote_invited_insert on public.supplier_quotes;
create policy novera_quote_invited_insert on public.supplier_quotes for insert with check (
  status = 'submitted' and submitted_at is not null and submitted_by = public.novera_current_user_id()
  and public.novera_verified_supplier_actor(supplier_organization_id)
  and exists (
    select 1 from public.procurement_invitations pi
    join public.procurement_requests r on r.id = pi.request_id
    where pi.request_id = supplier_quotes.request_id
      and pi.supplier_organization_id = supplier_quotes.supplier_organization_id
      and pi.status in ('invited', 'viewed') and r.status in ('submitted', 'sourcing')
  )
);

drop policy if exists novera_quote_item_participant_read on public.supplier_quote_items;
create policy novera_quote_item_participant_read on public.supplier_quote_items for select using (
  exists (select 1 from public.supplier_quotes q where q.id = supplier_quote_items.quote_id)
);

drop policy if exists novera_quote_item_submitter_insert on public.supplier_quote_items;
create policy novera_quote_item_submitter_insert on public.supplier_quote_items for insert with check (
  exists (
    select 1 from public.supplier_quotes q join public.procurement_request_items i on i.request_id = q.request_id
    where q.id = supplier_quote_items.quote_id and i.id = supplier_quote_items.request_item_id
      and q.submitted_by = public.novera_current_user_id()
      and public.novera_verified_supplier_actor(q.supplier_organization_id)
      and i.quantity = supplier_quote_items.quantity
  )
);

insert into public.novera_schema_migrations(version)
values ('202612120004') on conflict (version) do nothing;

commit;
