-- Novera tenant access policies for Neon Preview.
-- Requires Managed Better Auth and the server to set app.user_id only after
-- validating the Better Auth session. Apply only to novera-preview.
begin;

create or replace function public.novera_current_user_id()
returns text language sql stable
as $$ select nullif(current_setting('app.user_id', true), '') $$;

-- Organisations: members can read; only their owner can create/update.
drop policy if exists novera_org_select on public.business_organizations;
create policy novera_org_select on public.business_organizations
for select using (
  owner_user_id = public.novera_current_user_id()
  or exists (
    select 1 from public.business_organization_members m
    where m.organization_id = business_organizations.id
      and m.user_id = public.novera_current_user_id()
  )
);
drop policy if exists novera_org_insert on public.business_organizations;
create policy novera_org_insert on public.business_organizations
for insert with check (owner_user_id = public.novera_current_user_id());
drop policy if exists novera_org_update on public.business_organizations;
create policy novera_org_update on public.business_organizations
for update using (owner_user_id = public.novera_current_user_id())
with check (owner_user_id = public.novera_current_user_id());

-- Memberships: a user can see their own membership rows. The API creates the
-- initial owner membership in the same transaction as the organisation.
drop policy if exists novera_members_select on public.business_organization_members;
create policy novera_members_select on public.business_organization_members
for select using (user_id = public.novera_current_user_id());
drop policy if exists novera_members_insert on public.business_organization_members;
create policy novera_members_insert on public.business_organization_members
for insert with check (
  user_id = public.novera_current_user_id()
  and role = 'owner'
  and exists (
    select 1 from public.business_organizations o
    where o.id = business_organization_members.organization_id
      and o.owner_user_id = public.novera_current_user_id()
  )
);

-- Child records are visible only to a member of the parent organisation.
drop policy if exists novera_verification_cases_member on public.merchant_verification_cases;
create policy novera_verification_cases_member on public.merchant_verification_cases
for all using (exists (select 1 from public.business_organization_members m where m.organization_id = merchant_verification_cases.organization_id and m.user_id = public.novera_current_user_id()))
with check (exists (select 1 from public.business_organization_members m where m.organization_id = merchant_verification_cases.organization_id and m.user_id = public.novera_current_user_id()));
drop policy if exists novera_catalogue_member on public.supplier_catalogue_items;
create policy novera_catalogue_member on public.supplier_catalogue_items
for all using (exists (select 1 from public.business_organization_members m where m.organization_id = supplier_catalogue_items.organization_id and m.user_id = public.novera_current_user_id()))
with check (exists (select 1 from public.business_organization_members m where m.organization_id = supplier_catalogue_items.organization_id and m.user_id = public.novera_current_user_id()));

-- Request, quote and evidence records are deliberately not writable through
-- this initial onboarding API. They remain deny-by-default until their own
-- role-specific workflows are implemented and tested.
-- Audit events: members may append audit entries for their own organisation.
drop policy if exists novera_audit_insert_member on public.business_audit_events;
create policy novera_audit_insert_member on public.business_audit_events
for insert with check (
  actor_user_id = public.novera_current_user_id()
  and exists (
    select 1 from public.business_organization_members m
    where m.organization_id = business_audit_events.organization_id
      and m.user_id = public.novera_current_user_id()
  )
);

commit;
