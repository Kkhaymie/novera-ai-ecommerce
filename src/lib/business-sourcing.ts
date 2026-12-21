import type { PilotListing } from './pilot-catalogue';
import { getNeonBearerToken } from './neon-auth';

export type SourcingRequest = {
  id: string; reference: string; buyer_organization_id: string; destination_country: string;
  product_name: string; quantity: string;
};
export type SupplierOption = { organization_id: string; name: string };
export type Invitation = { request_id: string; supplier_organization_id: string };
export type SupplierQuoteVersion = {
  id: string; revision_number: number; status: string; quote_currency: string; subtotal: string;
  unit_price: string; shipping_amount: string | null; buyer_decision_reason: string | null;
};
export type SupplierInvitation = {
  id: string; reference: string; category: string; destination_country: string; requirements: string;
  product_name: string; quantity: string; supplier_name: string; latest_quote_id: string | null; quote_status: string | null;
  buyer_decision_reason: string | null; accepting_quotes: boolean; catalogue_items?: PilotListing[]; quote_history: SupplierQuoteVersion[];
};
export type PurchaseOrderSnapshot = {
  buyer_name: string; buyer_legal_name: string | null; supplier_name: string | null;
  rfq_reference: string; quote_version: number; quote_accepted_at: string | null;
  currency: string; subtotal: string; delivery_charge: string | null; other_fees: string | null; total: string | null;
  delivery_country: string; delivery_detail: string | null; lead_time_days: number | null; supplier_note: string | null;
  items: { product: string; quantity: string; unit_price: string }[];
};

export type PurchaseOrderDelivery = {
  acknowledged_at: string | null;
  dispatched_at: string | null;
  received_at: string | null;
};

export type PurchaseOrderDraft = PurchaseOrderDelivery & {
  id: string; reference: string; created_at: string; snapshot: PurchaseOrderSnapshot;
  status: 'draft' | 'approved' | 'issued'; approved_at: string | null; issued_at: string | null; issued_reference: string | null;
};

export type IssuedPurchaseOrder = PurchaseOrderDelivery & {
  id: string; issued_reference: string; issued_at: string; snapshot: PurchaseOrderSnapshot;
};

export type BuyerQuote = {
  id: string; reference: string; supplier_organization_id: string; catalogue_snapshot?: PilotListing | null; supplier_name_snapshot: string | null; quote_currency: string; subtotal: string;
  lead_time_days: number; supplier_note: string | null; quoted_product_name: string; quantity: string; unit_price: string;
  status: string; revision_number: number; shipping_amount: string | null; other_fees: string | null; quoted_total: string | null;
  buyer_decision_at: string | null; buyer_decision_reason: string | null; rfq_has_accepted_quote: boolean;
  purchase_order_draft: PurchaseOrderDraft | null;
};
export type PurchaseOrderDeliveryAction =
  'acknowledge-purchase-order' | 'dispatch-purchase-order' | 'receive-purchase-order';

type Action =
  | { action: 'invite'; requestId: string; supplierId: string }
  | { action: 'quote'; invitationId: string; priorQuoteId: string | null; catalogueId?: string; currency: string; unitPrice: string; delivery: string; leadTime: number; note: string }
  | { action: 'decide'; quoteId: string; decision: 'accepted' | 'rejected'; note: string; acknowledgesUnitemisedDelivery: boolean }
  | { action: 'draft-purchase-order'; quoteId: string }
  | { action: 'approve-purchase-order' | 'issue-purchase-order' | PurchaseOrderDeliveryAction; orderId: string };

export async function requestSourcing<T>(view: 'operations' | 'supplier' | 'buyer', action?: Action): Promise<T> {
  const token = await getNeonBearerToken();
  const response = await fetch(`/api/business/sourcing?view=${view}`, {
    method: action ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(action && { 'Content-Type': 'application/json' }) },
    body: action ? JSON.stringify(action) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error || 'The sourcing service is currently unavailable.');
  return data;
}
