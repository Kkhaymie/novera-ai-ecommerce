-- Novera Commerce Preview only. Requires the core business and geography migrations.
begin;

alter table public.merchant_verification_cases
  add column if not exists organization_snapshot jsonb;

create unique index if not exists novera_one_current_verification_per_org
  on public.merchant_verification_cases (organization_id)
  where status in ('submitted', 'under_review', 'verified');

drop policy if exists novera_verification_cases_member on public.merchant_verification_cases;

drop policy if exists novera_verification_owner_read on public.merchant_verification_cases;
create policy novera_verification_owner_read on public.merchant_verification_cases
  for select using (exists (
    select 1 from public.business_organization_members m
    where m.organization_id = merchant_verification_cases.organization_id
      and m.user_id = public.novera_current_user_id() and m.role = 'owner'
  ));

drop policy if exists novera_verification_owner_submit on public.merchant_verification_cases;
create policy novera_verification_owner_submit on public.merchant_verification_cases
  for insert with check (
    status = 'submitted' and submitted_by = public.novera_current_user_id()
    and reviewed_by is null and reviewed_at is null and reviewer_notes is null
    and exists (
      select 1 from public.business_organizations o
      join public.business_organization_members m on m.organization_id = o.id
      where o.id = merchant_verification_cases.organization_id and o.status = 'pending'
        and o.owner_user_id = public.novera_current_user_id()
        and m.user_id = o.owner_user_id and m.role = 'owner'
    )
  );

-- The API sets this transaction-local flag only after validating the signed
-- session and matching its subject against the server-side reviewer allowlist.
create or replace function public.novera_can_review_verification(org uuid, submitter text)
returns boolean language sql stable security invoker set search_path = pg_catalog, public
as $$
  select current_setting('app.verification_reviewer', true) = 'on'
    and public.novera_current_user_id() is not null
    and submitter <> public.novera_current_user_id()
    and not exists (
      select 1 from public.business_organization_members m
      where m.organization_id = org and m.user_id = public.novera_current_user_id()
    )
$$;

drop policy if exists novera_verification_reviewer_read on public.merchant_verification_cases;
create policy novera_verification_reviewer_read on public.merchant_verification_cases
  for select using (public.novera_can_review_verification(organization_id, submitted_by));

drop policy if exists novera_verification_reviewer_decide on public.merchant_verification_cases;
create policy novera_verification_reviewer_decide on public.merchant_verification_cases
  for update using (
    status in ('submitted', 'under_review')
    and public.novera_can_review_verification(organization_id, submitted_by)
  ) with check (
    status in ('verified', 'rejected') and reviewed_by = public.novera_current_user_id()
    and reviewed_at is not null and length(trim(reviewer_notes)) between 1 and 1000
    and public.novera_can_review_verification(organization_id, submitted_by)
  );

drop policy if exists novera_verification_reviewer_audit on public.business_audit_events;
create policy novera_verification_reviewer_audit on public.business_audit_events
  for insert with check (
    actor_user_id = public.novera_current_user_id()
    and entity_type = 'merchant_verification_case' and event_type = 'verification.decided'
    and exists (
      select 1 from public.merchant_verification_cases c
      where c.id = business_audit_events.entity_id
        and c.organization_id = business_audit_events.organization_id
        and c.reviewed_by = public.novera_current_user_id()
        and public.novera_can_review_verification(c.organization_id, c.submitted_by)
    )
  );

insert into public.novera_schema_migrations(version)
values ('202612120002') on conflict (version) do nothing;

commit;
