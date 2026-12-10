import pg from 'pg';

// Read-only connectivity probe. Does not expose the connection string,
// SQL errors, server hostname, database roles, or environment variables.
interface Request { method?: string }
interface Response {
  status(code: number): { json(payload: Record<string, unknown>): void };
  setHeader?(name: string, value: string): void;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  res.setHeader?.('Cache-Control', 'no-store');
  // Never expose database diagnostics on the public production deployment.
  if (process.env.VERCEL_ENV !== 'preview' ||
      process.env.VERCEL_GIT_COMMIT_REF !== 'feature/global-checkout-usd') {
    res.status(404).json({ ok: false, error: 'Not found' });
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    res.status(503).json({ ok: false, database: 'not_configured' });
    return;
  }
  const pool = new pg.Pool({
    connectionString: raw,
    max: 1,
    connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 1000,
    ssl: { rejectUnauthorized: true },
  });
  try {
    const result = await pool.query('SELECT 1 AS alive');
    res.status(200).json({
      ok: result.rows[0]?.alive === 1,
      database: 'connected',
      checkedAt: new Date().toISOString(),
    });
  } catch (error: unknown) {
    // Keep detailed database errors on the server, not in public responses.
    console.error('[Novera DB] connection probe failed',
      error instanceof Error ? error.name : 'UnknownError');
    res.status(503).json({ ok: false, database: 'unavailable' });
  } finally {
    await pool.end().catch(() => undefined);
  }
}
