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
 * Obtain the JWT from the official Neon Auth client. Do not call the
 * get-session HTTP endpoint manually: the SDK handles the session cookie,
 * cache and JWT retrieval.
 */
export async function getNeonBearerToken(): Promise<string> {
  const auth = getNeonAuth();
  const result = await auth.getSession();
  const token = result.data?.session?.token;
  if (!token) {
    throw new Error('Your Neon sign-in session is not available on this Preview address. Sign in on the stable Preview URL and retry.');
  }
  return token;
}
