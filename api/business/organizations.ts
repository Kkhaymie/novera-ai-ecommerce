import type { PoolClient } from 'pg';
import { getName as getCountryName } from 'country-list';
import { authenticatedUser, businessEnabled, getPool, businessInvitationsEnabled, invitedParticipantRole, json, pilotParticipantAllowed, productionPilotRole, reviewerAllowed, type VercelRequest, type VercelResponse } from '../../server/business-db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (!businessEnabled()) return json(res, 404, { ok: false, error: 'Business services are unavailable on this deployment.' });
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }

  const user = await authenticatedUser(req);
  if (!user) return json(res, 401, { ok: false, error: 'Your Novera session could not be verified. Please sign in again.' });

  if (req.method === 'GET' && new URL(req.url ?? '/', 'https://novera.invalid').searchParams.get('view') === 'access') {
    return json(res, 200, { ok: true, reviewer: reviewerAllowed(user.id) });
  }

  const legacyAccess = pilotParticipantAllowed(user.id);
  if (!legacyAccess && !businessInvitationsEnabled()) {
    return json(res, 403, { ok: false, error: 'This account is not enrolled for that part of the Novera Business pilot.' });
  }

  let client: PoolClient | undefined;
  try {
    client = await getPool().connect();
    await client.query('begin');
    await client.query("select set_config('app.user_id', $1, true), set_config('app.verification_reviewer', 'off', true)", [user.id]);
    const pilotRole = productionPilotRole(user.id) ?? await invitedParticipantRole(client, user.id);
    if (!legacyAccess && !pilotRole) {
      const invitation = req.method === 'GET'
        ? (await client.query('select id, business_role from public.novera_pending_onboarding_invitation()')).rows[0]
        : undefined;
      await client.query('commit');
      return invitation
        ? json(res, 200, { ok: true, invitation })
        : json(res, 403, { ok: false, error: 'This account needs a business invitation. Ask a Novera reviewer to invite your verified sign-in email.' });
    }

    if (req.method === 'GET') {
      const result = await client.query(
        `select o.id, o.name, o.legal_name, o.organization_type, o.country_code,
                o.primary_operating_country_code, o.operating_regions, o.status, o.created_at, m.role
         from public.business_organizations o
         join public.business_organization_members m on m.organization_id = o.id
         where m.user_id = $1 order by o.created_at desc`,
        [user.id],
      );
      await client.query('commit');
      return json(res, 200, { ok: true, organizations: result.rows, pilotRole });
    }

    const body = req.body ?? {};
    const name = typeof body.businessName === 'string' ? body.businessName.trim() : '';
    const registrationCountryCode = typeof body.registrationCountryCode === 'string' ? body.registrationCountryCode.trim().toUpperCase() : '';
    const primaryOperatingCountryCode = typeof body.primaryOperatingCountryCode === 'string' ? body.primaryOperatingCountryCode.trim().toUpperCase() : '';
    const organizationType = body.organizationType;
    const legalName = typeof body.legalName === 'string' && body.legalName.trim() ? body.legalName.trim() : null;
    const regions = Array.isArray(body.operatingCountryCodes)
      ? [...new Set(body.operatingCountryCodes.filter((value: unknown): value is string => typeof value === 'string').map((value: string) => value.trim().toUpperCase()).filter((code: string) => code !== primaryOperatingCountryCode && Boolean(getCountryName(code))))].slice(0, 248)
      : [];

    if (
      name.length < 2 || name.length > 160 ||
      !getCountryName(registrationCountryCode) ||
      !getCountryName(primaryOperatingCountryCode) ||
      !['buyer', 'supplier', 'both'].includes(organizationType) ||
      (pilotRole !== null && pilotRole !== organizationType)
    ) {
      await client.query('rollback');
      return json(res, 400, { ok: false, error: 'Provide a business name, valid ISO country of legal registration, primary operating country and buyer/supplier business type.' });
    }

    if (pilotRole) {
      // Serialize creation for this participant, including simultaneous first requests.
      await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [user.id]);
      const existing = await client.query(
        `select 1 from public.business_organization_members
         where user_id = $1 and role = 'owner' limit 1`, [user.id]);
      if (existing.rowCount) {
        await client.query('rollback');
        return json(res, 409, { ok: false, error: 'Your pilot organisation already exists. Refresh to load it.' });
      }
    }

    const inserted = await client.query(
      `insert into public.business_organizations
       (owner_user_id, name, legal_name, organization_type, country_code, primary_operating_country_code, operating_regions)
       values ($1,$2,$3,$4,$5,$6,$7)
       returning id, name, legal_name, organization_type, country_code, primary_operating_country_code, operating_regions, status, created_at`,
      [user.id, name, legalName, organizationType, registrationCountryCode, primaryOperatingCountryCode, regions],
    );
    const organization = inserted.rows[0];

    await client.query(
      `insert into public.business_organization_members (organization_id, user_id, role)
       values ($1,$2,'owner')`,
      [organization.id, user.id],
    );
    await client.query(
      `insert into public.business_audit_events
       (organization_id, actor_user_id, event_type, entity_type, entity_id, event_data)
       values ($1,$2,'organization.created','business_organization',$1,$3::jsonb)`,
      [organization.id, user.id, JSON.stringify({ organizationType, registrationCountryCode, primaryOperatingCountryCode, operatingCountryCodes: regions })],
    );
    await client.query('commit');
    return json(res, 201, { ok: true, organization: { ...organization, role: 'owner' } });
  } catch (error) {
    await client?.query('rollback').catch(() => undefined);
    console.error('[Novera business API]', error instanceof Error ? error.message : 'Unknown error');
    return json(res, 500, { ok: false, error: 'Could not save or load business records. Please try again.' });
  } finally {
    client?.release();
  }
}
