/** Live USD-base exchange-rate client. Does not determine catalogue list prices. */
export type FxRates = Readonly<Record<string, number>>;
export interface FxSnapshot {
  base: 'USD';
  rates: FxRates;
  updatedAt: string;
  source: string;
}
const REFRESH_MS = 15 * 60 * 1000;
export const MAX_RATE_AGE_MS = 48 * 60 * 60 * 1000;
let cached: FxSnapshot | null = null;
let cachedAt = 0;
let inFlight: Promise<FxSnapshot> | null = null;

export function validateFxSnapshot(value: unknown, now: number = Date.now()): FxSnapshot {
  if (!value || typeof value !== 'object') throw new Error('Exchange-rate response is invalid.');
  const response = value as Partial<FxSnapshot>;
  if (response.base !== 'USD' || !response.rates || typeof response.rates !== 'object') {
    throw new Error('Exchange-rate response must contain USD-base rates.');
  }
  const lastUpdated = Date.parse(response.updatedAt ?? '');
  if (!Number.isFinite(lastUpdated) || lastUpdated > now + 5 * 60 * 1000 || now - lastUpdated > MAX_RATE_AGE_MS) {
    throw new Error('Exchange-rate feed is stale or missing its update timestamp.');
  }
  if (response.rates.USD !== 1 || !Number.isFinite(response.rates.NGN) || response.rates.NGN <= 0) {
    throw new Error('Exchange-rate response is missing valid reference rates.');
  }
  return response as FxSnapshot;
}

export async function getUsdRates(force = false): Promise<FxSnapshot> {
  const now = Date.now();
  if (!force && cached && now - cachedAt < REFRESH_MS &&
      now - Date.parse(cached.updatedAt) < MAX_RATE_AGE_MS) return cached;

  if (inFlight) return inFlight;
  inFlight = (async () => {
    const response = await fetch('/api/rates', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('Live currency rates are temporarily unavailable.');
    const data = validateFxSnapshot(await response.json());
    cached = data;
    cachedAt = Date.now();
    return data;
  })();
  try { return await inFlight; }
  finally { inFlight = null; }
}

export function convertUsd(amount: number, currency: string, rates: FxRates): number {
  if (!Number.isFinite(amount)) throw new Error('Invalid USD amount.');
  if (currency === 'USD') return amount;
  const rate = rates[currency];
  if (!Number.isFinite(rate) || rate <= 0) throw new Error(`Missing exchange rate for ${currency}`);
  return amount * rate;
}

export function formatMoney(amount: number, currency: string, locale = 'en'): string {
  if (!Number.isFinite(amount)) throw new Error('Cannot format an invalid amount.');
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency', currency,
      currencyDisplay: 'symbol',
      maximumFractionDigits: currency === 'JPY' || currency === 'KRW' ? 0 : 2,
    }).format(amount);
  } catch {
    return currency + ' ' + amount.toFixed(2);
  }
}
