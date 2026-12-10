const AUTH_URL = (import.meta.env.VITE_NEON_AUTH_URL || '').replace(/\/$/, '');

type AuthResult<T = unknown> = { data?: T; error?: { message?: string; status?: number } };

async function request<T>(path: string, body?: Record<string, unknown>): Promise<AuthResult<T>> {
  if (!AUTH_URL) return { error: { message: 'Authentication is not configured for this deployment yet.' } };
  try {
    const response = await fetch(`${AUTH_URL}/${path.replace(/^\//, '')}`, {
      method: body ? 'POST' : 'GET',
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { error: { message: payload?.message || payload?.error?.message || `Authentication request failed (${response.status}).`, status: response.status } };
    }
    return { data: payload as T };
  } catch {
    return { error: { message: 'Could not reach Novera authentication. Check the Preview domain configuration and try again.' } };
  }
}

export const neonAuth = {
  getSession: () => request<{ user: { id: string; name: string; email: string; emailVerified?: boolean }; session: { id: string; expiresAt: string } }>('get-session'),
  signIn: (email: string, password: string) => request('sign-in/email', { email, password }),
  signUp: (name: string, email: string, password: string) => request('sign-up/email', { name, email, password }),
  signOut: () => request('sign-out', {}),
};
