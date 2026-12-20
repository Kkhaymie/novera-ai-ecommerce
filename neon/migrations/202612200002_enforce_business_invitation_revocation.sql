begin;

create index business_onboarding_invitation_accepted_owner
  on public.business_onboarding_invitations (accepted_by) where accepted_by is not null;

-- Older protected builds also rely on this identity function for business row access.
-- A revoked identity cannot read or change business records unless re-enrolled.
create or replace function public.novera_current_user_id()
returns text language sql stable security definer set search_path = pg_catalog, public
as $$
  select identity.subject
  from (select nullif(current_setting('app.user_id', true), '') as subject) identity
  where not exists (
    select 1 from public.business_onboarding_invitations history
    where history.accepted_by = identity.subject and history.revoked_at is not null
  ) or exists (
    select 1 from public.business_onboarding_invitations active
    where active.accepted_by = identity.subject and active.revoked_at is null
  )
$$;

-- A revoked recipient must still be able to accept a new invitation.
create or replace function public.novera_pending_onboarding_invitation()
returns table (id uuid, business_role text)
language plpgsql stable security definer set search_path = pg_catalog, public
as $$
begin
  return query
    select i.id, i.business_role
    from public.business_onboarding_invitations i
    join neon_auth."user" u on lower(u.email) = i.email
    where u.id::text = nullif(current_setting('app.user_id', true), '') and u."emailVerified"
      and i.accepted_by is null and i.revoked_at is null;
end;
$$;

create or replace function public.novera_accept_onboarding_invitation(invitation_id uuid)
returns text
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  subject text := nullif(current_setting('app.user_id', true), '');
  accepted_role text;
begin
  if subject is null then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(subject, 0));

  update public.business_onboarding_invitations i
     set accepted_by = subject, accepted_at = now()
   where i.id = invitation_id and i.accepted_by is null and i.revoked_at is null
     and exists (
       select 1 from neon_auth."user" u
       where u.id::text = subject and u."emailVerified" and lower(u.email) = i.email
     )
     and not exists (
       select 1 from public.business_organizations o
       where o.owner_user_id = subject and o.organization_type <> i.business_role
     )
  returning i.business_role into accepted_role;

  if accepted_role is null then
    select i.business_role into accepted_role
    from public.business_onboarding_invitations i
    where i.id = invitation_id and i.accepted_by = subject and i.revoked_at is null;
  end if;
  return accepted_role;
end;
$$;

insert into public.novera_schema_migrations(version) values ('202612200002');

commit;
