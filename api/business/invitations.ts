import type { PoolClient } from 'pg';
import {
  authenticatedUser, businessEnabled, businessInvitationsEnabled, getPool, json,
  productionPilotRole, reviewerAllowed, type VercelRequest, type VercelResponse,
} from '../../server/business-db.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function invitations(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (!businessEnabled() || !businessInvitationsEnabled()) {
    return json(res, 404, { ok: false, error: 'Business invitations are disabled on this deployment.' });
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }
  const user = await authenticatedUser(req);
  if (!user) return json(res, 401, { ok: false, error: 'Sign in to Novera to continue.' });

  const body = req.body ?? {};
  const action = req.method === 'GET' ? 'list' : body.action;
  const reviewer = reviewerAllowed(user.id);
  if (action === 'accept' ? reviewer || productionPilotRole(user.id) !== null : !reviewer) {
    return json(res, 403, { ok: false, error: 'This account cannot perform that invitation action.' });
  }

  const params = new URL(req.url ?? '/', 'https://novera.invalid').searchParams;
  const searchEmail = (params.get('email') ?? '').trim().toLowerCase();
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const role = body.role;
  const id = body.id;
  if (action === 'list' ? searchEmail.length > 254
    : action === 'create' ? email.length > 254 || !emailPattern.test(email) || !['buyer', 'supplier'].includes(role)
    : action === 'accept' || action === 'revoke' ? typeof id !== 'string' || !uuid.test(id)
    : true) {
    return json(res, 400, { ok: false, error: 'Provide a valid business invitation, email and role.' });
  }

  let client: PoolClient | undefined;
  try {
    client = await getPool().connect();
    await client.query('begin');
    await client.query(
      "select set_config('app.user_id', $1, true), set_config('app.verification_reviewer', $2, true)",
      [user.id, reviewer ? 'on' : 'off'],
    );

    if (action === 'list') {
      const { rows } = await client.query(
        `select id, email, business_role, created_at, accepted_at, revoked_at
           from public.business_onboarding_invitations
          where $1 = '' or email = $1
          order by (revoked_at is null) desc, created_at desc, id limit 100`, [searchEmail],
      );
      await client.query('commit');
      return json(res, 200, { ok: true, invitations: rows });
    }

    if (action === 'create') {
      await client.query(
        'insert into public.business_onboarding_invitations (email, business_role, invited_by) values ($1, $2, $3)',
        [email, role, user.id],
      );
      await client.query('commit');
      return json(res, 201, { ok: true });
    }

    if (action === 'revoke') {
      const result = await client.query(
        `update public.business_onboarding_invitations set revoked_at = now(), revoked_by = $2
          where id = $1 and revoked_at is null`, [id, user.id],
      );
      await client.query('commit');
      return result.rowCount
        ? json(res, 200, { ok: true })
        : json(res, 409, { ok: false, error: 'This invitation is already revoked or unavailable.' });
    }

    const result = await client.query('select public.novera_accept_onboarding_invitation($1) as role', [id]);
    await client.query('commit');
    return result.rows[0]?.role
      ? json(res, 200, { ok: true })
      : json(res, 409, { ok: false, error: 'This invitation is no longer available for this verified email and business role.' });
  } catch (error) {
    await client?.query('rollback').catch(() => undefined);
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      return json(res, 409, { ok: false, error: 'There is already an active business invitation for this email or account.' });
    }
    console.error('[Novera business invitations] Request could not be completed.');
    return json(res, 500, { ok: false, error: 'Could not complete the business invitation request.' });
  } finally {
    client?.release();
  }
}
