import { useEffect, useState, type FormEvent } from 'react';
import { requestPilotCatalogue, type PilotListing } from '../lib/pilot-catalogue';
import { formatMoney } from '../services/currency';

type ReviewerCatalogue = {
  suppliers: { organization_id: string; name: string }[];
  listings: (PilotListing & { evidence_reference: string; withdrawn_at: string | null })[];
};

const fieldClass = 'mt-1 block w-full rounded-lg border border-[#334155] bg-[#0B1220] px-3 py-2';
const buttonClass = 'rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-semibold disabled:opacity-50';

export function PilotCatalogueReviewer() {
  const [data, setData] = useState<ReviewerCatalogue | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void requestPilotCatalogue<ReviewerCatalogue>('reviewer', { signal: controller.signal })
      .then(setData)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

  async function save(body: Record<string, unknown>, success: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await requestPilotCatalogue('reviewer', { body });
      if (!result) throw new Error('The pilot catalogue is disabled.');
      setMessage(success);
      setData(await requestPilotCatalogue<ReviewerCatalogue>('reviewer'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the listing.');
    } finally {
      setBusy(false);
    }
  }

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void save({
      ...Object.fromEntries(fields), action: 'publish',
      stock: Number(fields.get('stock')), validDays: Number(fields.get('validDays')),
    }, 'Approved listing saved.');
  }

  return <section className="space-y-4">
    {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    {message && <p role="status" className="text-sm text-[#C8F75A]">{message}</p>}
    {!data && !error && <p className="text-sm text-[#94A3B8]">{busy ? 'Loading pilot catalogue…' : 'Pilot catalogue is disabled on this deployment.'}</p>}
    {data && <>
      <p className="text-sm text-[#CBD5E1]">Record facts your supplier approved. Saving the same supplier and SKU replaces its current listing. Public listings expire when the confirmation period ends.</p>
      <form onSubmit={publish} className="grid gap-4 rounded-xl border border-[#334155] p-4 sm:grid-cols-2">
        <label className="text-sm">Verified supplier
          <select required name="supplierId" defaultValue="" className={fieldClass}>
            <option value="">Select supplier</option>
            {data.suppliers.map(supplier => <option key={supplier.organization_id} value={supplier.organization_id}>{supplier.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Supplier SKU<input required name="sku" maxLength={64} className={fieldClass} /></label>
        <label className="text-sm">Product name<input required name="product" minLength={2} maxLength={160} className={fieldClass} /></label>
        <label className="text-sm">Approved unit price<input required name="price" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" maxLength={9} className={fieldClass} /></label>
        <label className="text-sm">Currency<select name="currency" defaultValue="NGN" className={fieldClass}>
          {Intl.supportedValuesOf('currency').map(code => <option key={code}>{code}</option>)}
        </select></label>
        <label className="text-sm">Confirmed stock (units)<input required name="stock" type="number" min="0" max="1000000" step="1" className={fieldClass} /></label>
        <label className="text-sm">Confirmation valid for (days)<input required name="validDays" type="number" min="1" max="30" step="1" className={fieldClass} /></label>
        <label className="text-sm">Private evidence reference<input required name="evidence" minLength={2} maxLength={300} className={fieldClass} /></label>
        <label className="text-sm">Specifications and pack size<textarea required name="specifications" minLength={2} maxLength={1000} className={fieldClass} /></label>
        <label className="text-sm">Delivery terms<textarea required name="delivery" minLength={2} maxLength={500} className={fieldClass} /></label>
        <button type="submit" disabled={busy || !data.suppliers.length} className={buttonClass + ' justify-self-start'}>Save approved listing</button>
      </form>
      {data.listings.map(listing => <article key={listing.id} className="space-y-2 rounded-xl border border-[#334155] p-4 text-sm">
        <h3 className="font-semibold">{listing.product_name} · {listing.supplier_name}</h3>
        <p>SKU {listing.sku} · {listing.withdrawn_at ? 'Withdrawn' : Date.parse(listing.valid_until) <= Date.now() ? 'Expired' : listing.stock_quantity > 0 ? 'Published' : 'Out of stock'}</p>
        <p className="break-words text-[#94A3B8]">Evidence reference: {listing.evidence_reference}</p>
        {!listing.withdrawn_at && <button type="button" disabled={busy} className="text-[#C8F75A] underline"
          onClick={() => void save({ action: 'withdraw', id: listing.id }, 'Listing withdrawn.')}>Withdraw listing</button>}
      </article>)}
    </>}
  </section>;
}

export function PilotCatalogueShop({ search }: { search: string }) {
  const [listings, setListings] = useState<PilotListing[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void requestPilotCatalogue<{ listings: PilotListing[] }>('shop', { signal: controller.signal })
      .then(data => setListings(data?.listings ?? []))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  const query = search.trim().toLowerCase();
  const visible = listings.filter(item => [item.product_name, item.sku, item.supplier_name, item.specifications]
    .some(value => value.toLowerCase().includes(query)));
  if (!visible.length) return null;
  return <section className="space-y-3" aria-label="Supplier-approved pilot catalogue">
    <h2 className="text-xl font-semibold text-white">Supplier-approved pilot catalogue</h2>
    <p className="text-sm text-[#94A3B8]">Prices are in the supplier’s currency. Use <a href="/business" className="text-[#C8F75A] underline">Novera Business</a> to request a quote.</p>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {visible.map(item => <article key={item.id} className="space-y-2 rounded-xl border border-[#334155] bg-[#101828] p-4 text-sm">
        <h3 className="font-semibold text-white">{item.product_name}</h3>
        <p>{item.supplier_name} · {item.sku}</p>
        <p className="break-words">{item.specifications}</p>
        <p className="font-semibold text-[#C8F75A]">{formatMoney(Number(item.unit_price), item.currency)} {item.currency} per unit</p>
        <p>Stock confirmed {new Date(item.confirmed_at).toLocaleDateString()}. Valid until {new Date(item.valid_until).toLocaleDateString()}.</p>
        <p className="break-words text-[#94A3B8]">{item.delivery_terms}</p>
      </article>)}
    </div>
  </section>;
}
