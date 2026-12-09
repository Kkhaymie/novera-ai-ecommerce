# Novera Commerce — zero-cost backend path

Status: architecture decision and implementation checklist only.
Target branch: `feature/global-checkout-usd`.
Production: unchanged. Existing n8n workflow: unchanged.
No Supabase project is paused, deleted, upgraded, or modified by this plan.

## Decision

Do not upgrade the Supabase organisation while the recurring subscription is unaffordable.
Do not put Novera customer or supplier data into an existing Supabase project until its schema, ownership, current use, backup state, and access model have been inspected and approved.

Evaluate a dedicated Neon Free project as the first alternative. Neon currently documents a Free allowance of 100 projects, 1 GB Postgres storage per project, 100 compute-hours per project per month, 5 GB public network transfer per project per month, and scale-to-zero after inactivity. Neon also documents Managed Better Auth (up to 60,000 MAU), 5 GB object storage, and serverless functions in its current backend offering. These are plan quotas, not a promise of unlimited production capacity. Review the provider's current limits before launch.

## Proposed Novera Preview architecture

- Frontend: existing Vercel Preview deployment on `feature/global-checkout-usd`.
- API: existing Express server, with new authenticated business endpoints added server-side.
- Database: dedicated Neon Postgres project, only after the account/project is created and credentials are supplied through Vercel Preview environment variables.
- Authentication: evaluate Neon Managed Better Auth for email/password and email OTP; verify its current integration and session-validation requirements before implementation.
- Authorisation: organisation membership and explicit roles (owner, admin, buyer, supplier, platform reviewer); enforce tenant isolation in database policies and server endpoints.
- Documents: defer merchant evidence uploads until private object storage and access policies have been configured and tested.
- Payments: remain disabled. No payment provider credentials, checkout capture, or order settlement is part of this phase.

## Data domains

1. Accounts and organisations
2. Organisation memberships and roles
3. Merchant verification cases and evidence metadata
4. Supplier catalogue and product listings
5. Buyer procurement requests and line items
6. Supplier invitations and quotations
7. Audit events

## Migration notes

The existing file `supabase/migrations/202612090001_novera_business_core.sql` is a draft for Supabase and has NOT been applied. It depends on Supabase-specific objects and JWT conventions, including `auth.users`, `auth.uid()`, and Supabase RLS helpers. Do not run it against Neon unchanged.

Before creating the Neon schema:
- Confirm Neon project ownership, region, plan, and quotas.
- Confirm the exact Managed Better Auth schema/session integration from current Neon documentation.
- Design a tenant identity mapping from authenticated Better Auth users to Novera organisations.
- Rewrite policies for the chosen auth/session model; test cross-tenant read/write denial.
- Add server-side validation, request size limits, rate limits, audit logging, and idempotency for business submissions.
- Keep all database credentials server-side; never expose a pooled database URL or admin credential in browser code.

## Release gates

The Preview release is not production-ready until all of the following pass:
- Buyer and supplier signup, login, logout, and email verification.
- Organisation creation and owner membership.
- Cross-tenant isolation tests for every business table.
- Merchant cannot approve its own verification.
- Supplier can respond only to an invitation addressed to that supplier organisation.
- Buyer can view only its own requests and invited supplier quotations.
- Platform reviewer permissions are assigned server-side, never through user-editable profile metadata.
- Evidence files are private and access is checked on every download.
- Audit records are written by trusted server-side operations.
- Backup/export and restore procedure is documented.
- Preview and Production secrets are separate; no Production values are changed during Preview testing.

## Immediate next step

Create or sign in to a Neon account and provision a project named `Novera Commerce Preview` on the Free plan. Do not paste database credentials into chat. Once the project exists, add its connection details only to the Vercel Preview environment for `feature/global-checkout-usd`. Production remains untouched.
