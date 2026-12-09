/**
 * Novera price-book policy
 *
 * Live FX updates display conversion, never silently changes a seller's USD list price.
 * Source catalogue currently contains NGN prices ONLY. Until USD prices are approved,
 * the existing snapshot migration is an explicit, provisional DEMO reference price.
 * To replace it, enter approved USD prices by SKU below.
 */
export type UsdPriceSource = 'seller_approved' | 'legacy_ngn_snapshot';

export interface UsdPriceResolution {
  usd: number;
  source: UsdPriceSource;
  sourceNgn: number;
}

export const LEGACY_NGN_PER_USD = 1367.460956;
export const LEGACY_RATE_DATE = '2026-12-08T00:02:00Z';

export const APPROVED_USD_PRICE_BOOK: Readonly<Record<string, number>> = Object.freeze({
  // Add only verified, seller-approved USD prices. Example: NG0001: 50.00
});

export function resolveUsdPrice(productId: string, sourceNgn: number): UsdPriceResolution {
  if (!Number.isFinite(sourceNgn) || sourceNgn <= 0) {
    throw new Error('Catalogue price must be a positive NGN amount.');
  }

  const approved = APPROVED_USD_PRICE_BOOK[productId];
  if (Number.isFinite(approved) && approved > 0) {
    return { usd: approved, source: 'seller_approved', sourceNgn };
  }

  const migrated = sourceNgn / LEGACY_NGN_PER_USD;
  return { usd: migrated, source: 'legacy_ngn_snapshot', sourceNgn };
}
