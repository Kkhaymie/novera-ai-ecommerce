import { getNeonBearerToken } from './neon-auth';

export type BusinessInvitationRole = 'buyer' | 'supplier';
export type PendingBusinessInvitation = { id: string; business_role: BusinessInvitationRole };
export type BusinessInvitation = PendingBusinessInvitation & {
  email: string; created_at: string; accepted_at: string | null; revoked_at: string | null;
};

type Action =
  | { action: 'create'; email: string; role: BusinessInvitationRole }
  | { action: 'accept' | 'revoke'; id: string };

export async function requestBusinessInvitations<T>(action?: Action, email = ''): Promise<T> {
  const token = await getNeonBearerToken();
  const params = new URLSearchParams();
  if (email) params.set('email', email);
  const response = await fetch('/api/business/invitations' + (email ? '?' + params.toString() : ''), {
    method: action ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(action && { 'Content-Type': 'application/json' }) },
    body: action ? JSON.stringify(action) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error || 'Could not load business invitations.');
  return data;
}
