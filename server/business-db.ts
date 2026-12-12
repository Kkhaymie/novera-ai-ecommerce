import type { IncomingMessage, ServerResponse } from 'node:http';
import { Pool } from 'pg';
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

export function getPool() {
  if (!process.env.DATABASE_URL) throw new Error('Preview database connection is not configured.');
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 3, ssl: { rejectUnauthorized: false } });
  return pool;
}


export function reviewerAllowed(subject: string) {
  return (process.env.NOVERA_PREVIEW_REVIEWER_IDS || '').split(',').map(id => id.trim()).includes(subject);
}
