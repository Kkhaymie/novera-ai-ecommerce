import { authenticatedUser, businessEnabled, getPool, json, reviewerAllowed, type VercelRequest, type VercelResponse } from '../../server/business-db.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export default async function verification(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const view = new URL(req.url || '/', 'https://novera.invalid').searchParams.get('view');
  const stagedQueue = process.env.VERCEL_ENV === 'production'
    && process.env.VERCEL_GIT_COMMIT_REF === 'feature/production-reviewer-check'
    && Boolean(process.env.VERCEL_URL)
    && req.headers.host === process.env.VERCEL_URL
    && req.method === 'GET' && view === 'queue';
  if (!stagedQueue && !businessEnabled()) {
    return json(res, 404, { ok: false, error: 'Verification is unavailable on this deployment.' });
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }

  const user = await authenticatedUser(req);
  if (!user) return json(res, 401, { ok: false, error: 'Sign in to Novera to continue.' });
  const body = req.body ?? {};
  const review = req.method === 'GET'
    ? view === 'queue'
    : body.action === 'decide';
  if (review && !reviewerAllowed(user.id)) {
    return json(res, 403, { ok: false, error: 'This Novera account has no reviewer access.' });
  }

  const id = review ? body.caseId : body.organizationId;
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  if (req.method === 'POST' && (
    typeof id !== 'string' || !uuid.test(id) ||
    (review ? !['verified', 'rejected'].includes(body.decision) || !notes || notes.length > 1000 : body.action !== 'submit')
  )) {
    return json(res, 400, { ok: false, error: 'Provide a valid verification request or decision with a reason.' });
  }

  let client;
  try {
    client = await getPool().connect();
    await client.query('begin');
    await client.query("select set_config('app.user_id', $1, true), set_config('app.verification_reviewer', $2, true)", [user.id, review ? 'on' : 'off']);

    if (req.method === 'GET') {
      if (stagedQueue) {
        const { rows } = await client.query(
          `select current_user = 'novera_commerce_app'
                  and not r.rolsuper and not r.rolbypassrls
                  and c.relrowsecurity and c.relforcerowsecurity as ready
           from pg_catalog.pg_roles r cross join pg_catalog.pg_class c
           where r.rolname = current_user and c.oid = 'public.merchant_verification_cases'::regclass`,
        );
        if (rows[0]?.ready !== true) throw new Error('Unexpected production database permissions.');
      }

      const result = review
        ? await client.query(
          `select c.id, c.organization_id, c.organization_snapshot, c.submitted_at
           from public.merchant_verification_cases c
           where c.status in ('submitted', 'under_review')
             and public.novera_can_review_verification(c.organization_id, c.submitted_by)
           order by c.submitted_at nulls last, c.id limit 50`)
        : await client.query(
          `select distinct on (c.organization_id)
                   c.id, c.organization_id, c.status, c.submitted_at, c.reviewed_at, c.reviewer_notes
           from public.merchant_verification_cases c
           join public.business_organization_members m on m.organization_id = c.organization_id
           where m.user_id = $1 and m.role = 'owner'
           order by c.organization_id, c.created_at desc, c.id desc`, [user.id]);
      await client.query('commit');
      return json(res, 200, { ok: true, cases: result.rows });
    }

    const result = review
      ? await client.query(
        `update public.merchant_verification_cases c
         set status = $2, reviewer_notes = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now()
         where c.id = $1 and c.status in ('submitted', 'under_review')
           and public.novera_can_review_verification(c.organization_id, c.submitted_by)
         returning c.id, c.organization_id, c.status, c.submitted_at, c.reviewed_at, c.reviewer_notes`,
        [id, body.decision, notes, user.id])
      : await client.query(
        `insert into public.merchant_verification_cases
           (organization_id, status, submitted_by, submitted_at, organization_snapshot)
         select o.id, 'submitted', $2, now(), jsonb_build_object(
           'name', o.name, 'legal_name', o.legal_name, 'organization_type', o.organization_type,
           'country_code', o.country_code, 'primary_operating_country_code', o.primary_operating_country_code)
         from public.business_organizations o
         join public.business_organization_members m on m.organization_id = o.id
         where o.id = $1 and o.owner_user_id = $2 and m.user_id = $2 and m.role = 'owner'
           and o.status = 'pending'
         on conflict (organization_id) where status in ('submitted', 'under_review', 'verified') do nothing
         returning id, organization_id, status, submitted_at, reviewed_at, reviewer_notes`, [id, user.id]);

    const item = result.rows[0];
    if (!item) {
      await client.query('rollback');
      return json(res, 409, { ok: false, error: 'This verification request is no longer available for that action. Refresh the page and check its status.' });
    }

    await client.query(
      `insert into public.business_audit_events
         (organization_id, actor_user_id, event_type, entity_type, entity_id, event_data)
       values ($1, $2, $3, 'merchant_verification_case', $4, $5::jsonb)`,
      [item.organization_id, user.id, review ? 'verification.decided' : 'verification.submitted', item.id, JSON.stringify({ status: item.status })]);
    await client.query('commit');
    return json(res, review ? 200 : 201, { ok: true, verificationCase: item });
  } catch {
    await client?.query('rollback').catch(() => undefined);
    console.error('[Novera verification] Request could not be completed.');
    return json(res, 500, { ok: false, error: 'The verification service could not complete the request. Please try again.' });
  } finally {
    client?.release();
  }
}
