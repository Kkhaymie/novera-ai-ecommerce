import type { PoolClient } from 'pg';
import { getName as getCountryName } from 'country-list';
import { authenticatedUser, businessEnabled, getPool, invitedParticipantAllowed, businessInvitationsEnabled, json, pilotParticipantAllowed, reviewerAllowed, type VercelRequest, type VercelResponse } from '../../server/business-db.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function field(value: unknown, max: number) {
  return typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
}

export default async function procurement(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (!businessEnabled()) return json(res, 404, { ok: false, error: 'Procurement is unavailable on this deployment.' });
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }
  const user = await authenticatedUser(req);
  if (!user) return json(res, 401, { ok: false, error: 'Sign in to Novera to continue.' });
  const body = req.body ?? {};
  const review = req.method === 'GET'
    ? new URL(req.url || '/', 'https://novera.invalid').searchParams.get('view') === 'queue'
    : body.action === 'approve';
  if (review && !reviewerAllowed(user.id)) {
    return json(res, 403, { ok: false, error: 'This account has no commercial reviewer access.' });
  }
  const legacyAccess = review || pilotParticipantAllowed(user.id, 'buyer');
  if (!legacyAccess && !businessInvitationsEnabled()) {
    return json(res, 403, { ok: false, error: 'This account is not enrolled for that part of the Novera Business pilot.' });
  }

  const reason = field(body.reason, 1000);
  const category = field(body.category, 120);
  const destination = field(body.destination, 2).toUpperCase();
  const product = field(body.product, 160);
  const requirements = field(body.requirements, 2000);
  const quantity = body.quantity;
  if (req.method === 'POST' && (
    typeof body.organizationId !== 'string' || !uuid.test(body.organizationId) ||
    (review ? typeof body.caseId !== 'string' || !uuid.test(body.caseId) || !reason
      : body.action !== 'submit-rfq' || typeof body.requestId !== 'string' || !uuid.test(body.requestId) ||
        !category || !getCountryName(destination) || !product || !requirements ||
        typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1_000_000)
  )) {
    return json(res, 400, { ok: false, error: 'Complete all required fields before submitting.' });
  }

  let client: PoolClient | undefined;
  try {
    client = await getPool().connect();
    await client.query('begin');
    await client.query("select set_config('app.user_id', $1, true), set_config('app.verification_reviewer', $2, true)", [user.id, review ? 'on' : 'off']);
    if (!legacyAccess && !await invitedParticipantAllowed(client, user.id, 'buyer')) {
      await client.query('rollback');
      return json(res, 403, { ok: false, error: 'This account is not enrolled for that part of the Novera Business pilot.' });
    }

    if (req.method === 'GET') {
      if (review) {
        const queue = await client.query(
          `select v.id, v.organization_id, v.organization_snapshot
           from public.merchant_verification_cases v
           where public.novera_eligible_buying_review(v.organization_id, v.id)
             and not exists (select 1 from public.business_buying_approvals a where a.organization_id = v.organization_id)
           order by v.reviewed_at, v.id limit 50`);
        await client.query('commit');
        return json(res, 200, { ok: true, cases: queue.rows });
      }

      const approvals = await client.query(
        `select a.organization_id, a.approved_at, a.reason
         from public.business_buying_approvals a
         join public.business_organizations o on o.id = a.organization_id
         join public.business_organization_members m on m.organization_id = o.id
         join public.merchant_verification_cases v on v.id = a.verification_case_id and v.organization_id = o.id
         where o.owner_user_id = $1 and m.user_id = $1 and m.role = 'owner'
           and o.organization_type in ('buyer', 'both') and o.status in ('pending', 'active') and v.status = 'verified'`, [user.id]);
      const requests = await client.query(
        `select r.id, r.reference, r.buyer_organization_id, r.status, r.destination_country,
                r.submitted_at, i.product_name, i.quantity
         from public.procurement_requests r
         join public.business_organization_members m on m.organization_id = r.buyer_organization_id
         join public.procurement_request_items i on i.request_id = r.id
         where m.user_id = $1 and m.role = 'owner'
         order by r.submitted_at desc, r.id limit 50`, [user.id]);
      await client.query('commit');
      return json(res, 200, { ok: true, approvals: approvals.rows, requests: requests.rows });
    }

    if (review) {
      const approval = await client.query(
        `insert into public.business_buying_approvals (organization_id, verification_case_id, approved_by, reason)
         select $1::uuid, $2::uuid, $3, $4
         where public.novera_eligible_buying_review($1, $2)
         on conflict (organization_id) do nothing
         returning organization_id, approved_at`, [body.organizationId, body.caseId, user.id, reason]);
      if (!approval.rowCount) {
        await client.query('rollback');
        return json(res, 409, { ok: false, error: 'This organisation is ineligible or has already been approved.' });
      }
      await client.query(
        `insert into public.business_audit_events
         (organization_id, actor_user_id, event_type, entity_type, entity_id)
         values ($1, $2, 'buying.approved', 'business_buying_approval', $1)`, [body.organizationId, user.id]);
      await client.query('commit');
      return json(res, 201, { ok: true, approval: approval.rows[0] });
    }

    const findExisting = (connection: PoolClient) => connection.query(
      `select r.reference from public.procurement_requests r
       join public.business_organization_members m on m.organization_id = r.buyer_organization_id
       where r.id = $1 and r.buyer_organization_id = $2 and r.created_by = $3
         and m.user_id = $3 and m.role = 'owner'`, [body.requestId, body.organizationId, user.id]);
    const existing = await findExisting(client);
    if (existing.rowCount) {
      await client.query('commit');
      return json(res, 200, { ok: true, reference: existing.rows[0].reference });
    }

    const reference = 'RFQ-' + body.requestId.toUpperCase();
    const args = [body.requestId, reference, body.organizationId, user.id, category, destination, requirements];
    const inserted = await client.query(
      `insert into public.procurement_requests
       (id, reference, buyer_organization_id, created_by, category, destination_country, requirements, status, submitted_at)
       select $1, $2, o.id, $4, $5, $6, $7, 'submitted', now()
       from public.business_organizations o
       join public.business_organization_members m on m.organization_id = o.id
       join public.business_buying_approvals a on a.organization_id = o.id
       join public.merchant_verification_cases v on v.id = a.verification_case_id and v.organization_id = o.id
       where o.id = $3 and o.owner_user_id = $4 and m.user_id = $4 and m.role = 'owner'
         and o.organization_type in ('buyer', 'both') and o.status in ('pending', 'active') and v.status = 'verified'
       on conflict (id) do nothing returning reference`, args);
    if (!inserted.rowCount) {
      const retry = await findExisting(client);
      await client.query('commit');
      if (retry.rowCount) return json(res, 200, { ok: true, reference: retry.rows[0].reference });
      return json(res, 403, { ok: false, error: 'Only the owner of a verified organisation with buying approval can submit an RFQ.' });
    }
    await client.query(
      'insert into public.procurement_request_items (request_id, product_name, quantity) values ($1, $2, $3)',
      [body.requestId, product, quantity]);
    await client.query(
      `insert into public.business_audit_events
       (organization_id, actor_user_id, event_type, entity_type, entity_id)
       values ($1, $2, 'rfq.submitted', 'procurement_request', $3)`, [body.organizationId, user.id, body.requestId]);
    await client.query('commit');
    return json(res, 201, { ok: true, reference });
  } catch {
    await client?.query('rollback').catch(() => undefined);
    console.error('[Novera procurement] Request could not be completed.');
    return json(res, 500, { ok: false, error: 'The procurement service could not complete the request. Please try again.' });
  } finally {
    client?.release();
  }
}
