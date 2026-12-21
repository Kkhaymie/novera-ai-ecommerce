export function pilotCatalogueEnabled() {
  return process.env.VERCEL_ENV === 'preview' && process.env.NOVERA_SHARED_CATALOGUE_ENABLED === 'true';
}

// Keep this projection limited to facts approved for Shop and quotations.
export const listingFields = `id, sku, product_name, specifications, supplier_name,
  unit_price::text, currency, stock_quantity, delivery_terms, confirmed_at, valid_until`;

export const eligibleSuppliers = (invitationAccess: boolean) => `
  select distinct v.organization_id, v.organization_snapshot->>'name' as name
  from public.merchant_verification_cases v
  where v.status = 'verified'
    and v.organization_snapshot->>'organization_type' in ('supplier', 'both')
    and public.novera_can_review_verification(v.organization_id, v.submitted_by)
    ${invitationAccess ? `and exists (
      select 1 from public.business_onboarding_invitations active
      where active.accepted_by = v.submitted_by and active.business_role = 'supplier' and active.revoked_at is null
    )` : ''}
`;
