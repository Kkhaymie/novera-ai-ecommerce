import { getNeonBearerToken } from './neon-auth';

export type PilotListing = {
  id: string;
  sku: string;
  product_name: string;
  specifications: string;
  supplier_name: string;
  unit_price: string;
  currency: string;
  stock_quantity: number;
  delivery_terms: string;
  confirmed_at: string;
  valid_until: string;
};

export async function requestPilotCatalogue<T>(view: 'reviewer' | 'shop', options?: {
  body?: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<T | null> {
  const headers = new Headers();
  if (view === 'reviewer') headers.set('Authorization', `Bearer ${await getNeonBearerToken()}`);
  if (options?.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api/business/catalogue?view=${view}`, {
    method: options?.body ? 'POST' : 'GET',
    headers,
    signal: options?.signal,
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });
  if (response.status === 404) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Could not load the pilot catalogue.');
  return data as T;
}
