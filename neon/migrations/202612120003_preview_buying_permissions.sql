-- Neon branch novera-preview only. Apply after merchant verification.
begin;

create table if not exists public.business_buying_approvals (
  organization_id uuid primary key references public.business_organizations(id) on delete cascade,
  verification_case_id uuid not null unique references public.merchant_verification_cases(id) on delete restrict,
  approved_by text not null,
  reason text not null check (length(trim(reason)) between 1 and 1000),
  approved_at timestamptz not null default now()
);

alter table public.business_buying_approvals enable row level security;
alter table public.business_buying_approvals force row level security;
revoke all on table public.business_buying_approvals from public;

create or replace function public.novera_eligible_buying_review(org uuid, verification uuid)
returns boolean language sql stable security invoker set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.merchant_verification_cases v
    where v.id = verification and v.organization_id = org and v.status = 'verified'
      and v.organization_snapshot->>'organization_type' in ('buyer', 'both')
      and public.novera_can_review_verification(org, v.submitted_by)
  )
$$;

drop policy if exists novera_buying_approval_read on public.business_buying_approvals;
create policy novera_buying_approval_read on public.business_buying_approvals for select using (
  exists (
    select 1 from public.business_organization_members m
    where m.organization_id = business_buying_approvals.organization_id
      and m.user_id = public.novera_current_user_id() and m.role = 'owner'
  ) or public.novera_eligible_buying_review(organization_id, verification_case_id)
);

drop policy if exists novera_buying_approval_insert on public.business_buying_approvals;
create policy novera_buying_approval_insert on public.business_buying_approvals for insert with check (
  approved_by = public.novera_current_user_id()
  and public.novera_eligible_buying_review(organization_id, verification_case_id)
);

drop policy if exists novera_buying_approval_audit on public.business_audit_events;
create policy novera_buying_approval_audit on public.business_audit_events for insert with check (
  actor_user_id = public.novera_current_user_id()
  and event_type = 'buying.approved' and entity_type = 'business_buying_approval'
  and entity_id = organization_id
  and exists (
    select 1 from public.business_buying_approvals a
    where a.organization_id = business_audit_events.organization_id
      and a.approved_by = public.novera_current_user_id()
      and public.novera_eligible_buying_review(a.organization_id, a.verification_case_id)
  )
);

drop policy if exists novera_rfq_owner_read on public.procurement_requests;
create policy novera_rfq_owner_read on public.procurement_requests for select using (
  exists (
    select 1 from public.business_organization_members m
    where m.organization_id = buyer_organization_id
      and m.user_id = public.novera_current_user_id() and m.role = 'owner'
  )
);

drop policy if exists novera_rfq_owner_submit on public.procurement_requests;
create policy novera_rfq_owner_submit on public.procurement_requests for insert with check (
  status = 'submitted' and submitted_at is not null and created_by = public.novera_current_user_id()
  and exists (
    select 1 from public.business_organizations o
    join public.business_organization_members m on m.organization_id = o.id
    join public.business_buying_approvals a on a.organization_id = o.id
    join public.merchant_verification_cases v on v.id = a.verification_case_id and v.organization_id = o.id
    where o.id = buyer_organization_id and o.owner_user_id = public.novera_current_user_id()
      and m.user_id = o.owner_user_id and m.role = 'owner'
      and o.organization_type in ('buyer', 'both') and o.status in ('pending', 'active')
      and v.status = 'verified'
  )
);

drop policy if exists novera_rfq_item_owner_read on public.procurement_request_items;
create policy novera_rfq_item_owner_read on public.procurement_request_items for select using (
  exists (select 1 from public.procurement_requests r where r.id = request_id)
);

drop policy if exists novera_rfq_item_owner_insert on public.procurement_request_items;
create policy novera_rfq_item_owner_insert on public.procurement_request_items for insert with check (
  exists (
    select 1 from public.procurement_requests r
    join public.business_buying_approvals a on a.organization_id = r.buyer_organization_id
    join public.merchant_verification_cases v on v.id = a.verification_case_id and v.organization_id = r.buyer_organization_id
    join public.business_organizations o on o.id = r.buyer_organization_id
    where r.id = request_id and r.created_by = public.novera_current_user_id()
      and r.status = 'submitted' and v.status = 'verified' and o.status in ('pending', 'active')
  )
);

insert into public.novera_schema_migrations(version)
values ('202612120003') on conflict (version) do nothing;

commit;
