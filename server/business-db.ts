import type { IncomingMessage, ServerResponse } from 'node:http';
import { Pool, type PoolClient } from 'pg';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export type VercelRequest = IncomingMessage & { method?: string; body?: any };
export type VercelResponse = ServerResponse & {
  status(code: number): VercelResponse;
  json(value: unknown): void;
};

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
let pool: Pool | undefined;

export function json(res: VercelResponse, status: number, body: unknown) {
  res.status(status).json(body);
}

export async function authenticatedUser(req: VercelRequest) {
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

export type PilotRole = 'buyer' | 'supplier';

export function businessInvitationsEnabled() {
  return process.env.NOVERA_BUSINESS_INVITATIONS_ENABLED === 'true';
}

function pilotAccounts() {
  const buyer = process.env.NOVERA_PILOT_BUYER_ID?.trim();
  const supplier = process.env.NOVERA_PILOT_SUPPLIER_ID?.trim();
  const reviewer = process.env.NOVERA_REVIEWER_IDS?.trim();
  if (!buyer || !supplier || !reviewer || [buyer, supplier, reviewer].some(id => id.includes(','))) return null;
  if (new Set([buyer, supplier, reviewer]).size !== 3) return null;
  return { buyer, supplier };
}

export function businessEnabled() {
  if (businessInvitationsEnabled()) {
    return reviewerIds().length > 0 && (process.env.VERCEL_ENV === 'preview'
      || (process.env.VERCEL_ENV === 'production' && process.env.NOVERA_BUSINESS_ENABLED === 'true'));
  }
  return process.env.VERCEL_ENV === 'preview'
    || (process.env.VERCEL_ENV === 'production' && process.env.NOVERA_BUSINESS_ENABLED === 'true'
      && pilotAccounts() !== null);
}

export function productionPilotRole(subject: string): PilotRole | null {
  if (process.env.VERCEL_ENV !== 'production' || businessInvitationsEnabled()) return null;
  const accounts = pilotAccounts();
  if (accounts?.buyer === subject) return 'buyer';
  if (accounts?.supplier === subject) return 'supplier';
  return null;
}

export function pilotParticipantAllowed(subject: string, role?: PilotRole) {
  if (process.env.VERCEL_ENV === 'preview') return !businessInvitationsEnabled();
  const assigned = productionPilotRole(subject);
  return assigned !== null && (role === undefined || role === assigned);
}

export async function invitedParticipantRole(client: PoolClient, subject: string): Promise<PilotRole | null> {
  if (!businessInvitationsEnabled() || reviewerAllowed(subject)) return null;
  const result = await client.query<{ business_role: PilotRole }>(
    'select business_role from public.business_onboarding_invitations where accepted_by = $1 and revoked_at is null',
    [subject],
  );
  return result.rows[0]?.business_role ?? null;
}

export async function invitedParticipantAllowed(client: PoolClient, subject: string, role?: PilotRole) {
  const assigned = await invitedParticipantRole(client, subject);
  return assigned !== null && (role === undefined || assigned === role);
}

export function getPool() {
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Business database connection is not configured.');

  if (process.env.VERCEL_ENV === 'production') {
    const connection = new URL(connectionString);
    if (connection.searchParams.getAll('sslmode').length !== 1
        || connection.searchParams.get('sslmode') !== 'verify-full'
        || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
      throw new Error('The production business database requires sslmode=verify-full.');
    }
    pool = new Pool({ connectionString, max: 3, ssl: true });
  } else {
    pool = new Pool({ connectionString, max: 3, ssl: { rejectUnauthorized: false } });
  }
  return pool;
}

function reviewerIds() {
  const ids = process.env.VERCEL_ENV === 'production'
    ? process.env.NOVERA_REVIEWER_IDS
    : process.env.NOVERA_PREVIEW_REVIEWER_IDS;
  return (ids ?? '').split(',').map(id => id.trim()).filter(Boolean);
}

export function reviewerAllowed(subject: string) {
  return reviewerIds().includes(subject);
}
