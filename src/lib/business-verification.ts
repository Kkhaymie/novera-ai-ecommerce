import { getNeonBearerToken } from './neon-auth';

export type VerificationCase = {
  id: string;
  organization_id: string;
  status: 'draft' | 'submitted' | 'under_review' | 'verified' | 'rejected' | 'expired';
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewer_notes: string | null;
};

export type ReviewQueueItem = Pick<VerificationCase, 'id' | 'organization_id' | 'submitted_at'> & {
  organization_snapshot: {
    name: string;
    legal_name: string | null;
    organization_type: string;
    country_code: string;
    primary_operating_country_code: string;
  } | null;
};

type Request =
  | { action: 'submit'; organizationId: string }
  | { action: 'decide'; caseId: string; decision: 'verified' | 'rejected'; notes: string };

export async function requestVerification<T>(view: 'owner' | 'queue', body?: Request): Promise<T> {
  const token = await getNeonBearerToken();
  const response = await fetch(`/api/business/verification?view=${view}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error || 'The verification service is currently unavailable.');
  return data;
}
