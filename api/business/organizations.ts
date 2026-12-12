import type { IncomingMessage, ServerResponse } from 'node:http';
import { Pool } from 'pg';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getName as getCountryName } from 'country-list';

type VercelRequest = IncomingMessage & { method?: string; body?: any };
type VercelResponse = ServerResponse & {
  status(code: number): VercelResponse;
  json(value: unknown): void;
};

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
let pool: Pool | undefined;

function json(res: VercelResponse, status: number, body: unknown) {
  res.status(status).json(body);
}

async function authenticatedUser(req: VercelRequest) {
  const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
  const issuerBase = process.env.NEON_AUTH_BASE_URL;
  if (!token || !jwksUrl || !issuerBase) return null;
  try {
    jwks ??= createRemoteJWKSet(new URL(jwksUrl));
    const { payload } = await jwtVerify(token, jwks, { issuer: new URL(issuerBase).origin });
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    return { id: payload.sub };
  } catch {
    return null;
  }
}

function getPool() {
  if (!process.env.DATABASE_URL) throw new Error('Preview database connection is not configured.');
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 3, ssl: { rejectUnauthorized: false } });
  return pool;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }

  const user = await authenticatedUser(req);
  if (!user) return json(res, 401, { ok: false, error: 'Your Novera session could not be verified. Please sign in again.' });

  const client = await getPool().connect();
  try {
    await client.query('begin');
    await client.query("select set_config('app.user_id', $1, true)", [user.id]);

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
      return json(res, 200, { ok: true, organizations: result.rows });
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
      !['buyer', 'supplier', 'both'].includes(organizationType)
    ) {
      await client.query('rollback');
      return json(res, 400, { ok: false, error: 'Provide a business name, valid ISO country of legal registration, primary operating country and buyer/supplier business type.' });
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
    await client.query('rollback').catch(() => undefined);
    console.error('[Novera business API]', error instanceof Error ? error.message : 'Unknown error');
    return json(res, 500, { ok: false, error: 'Could not save or load business records. Please try again.' });
  } finally {
    client.release();
  }
}
