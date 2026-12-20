import { getNeonBearerToken } from './neon-auth';

export type BuyingApproval = { organization_id: string; approved_at: string; reason: string };
export type BuyerRequest = {
  id: string; reference: string; buyer_organization_id: string; status: string;
  destination_country: string; product_name: string; quantity: string;
};
export type PendingBuyer = {
  id: string; organization_id: string;
  organization_snapshot: { name: string; legal_name: string | null; country_code: string };
};
type Action =
  | { action: 'approve'; organizationId: string; caseId: string; reason: string }
  | { action: 'submit-rfq'; requestId: string; organizationId: string; product: string; quantity: number; category: string; destination: string; requirements: string };

export async function requestProcurement<T>(view: 'owner' | 'queue', action?: Action): Promise<T> {
  const token = await getNeonBearerToken();
  const response = await fetch(`/api/business/procurement?view=${view}`, {
    method: action ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(action && { 'Content-Type': 'application/json' }) },
    body: action ? JSON.stringify(action) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error || 'The procurement service is currently unavailable.');
  return data;
}
