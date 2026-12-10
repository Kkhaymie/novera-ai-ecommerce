import pg from 'pg';

interface Request { method?: string }
interface Response {
  status(code: number): { json(body: Record<string, unknown>): void };
  setHeader?(name: string, value: string): void;
}

const businessTables = [
  'business_organizations', 'business_organization_members',
  'merchant_verification_cases', 'merchant_verification_evidence',
  'supplier_catalogue_items', 'procurement_requests', 'procurement_request_items',
  'procurement_invitations', 'supplier_quotes', 'supplier_quote_items',
  'business_audit_events'
];

/**
 * Preview-only, read-only release gate. No credentials, table contents,
 * SQL errors or tenant metadata are sent to the browser.
 * This endpoint should be removed before production promotion.
 */
export default async function handler(req: Request, res: Response): Promise<void> {
  res.setHeader?.('Cache-Control', 'no-store');
  if (process.env.VERCEL_ENV !== 'preview' ||
      process.env.VERCEL_GIT_COMMIT_REF !== 'feature/global-checkout-usd') {
    res.status(404).json({ ok: false, error: 'Not found' });
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    res.status(503).json({ ok: false, schema: 'not_configured' });
    return;
  }
  const pool = new pg.Pool({
    connectionString: url, max: 1, connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 1000, ssl: { rejectUnauthorized: true }
  });
  try {
    const result = await pool.query(
      `select cls.relname, cls.relrowsecurity as rls, cls.relforcerowsecurity as forced
         from pg_class cls
         join pg_namespace ns on ns.oid = cls.relnamespace
        where ns.nspname='public' and cls.relkind='r'
          and cls.relname = any($1::text[])`,
      [businessTables]
    );
    const total = result.rows.length;
    const secure = result.rows.filter(row => row.rls && row.forced).length;
    const ok = total === businessTables.length && secure === businessTables.length;
    res.status(ok ? 200 : 409).json({
      ok, schema: ok ? 'ready' : 'incomplete',
      expectedTables: businessTables.length,
      existingTables: total,
      forcedRlsTables: secure
    });
  } catch (error) {
    console.error('[Novera schema] status check failed',
      error instanceof Error ? error.name : 'UnknownError');
    res.status(503).json({ ok: false, schema: 'unavailable' });
  } finally {
    await pool.end().catch(() => undefined);
  }
}
