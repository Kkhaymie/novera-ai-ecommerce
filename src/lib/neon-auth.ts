import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

const authUrl = import.meta.env.VITE_NEON_AUTH_URL;

export const neonAuth = authUrl
  ? createAuthClient(authUrl, {
      adapter: BetterAuthReactAdapter({
        fetchOptions: { credentials: 'include' },
      }),
    })
  : null;

export function getNeonAuth() {
  if (!neonAuth) {
    throw new Error('Novera authentication is not configured for this deployment.');
  }
  return neonAuth;
}

/**
 * Obtain a short-lived, JWKS-verifiable bearer token from Neon Managed Auth.
 * The primary session cookie remains HTTP-only; the token is used only for
 * authenticated calls to Novera's own Preview API.
 */
export async function getNeonBearerToken(): Promise<string> {
  if (!authUrl) throw new Error('Novera authentication is not configured.');
  const response = await fetch(`${authUrl.replace(/\\/$/, '')}/token`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const payload = await response.json().catch(() => ({})) as { token?: string; message?: string };
  if (!response.ok || !payload.token) {
    throw new Error(payload.message || 'Could not obtain a secure session token. Please sign in again.');
  }
  return payload.token;
}
