export type FxRates = Record<string, number>;
export interface FxSnapshot { base: 'USD'; rates: FxRates; updatedAt: string; source: string; }
let cached: FxSnapshot | null = null;
let cachedAt = 0;
export async function getUsdRates(force = false): Promise<FxSnapshot> {
  if (!force && cached && Date.now() - cachedAt < 15 * 60 * 1000) return cached;
  const response = await fetch('/api/rates', { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Live currency rates are temporarily unavailable.');
  const data = await response.json() as FxSnapshot;
  if (data.base !== 'USD' || !data.rates || typeof data.rates.NGN !== 'number') throw new Error('Currency-rate response was incomplete.');
  cached = data; cachedAt = Date.now(); return data;
}
export function convertUsd(amount: number, currency: string, rates: FxRates): number {
  if (currency === 'USD') return amount;
  const rate = rates[currency];
  if (!Number.isFinite(rate) || rate <= 0) throw new Error(`Missing exchange rate for ${currency}`);
  return amount * rate;
}
export function formatMoney(amount: number, currency: string, locale = 'en'): string {
  try { return new Intl.NumberFormat(locale, { style:'currency', currency, currencyDisplay:'symbol', maximumFractionDigits: currency === 'JPY' || currency === 'KRW' ? 0 : 2 }).format(amount); }
  catch { return currency + ' ' + amount.toFixed(2); }
}
