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
 * Obtain the JWKS-verifiable session JWT from Neon Auth's official
 * getSession response header. The SDK handles the HTTP-only session cookie.
 */
export async function getNeonBearerToken(): Promise<string> {
  let bearerToken: string | null = null;
  const result = await getNeonAuth().getSession({
    fetchOptions: {
      onSuccess: (context: { response: Response }) => {
        bearerToken = context.response.headers.get('set-auth-jwt');
      },
    },
  });

  if (result.error || !result.data?.session) {
    throw new Error('Your Neon sign-in session is not available. Please sign in on this Novera Preview address.');
  }
  if (!bearerToken) {
    throw new Error('Neon Auth did not return a verifiable session token. Check the Managed Auth JWT configuration.');
  }
  return bearerToken;
}
