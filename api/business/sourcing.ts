import { listingFields, pilotCatalogueEnabled } from '../../server/pilot-catalogue.js';
import { authenticatedUser, businessEnabled, getPool, invitedParticipantAllowed, businessInvitationsEnabled, json, pilotParticipantAllowed, reviewerAllowed, type VercelRequest, type VercelResponse } from '../../server/business-db.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const currencies = new Set(Intl.supportedValuesOf('currency'));
const pricePattern = /^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/;
const validId = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);

// Merchant verification and current workspace enrolment are separate checks.
const enrolledSupplier = `exists (
  select 1 from public.business_onboarding_invitations enrolled
  where enrolled.accepted_by = v.submitted_by and enrolled.business_role = 'supplier'
    and enrolled.revoked_at is null
)`;

export default async function sourcing(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (!businessEnabled()) return json(res, 404, { ok: false, error: 'Sourcing is unavailable on this deployment.' });
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }
  const user = await authenticatedUser(req);
  if (!user) return json(res, 401, { ok: false, error: 'Sign in to Novera to continue.' });

  const body = req.body ?? {};
  const params = new URL(req.url || '/', 'https://novera.invalid').searchParams;
  const view = params.get('view');
  const reviewer = req.method === 'GET' ? view === 'operations' : body.action === 'invite';
  if (reviewer && !reviewerAllowed(user.id)) {
    return json(res, 403, { ok: false, error: 'This account has no sourcing reviewer access.' });
  }

  const currency = typeof body.currency === 'string' ? body.currency : '';
  const unitPrice = typeof body.unitPrice === 'string' ? body.unitPrice.trim() : '';
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  const leadTime = body.leadTime;
  const delivery = typeof body.delivery === 'string' ? body.delivery.trim() : '';
  const buyerDecision = req.method === 'POST' && body.action === 'decide';
  const draftPurchaseOrder = req.method === 'POST' && body.action === 'draft-purchase-order';
  const approveOrder = req.method === 'POST' && body.action === 'approve-purchase-order';
  const issueOrder = req.method === 'POST' && body.action === 'issue-purchase-order';
  const dispatchOrder = body.action === 'dispatch-purchase-order';
  const receiveOrder = body.action === 'receive-purchase-order';
  const updateDelivery = req.method === 'POST' &&
    (body.action === 'acknowledge-purchase-order' || dispatchOrder || receiveOrder);
  const priorQuoteId = body.priorQuoteId ?? null;
  const catalogueId = body.catalogueId ?? null;
  const catalogueEnabled = pilotCatalogueEnabled();
  if (req.method === 'POST' && (reviewer
    ? !validId(body.requestId) || !validId(body.supplierId)
    : draftPurchaseOrder ? !validId(body.quoteId)
    : approveOrder || issueOrder || updateDelivery ? !validId(body.orderId)
    : buyerDecision ? !validId(body.quoteId) || !['accepted', 'rejected'].includes(body.decision) || note.length > 1000
    : body.action !== 'quote' || !validId(body.invitationId) ||
      (priorQuoteId !== null && !validId(priorQuoteId)) ||
      (catalogueId !== null && (!catalogueEnabled || !validId(catalogueId))) || !currencies.has(currency) ||
      !pricePattern.test(delivery) || !pricePattern.test(unitPrice) || Number(unitPrice) <= 0 ||
      !Number.isInteger(leadTime) || leadTime < 0 || leadTime > 3650 || note.length > 1000)) {
    return json(res, 400, { ok: false, error: 'Provide a valid supplier invitation or quotation.' });
  }
  if (req.method === 'GET' && view !== 'operations' && view !== 'supplier' && view !== 'buyer') {
    return json(res, 400, { ok: false, error: 'Select a sourcing workspace.' });
  }

  const supplierAction = req.method === 'GET' ? view === 'supplier' : body.action === 'quote' || (updateDelivery && !receiveOrder);
  const legacyAccess = reviewer || pilotParticipantAllowed(user.id, supplierAction ? 'supplier' : 'buyer');
  if (!legacyAccess && !businessInvitationsEnabled()) {
    return json(res, 403, { ok: false, error: 'This account is not enrolled for that part of the Novera Business pilot.' });
  }

  let client;
  try {
    client = await getPool().connect();
    await client.query('begin');
    await client.query("select set_config('app.user_id', $1, true), set_config('app.verification_reviewer', $2, true)", [user.id, reviewer ? 'on' : 'off']);
    if (!legacyAccess && !await invitedParticipantAllowed(client, user.id, supplierAction ? 'supplier' : 'buyer')) {
      await client.query('rollback');
      return json(res, 403, { ok: false, error: 'This account is not enrolled for that part of the Novera Business pilot.' });
    }

    const invitationAccess = businessInvitationsEnabled();
    if (req.method === 'GET' && view === 'operations') {
      const requests = await client.query(
        `select r.id, r.reference, r.buyer_organization_id, r.destination_country, i.product_name, i.quantity
         from public.procurement_requests r join public.procurement_request_items i on i.request_id = r.id
         where r.status in ('submitted', 'sourcing') and public.novera_can_review_verification(r.buyer_organization_id, r.created_by)
         order by r.submitted_at desc, r.id limit 50`);
      const suppliers = await client.query(
        `select v.organization_id, v.organization_snapshot->>'name' as name
         from public.merchant_verification_cases v
         where v.status = 'verified' and v.organization_snapshot->>'organization_type' in ('supplier', 'both')
           and public.novera_can_review_verification(v.organization_id, v.submitted_by)
           ${invitationAccess ? 'and ' + enrolledSupplier : ''}
         order by name, v.organization_id limit 100`);
      const invitations = await client.query(
        'select request_id, supplier_organization_id from public.procurement_invitations where invited_by = $1',
        [user.id]);
      await client.query('commit');
      return json(res, 200, { ok: true, requests: requests.rows, suppliers: suppliers.rows, invitations: invitations.rows });
    }

    if (req.method === 'GET' && view === 'supplier') {
      const invitations = await client.query(
        `select pi.id, r.reference, r.category, r.destination_country, r.requirements, i.product_name, i.quantity,
                o.name as supplier_name, q.id as latest_quote_id, q.status as quote_status, q.buyer_decision_reason,
                coalesce(history.versions, '[]'::jsonb) as quote_history,
                ${catalogueEnabled ? `coalesce((
                  select jsonb_agg(to_jsonb(item) order by item.product_name, item.sku) from (
                    select ${listingFields} from public.pilot_catalogue_listings
                    where supplier_id = o.id and stock_quantity >= i.quantity
                      and withdrawn_at is null and valid_until > now()
                    order by product_name, sku limit 100
                  ) item
                ), '[]'::jsonb) as catalogue_items,` : ''}
                (r.status in ('submitted', 'sourcing') and pi.status in ('invited', 'viewed')) as accepting_quotes
         from public.procurement_invitations pi
         join public.procurement_requests r on r.id = pi.request_id
         join public.procurement_request_items i on i.request_id = r.id
         join public.business_organizations o on o.id = pi.supplier_organization_id
         left join lateral (
           select sq.id, sq.status, sq.buyer_decision_reason
           from public.supplier_quotes sq
           where sq.request_id = r.id and sq.supplier_organization_id = o.id
           order by sq.revision_number desc limit 1
         ) q on true
         left join lateral (
           select jsonb_agg(jsonb_build_object(
             'id', sq.id, 'revision_number', sq.revision_number, 'status', sq.status, 'quote_currency', sq.quote_currency,
             'subtotal', sq.subtotal::text, 'unit_price', line.unit_price::text, 'shipping_amount', sq.shipping_amount::text,
             'buyer_decision_reason', sq.buyer_decision_reason
           ) order by sq.revision_number desc) as versions
           from public.supplier_quotes sq
           join public.supplier_quote_items line on line.quote_id = sq.id and line.request_item_id = i.id
           where sq.request_id = r.id and sq.supplier_organization_id = o.id
         ) history on true
         where pi.status in ('invited', 'viewed', 'responded') and public.novera_verified_supplier_actor(o.id)
         order by pi.invited_at desc, pi.id limit 50`);
      const orders = await client.query(
        `select p.id, p.issued_reference, p.issued_at, p.snapshot, p.acknowledged_at, p.dispatched_at, p.received_at
         from public.business_purchase_order_drafts p
         where p.status = 'issued' and public.novera_verified_supplier_actor(p.supplier_organization_id)
         order by p.issued_at desc, p.id limit 50`);
      await client.query('commit');
      return json(res, 200, { ok: true, invitations: invitations.rows, orders: orders.rows });
    }

    if (req.method === 'GET') {
      const quotes = await client.query(
        `select q.id, r.reference, q.supplier_organization_id, q.supplier_name_snapshot, q.quote_currency, q.subtotal, q.lead_time_days,
                q.supplier_note, i.quoted_product_name, i.quantity, i.unit_price,
                ${catalogueEnabled ? 'i.catalogue_snapshot,' : ''}
                q.status, q.shipping_amount, q.other_fees, q.buyer_decision_at, q.buyer_decision_reason, q.revision_number,
                case when po.id is not null then jsonb_build_object('id', po.id, 'reference', po.reference, 'created_at', po.created_at, 'snapshot', po.snapshot,
                     'status', po.status, 'approved_at', po.approved_at, 'issued_at', po.issued_at, 'issued_reference', po.issued_reference, 'acknowledged_at', po.acknowledged_at,
                     'dispatched_at', po.dispatched_at, 'received_at', po.received_at) end as purchase_order_draft,
                case when q.shipping_amount is not null then q.subtotal + q.shipping_amount + coalesce(q.other_fees, 0) end as quoted_total,
                exists (select 1 from public.supplier_quotes accepted where accepted.request_id = q.request_id and accepted.status = 'accepted') as rfq_has_accepted_quote
         from public.supplier_quotes q
         join public.procurement_requests r on r.id = q.request_id
         join public.business_organization_members m on m.organization_id = r.buyer_organization_id
         join public.supplier_quote_items i on i.quote_id = q.id
         left join public.business_purchase_order_drafts po on po.quote_id = q.id
         where q.status <> 'draft' and m.user_id = $1 and m.role = 'owner'
         order by q.submitted_at desc, q.id limit 100`, [user.id]);
      await client.query('commit');
      return json(res, 200, { ok: true, quotes: quotes.rows });
    }

    if (reviewer) {
      const result = await client.query(
        `insert into public.procurement_invitations (request_id, supplier_organization_id, invited_by)
         select r.id, v.organization_id, $3
         from public.procurement_requests r cross join public.merchant_verification_cases v
         where r.id = $1 and v.organization_id = $2 and r.buyer_organization_id <> v.organization_id
           and r.status in ('submitted', 'sourcing') and v.status = 'verified'
           and v.organization_snapshot->>'organization_type' in ('supplier', 'both')
           and public.novera_can_review_verification(r.buyer_organization_id, r.created_by)
           and public.novera_can_review_verification(v.organization_id, v.submitted_by)
           ${invitationAccess ? 'and ' + enrolledSupplier : ''}
         on conflict (request_id, supplier_organization_id) do nothing
         returning id, request_id, supplier_organization_id`,
        [body.requestId, body.supplierId, user.id]);

      const invitation = result.rows[0];
      if (!invitation) {
        await client.query('rollback');
        return json(res, 409, { ok: false, error: 'That supplier is already invited or is ineligible for this RFQ.' });
      }
      await client.query(
        `insert into public.business_audit_events (organization_id, actor_user_id, event_type, entity_type, entity_id)
         select r.buyer_organization_id, $2, 'rfq.supplier_invited', 'procurement_invitation', $3
         from public.procurement_requests r where r.id = $1`, [invitation.request_id, user.id, invitation.id]);
      await client.query('commit');
      return json(res, 201, { ok: true, invitation });
    }

    if (draftPurchaseOrder) {
      const result = await client.query(
        `insert into public.business_purchase_order_drafts
           (reference, quote_id, request_id, buyer_organization_id, supplier_organization_id, created_by, snapshot)
         select 'DPO-' || upper(replace(q.id::text, '-', '')), q.id, r.id, o.id, q.supplier_organization_id, $2,
                jsonb_build_object(
                  'buyer_name', o.name, 'buyer_legal_name', o.legal_name, 'supplier_name', q.supplier_name_snapshot,
                  'rfq_reference', r.reference, 'quote_version', q.revision_number, 'quote_accepted_at', q.buyer_decision_at,
                  'currency', q.quote_currency, 'subtotal', q.subtotal::text, 'delivery_charge', q.shipping_amount::text,
                  'other_fees', q.other_fees::text,
                  'total', case when q.shipping_amount is not null then (q.subtotal + q.shipping_amount + coalesce(q.other_fees, 0))::text end,
                  'delivery_country', r.destination_country, 'delivery_detail', r.destination_detail,
                  'lead_time_days', q.lead_time_days, 'supplier_note', q.supplier_note, 'items', lines.items
                )
         from public.supplier_quotes q
         join public.procurement_requests r on r.id = q.request_id
         join public.business_organizations o on o.id = r.buyer_organization_id
         cross join lateral (
           select jsonb_agg(jsonb_build_object('product', i.quoted_product_name, 'quantity', i.quantity::text,
             'unit_price', i.unit_price::text) order by i.created_at, i.id) as items
           from public.supplier_quote_items i where i.quote_id = q.id
         ) lines
         where q.id = $1 and q.status = 'accepted' and lines.items is not null
           and public.novera_can_decide_quote(r.id)
         on conflict (quote_id) do nothing
         returning id, reference, quote_id, buyer_organization_id, created_at, snapshot, status, approved_at, issued_at, issued_reference, acknowledged_at, dispatched_at, received_at`, [body.quoteId, user.id]);
      const draft = result.rows[0];
      if (!draft) {
        const existing = await client.query(
          `select d.id, d.reference, d.created_at, d.snapshot, d.status, d.approved_at, d.issued_at, d.issued_reference, d.acknowledged_at, d.dispatched_at, d.received_at
           from public.business_purchase_order_drafts d
           join public.business_organization_members m on m.organization_id = d.buyer_organization_id
           where d.quote_id = $1 and m.user_id = $2 and m.role = 'owner'`, [body.quoteId, user.id]);
        await client.query('commit');
        if (existing.rows[0]) return json(res, 200, { ok: true, draft: existing.rows[0] });
        return json(res, 409, { ok: false, error: 'A buyer owner can create a draft purchase order from an accepted quote with line items.' });
      }
      await client.query(
        `insert into public.business_audit_events (organization_id, actor_user_id, event_type, entity_type, entity_id, event_data)
         values ($1, $2, 'purchase_order.draft_created', 'purchase_order_draft', $3, $4::jsonb)`,
        [draft.buyer_organization_id, user.id, draft.id, JSON.stringify({ quoteId: draft.quote_id, reference: draft.reference })]);
      await client.query('commit');
      return json(res, 201, { ok: true, draft: {
        id: draft.id, reference: draft.reference, created_at: draft.created_at, snapshot: draft.snapshot,
        status: draft.status, approved_at: draft.approved_at, issued_at: draft.issued_at, issued_reference: draft.issued_reference, acknowledged_at: draft.acknowledged_at,
        dispatched_at: draft.dispatched_at, received_at: draft.received_at,
      } });
    }

    if (updateDelivery) {
      const stage = receiveOrder ? 'received' : dispatchOrder ? 'dispatched' : 'acknowledged';
      const previousStage = receiveOrder ? 'dispatched' : dispatchOrder ? 'acknowledged' : 'issued';
      const organization = receiveOrder ? 'buyer_organization_id' : 'supplier_organization_id';
      const authorizedActor = receiveOrder ? 'public.novera_can_decide_quote(p.request_id)'
        : 'public.novera_verified_supplier_actor(p.supplier_organization_id)';
      const result = await client.query(
        `update public.business_purchase_order_drafts p
         set ${stage}_by = $2, ${stage}_at = greatest(clock_timestamp(), p.${previousStage}_at)
         where p.id = $1 and p.status = 'issued' and p.${stage}_at is null
           and p.${previousStage}_at is not null and ${authorizedActor}
         returning p.id, p.${organization} as organization_id, p.issued_reference,
                   p.acknowledged_at, p.dispatched_at, p.received_at`, [body.orderId, user.id]);
      const order = result.rows[0];
      if (!order) {
        const existing = await client.query(
          `select p.acknowledged_at, p.dispatched_at, p.received_at
           from public.business_purchase_order_drafts p
           where p.id = $1 and p.status = 'issued' and ${authorizedActor}`,
          [body.orderId]);
        await client.query('commit');
        const current = existing.rows[0];
        if (current?.[`${stage}_at`]) return json(res, 200, { ok: true, ...current });
        return json(res, 409, { ok: false, error: 'This purchase order is unavailable for that step. Refresh to check its status.' });
      }
      await client.query(
        `insert into public.business_audit_events (organization_id, actor_user_id, event_type, entity_type, entity_id, event_data)
         values ($1, $2, $3, 'purchase_order', $4, $5::jsonb)`,
        [order.organization_id, user.id, `purchase_order.${stage}`, order.id, JSON.stringify({ reference: order.issued_reference })]);
      await client.query('commit');
      return json(res, 200, {
        ok: true, acknowledged_at: order.acknowledged_at, dispatched_at: order.dispatched_at, received_at: order.received_at,
      });
    }

    if (approveOrder || issueOrder) {
      const result = approveOrder
        ? await client.query(
          `update public.business_purchase_order_drafts p
           set status = 'approved', approved_by = $2, approved_at = now()
           where p.id = $1 and p.status = 'draft' and public.novera_can_decide_quote(p.request_id)
           returning id, quote_id, buyer_organization_id, reference, created_at, snapshot, status, approved_at, issued_at, issued_reference, acknowledged_at, dispatched_at, received_at`,
          [body.orderId, user.id])
        : await client.query(
          `update public.business_purchase_order_drafts p
           set status = 'issued', issued_by = $2, issued_at = now(), issued_reference = 'PO-' || substring(p.reference from 5)
           where p.id = $1 and p.status = 'approved' and public.novera_can_decide_quote(p.request_id)
             and p.snapshot->>'total' is not null
           returning id, quote_id, buyer_organization_id, reference, created_at, snapshot, status, approved_at, issued_at, issued_reference, acknowledged_at, dispatched_at, received_at`,
          [body.orderId, user.id]);
      const order = result.rows[0];
      if (!order) {
        const existing = await client.query(
          `select p.id, p.reference, p.created_at, p.snapshot, p.status, p.approved_at, p.issued_at, p.issued_reference, p.acknowledged_at, p.dispatched_at, p.received_at
           from public.business_purchase_order_drafts p
           join public.business_organization_members m on m.organization_id = p.buyer_organization_id
           where p.id = $1 and m.user_id = $2 and m.role = 'owner'`, [body.orderId, user.id]);
        await client.query('commit');
        const current = existing.rows[0];
        if (current?.status === 'issued' || (approveOrder && current?.status === 'approved')) {
          return json(res, 200, { ok: true, order: current });
        }
        return json(res, 409, { ok: false, error: 'The purchase order is unavailable, or it still needs approval and an itemised total.' });
      }
      await client.query(
        `insert into public.business_audit_events (organization_id, actor_user_id, event_type, entity_type, entity_id, event_data)
         values ($1, $2, $3, 'purchase_order', $4, $5::jsonb)`,
        [order.buyer_organization_id, user.id, approveOrder ? 'purchase_order.approved' : 'purchase_order.issued', order.id,
          JSON.stringify({ quoteId: order.quote_id, reference: order.issued_reference ?? order.reference })]);
      await client.query('commit');
      return json(res, 200, { ok: true, order: {
        id: order.id, reference: order.reference, created_at: order.created_at, snapshot: order.snapshot,
        status: order.status, approved_at: order.approved_at, issued_at: order.issued_at, issued_reference: order.issued_reference, acknowledged_at: order.acknowledged_at,
        dispatched_at: order.dispatched_at, received_at: order.received_at,
      } });
    }

    if (buyerDecision) {
      const result = await client.query(
        `update public.supplier_quotes q
         set status = $2, buyer_decision_at = now(), buyer_decided_by = $3, buyer_decision_reason = $4, updated_at = now()
         where q.id = $1 and q.status = 'submitted' and public.novera_can_decide_quote(q.request_id)
           and ($2 <> 'accepted' or q.shipping_amount is not null or $5::boolean)
         returning q.id, q.request_id, q.status`,
        [body.quoteId, body.decision, user.id, note || null, body.acknowledgesUnitemisedDelivery === true]);
      const saved = result.rows[0];
      if (!saved) {
        await client.query('rollback');
        return json(res, 409, { ok: false, error: 'This quote can no longer be decided, or delivery details need acknowledgment. Refresh quotes and check its status.' });
      }
      await client.query(
        `insert into public.business_audit_events (organization_id, actor_user_id, event_type, entity_type, entity_id, event_data)
         select r.buyer_organization_id, $2, 'quote.buyer_decided', 'supplier_quote', $3, $4::jsonb
         from public.procurement_requests r where r.id = $1`,
        [saved.request_id, user.id, saved.id, JSON.stringify({ decision: saved.status })]);
      await client.query('commit');
      return json(res, 200, { ok: true, decision: saved.status });
    }

    const invitation = await client.query(
      `select pi.request_id, pi.supplier_organization_id, o.name, i.id as item_id,
              i.product_name, i.quantity, previous.id as previous_quote_id,
              previous.status as previous_quote_status, coalesce(previous.revision_number, 0) as previous_revision
       from public.procurement_invitations pi
       join public.procurement_requests r on r.id = pi.request_id
       join public.procurement_request_items i on i.request_id = pi.request_id
       join public.business_organizations o on o.id = pi.supplier_organization_id
       left join lateral (
         select sq.id, sq.status, sq.revision_number
         from public.supplier_quotes sq
         where sq.request_id = pi.request_id and sq.supplier_organization_id = pi.supplier_organization_id
         order by sq.revision_number desc limit 1
       ) previous on true
       where pi.id = $1 and pi.status in ('invited', 'viewed') and r.status in ('submitted', 'sourcing')
         and public.novera_verified_supplier_actor(pi.supplier_organization_id)`, [body.invitationId]);

    if (invitation.rows.length !== 1) {
      await client.query('rollback');
      return json(res, 409, { ok: false, error: 'This invitation is unavailable for a single-item quotation.' });
    }

    const selected = invitation.rows[0];
    if (selected.previous_quote_id !== priorQuoteId || (selected.previous_quote_id && selected.previous_quote_status !== 'rejected')) {
      await client.query('rollback');
      return json(res, 409, { ok: false, error: 'Refresh the invitation before quoting. Only a declined quote can be revised.' });
    }
    let catalogueSnapshot = null;
    if (catalogueId) {
      const { rows } = await client.query(
        `select ${listingFields} from public.pilot_catalogue_listings
         where id = $1 and supplier_id = $2 and stock_quantity >= $3::numeric
           and currency = $4 and unit_price = $5 and withdrawn_at is null and valid_until > now()`,
        [catalogueId, selected.supplier_organization_id, selected.quantity, currency, unitPrice]);
      catalogueSnapshot = rows[0];
      if (!catalogueSnapshot) {
        await client.query('rollback');
        return json(res, 409, { ok: false, error: 'The approved listing changed or cannot cover this request. Refresh and recheck the listing.' });
      }
    }
    const revision = selected.previous_revision + 1;
    const result = await client.query(
      `insert into public.supplier_quotes
       (request_id, supplier_organization_id, submitted_by, quote_currency, subtotal, lead_time_days,
        supplier_note, supplier_name_snapshot, shipping_amount, revision_number, supersedes_quote_id, status, submitted_at)
       values ($1, $2, $3, $4, $5::numeric * $6::numeric, $7, $8, $9, $10, $11, $12, 'submitted', now())
       on conflict do nothing returning id`,
      [selected.request_id, selected.supplier_organization_id, user.id, currency, unitPrice,
        selected.quantity, leadTime, note || null, selected.name, delivery, revision, priorQuoteId]);
    if (!result.rowCount) {
      await client.query('commit');
      return json(res, 409, { ok: false, error: 'That quote version has already been submitted. Refresh the invitation to see it.' });
    }

    const quoteId = result.rows[0].id;
    await client.query(
      `insert into public.supplier_quote_items (quote_id, request_item_id, quoted_product_name, quantity, unit_price${catalogueSnapshot ? ', catalogue_snapshot' : ''})
       values ($1, $2, $3, $4, $5${catalogueSnapshot ? ', $6' : ''})`,
      [quoteId, selected.item_id, catalogueSnapshot?.product_name ?? selected.product_name, selected.quantity,
        unitPrice, ...(catalogueSnapshot ? [JSON.stringify(catalogueSnapshot)] : [])]);
    await client.query(
      `insert into public.business_audit_events (organization_id, actor_user_id, event_type, entity_type, entity_id, event_data)
       values ($1, $2, 'quote.submitted', 'supplier_quote', $3, $4::jsonb)`,
      [selected.supplier_organization_id, user.id, quoteId, JSON.stringify({ revision, priorQuoteId })]);
    await client.query('commit');
    return json(res, 201, { ok: true, quoteId });
  } catch (error) {
    await client?.query('rollback').catch(() => undefined);
    if (typeof error === 'object' && error !== null && 'constraint' in error && error.constraint === 'novera_one_accepted_quote_per_rfq') {
      return json(res, 409, { ok: false, error: 'This RFQ already has an accepted quote.' });
    }
    console.error('[Novera sourcing] Request could not be completed.');
    return json(res, 500, { ok: false, error: 'The sourcing service could not complete the request. Please try again.' });
  } finally {
    client?.release();
  }
}
