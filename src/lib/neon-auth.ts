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
 * Neon Auth's adapter captures the Set-Auth-Jwt response header and injects
 * the verified JWT into data.session.token during getSession(). Do not pass
 * per-call fetchOptions here: doing so can replace the adapter's onSuccess
 * handler and prevent the JWT from being injected.
 */
export async function getNeonBearerToken(): Promise<string> {
  const result = await getNeonAuth().getSession();

  if (result.error || !result.data?.session) {
    throw new Error('Your Neon sign-in session is not available. Please sign in on this Novera Preview address.');
  }

  const token = result.data.session.token;
  if (typeof token !== 'string' || token.split('.').length !== 3) {
    throw new Error('Neon Auth did not provide a valid JWT for this session. Please refresh your sign-in session.');
  }

  return token;
}
