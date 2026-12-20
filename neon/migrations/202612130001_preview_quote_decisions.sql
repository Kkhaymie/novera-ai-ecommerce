-- Neon branch novera-preview only. Apply after supplier sourcing.
begin;

alter table public.supplier_quotes
  add column if not exists buyer_decision_at timestamptz,
  add column if not exists buyer_decided_by text,
  add column if not exists buyer_decision_reason text;

create unique index if not exists novera_one_accepted_quote_per_rfq
  on public.supplier_quotes(request_id) where status = 'accepted';

create or replace function public.novera_can_decide_quote(rfq uuid)
returns boolean language sql stable security invoker set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.procurement_requests r
    join public.business_organizations o on o.id = r.buyer_organization_id
    join public.business_organization_members m on m.organization_id = o.id
    join public.business_buying_approvals a on a.organization_id = o.id
    join public.merchant_verification_cases v on v.organization_id = o.id and v.id = a.verification_case_id
    where r.id = rfq and r.status in ('submitted', 'sourcing', 'quotes_received')
      and o.owner_user_id = public.novera_current_user_id()
      and m.user_id = o.owner_user_id and m.role = 'owner'
      and o.organization_type in ('buyer','both') and o.status in ('pending','active') and v.status = 'verified'
  )
$$;

drop policy if exists novera_quote_buyer_decide on public.supplier_quotes;
create policy novera_quote_buyer_decide on public.supplier_quotes
  for update using (
    status = 'submitted' and public.novera_can_decide_quote(request_id)
  ) with check (
    status in ('accepted', 'rejected') and buyer_decided_by = public.novera_current_user_id()
    and buyer_decision_at is not null and coalesce(length(buyer_decision_reason), 0) <= 1000
    and public.novera_can_decide_quote(request_id)
  );

insert into public.novera_schema_migrations(version)
values ('202612130001') on conflict (version) do nothing;

commit;
