interface RatesRequest { method?: string }
interface RatesResponse {
  status: (code: number) => { json: (payload: Record<string, unknown>) => void };
  setHeader?: (name: string, value: string) => void;
}

const PROVIDER = 'https://open.er-api.com/v6/latest/USD';
const MAX_AGE_MS = 48 * 60 * 60 * 1000;

export default async function handler(req: RatesRequest, res: RatesResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const upstream = await fetch(PROVIDER, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) throw new Error('Upstream rate provider unavailable');
    const data = await upstream.json() as {
      result?: string; time_last_update_unix?: number;
      time_last_update_utc?: string; rates?: Record<string, number>;
    };

    if (data.result !== 'success' || !data.rates) throw new Error('Malformed FX response');
    const timestamp = Number.isFinite(data.time_last_update_unix)
      ? Number(data.time_last_update_unix) * 1000
      : Date.parse(data.time_last_update_utc ?? '');
    if (!Number.isFinite(timestamp) || timestamp > Date.now() + 300000 ||
        Date.now() - timestamp > MAX_AGE_MS) throw new Error('Stale FX response');
    if (data.rates.USD !== 1 || !(data.rates.NGN > 0)) throw new Error('FX reference rates missing');

    const validRates = Object.fromEntries(
      Object.entries(data.rates).filter(([code, value]) =>
        /^[A-Z]{3}$/.test(code) && Number.isFinite(value) && value > 0)
    );
    res.setHeader?.('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=300');
    res.status(200).json({
      base: 'USD',
      rates: validRates,
      updatedAt: new Date(timestamp).toISOString(),
      source: 'open.er-api.com',
    });
  } catch {
    res.setHeader?.('Cache-Control', 'no-store');
    res.status(503).json({ error: 'Current currency rates unavailable. Please retry later.' });
  }
}
