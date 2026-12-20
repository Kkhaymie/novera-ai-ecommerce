begin;

create table public.business_onboarding_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and length(email) between 3 and 254),
  business_role text not null check (business_role in ('buyer', 'supplier')),
  invited_by text not null,
  created_at timestamptz not null default now(),
  accepted_by text,
  accepted_at timestamptz,
  revoked_by text,
  revoked_at timestamptz,
  check ((accepted_by is null) = (accepted_at is null)),
  check ((revoked_by is null) = (revoked_at is null))
);

create unique index business_onboarding_invitation_active_email
  on public.business_onboarding_invitations (email) where revoked_at is null;
create unique index business_onboarding_invitation_active_owner
  on public.business_onboarding_invitations (accepted_by)
  where accepted_by is not null and revoked_at is null;

alter table public.business_onboarding_invitations enable row level security;

create policy business_onboarding_invitation_read on public.business_onboarding_invitations
  for select using (
    current_setting('app.verification_reviewer', true) = 'on'
    or (accepted_by = public.novera_current_user_id() and revoked_at is null)
  );
create policy business_onboarding_invitation_create on public.business_onboarding_invitations
  for insert with check (
    current_setting('app.verification_reviewer', true) = 'on'
    and invited_by = public.novera_current_user_id()
    and accepted_by is null and revoked_by is null
  );
create policy business_onboarding_invitation_revoke on public.business_onboarding_invitations
  for update using (current_setting('app.verification_reviewer', true) = 'on' and revoked_at is null)
  with check (
    current_setting('app.verification_reviewer', true) = 'on'
    and revoked_at is not null and revoked_by = public.novera_current_user_id()
  );

-- The runtime database role never reads Neon Auth's user table directly.
create function public.novera_pending_onboarding_invitation()
returns table (id uuid, business_role text)
language plpgsql stable security definer set search_path = pg_catalog, public
as $$
begin
  return query
    select i.id, i.business_role
    from public.business_onboarding_invitations i
    join neon_auth."user" u on lower(u.email) = i.email
    where u.id::text = public.novera_current_user_id() and u."emailVerified"
      and i.accepted_by is null and i.revoked_at is null;
end;
$$;

create function public.novera_accept_onboarding_invitation(invitation_id uuid)
returns text
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  subject text := public.novera_current_user_id();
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

revoke all on function public.novera_pending_onboarding_invitation() from public;
revoke all on function public.novera_accept_onboarding_invitation(uuid) from public;

-- Preview databases may use the migration owner as their application role.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'novera_commerce_app') then
    grant select, insert (email, business_role, invited_by), update (revoked_at, revoked_by)
      on public.business_onboarding_invitations to novera_commerce_app;
    grant execute on function public.novera_pending_onboarding_invitation(),
      public.novera_accept_onboarding_invitation(uuid) to novera_commerce_app;
  end if;
end;
$$;

insert into public.novera_schema_migrations(version) values ('202612200001');

commit;
