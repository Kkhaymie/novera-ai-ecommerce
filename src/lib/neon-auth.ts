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
 * Ask Neon Managed Auth for the session JWT exposed by its get-session
 * response. The browser session cookie remains HTTP-only.
 */
export async function getNeonBearerToken(): Promise<string> {
  if (!authUrl) throw new Error('Novera authentication is not configured.');
  const response = await fetch(`${authUrl.replace(/\/$/, '')}/get-session`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error('Your sign-in session could not be verified. Please sign in again.');
  }
  const session = await response.json().catch(() => null);
  if (!session?.user?.id) {
    throw new Error('Your sign-in session has expired. Please sign in again.');
  }
  const token = response.headers.get('set-auth-jwt');
  if (!token) {
    throw new Error('Neon did not return a verifiable session token. Check the Managed Auth JWT configuration.');
  }
  return token;
}
